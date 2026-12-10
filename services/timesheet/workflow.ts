import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { round2 } from "@/lib/decimal";
import { COMPANY_TZ, rangesOverlap, weekStartMonday } from "@/lib/time/segments";
import { canTransitionTimesheet } from "@/lib/work/transitions";
import { getWeekTimesheet } from "@/services/timesheet/read";

async function requireOwnEmployee(user: AuthUser) {
  if (!user.employeeId) {
    throw new AppError("NO_EMPLOYEE", "Employee profile required", 400);
  }
  return user.employeeId;
}

async function loadTimesheet(id: string) {
  return prisma.timesheet.findUnique({
    where: { id },
    include: {
      entries: true,
      employee: true,
      approvals: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
}

function assertCanRead(user: AuthUser, employeeId: string, departmentId: string | null) {
  if (
    !can(user, "timesheet:read", {
      ownerEmployeeId: employeeId,
      departmentId,
      isSelf: employeeId === user.employeeId,
    })
  ) {
    throw notFound();
  }
}

export async function ensureDraftWeek(user: AuthUser, at = new Date()) {
  const employeeId = await requireOwnEmployee(user);
  if (!can(user, "timesheet:write", { ownerEmployeeId: employeeId, isSelf: true })) {
    throw forbidden();
  }
  const weekStart = weekStartMonday(at, COMPANY_TZ);
  const existing = await prisma.timesheet.findUnique({
    where: { employeeId_weekStart: { employeeId, weekStart } },
  });
  if (existing) return existing;
  return prisma.timesheet.create({
    data: { id: newId(), employeeId, weekStart, status: "draft", version: 1 },
  });
}

export async function addManualEntry(
  user: AuthUser,
  input: {
    workDate: Date;
    startAt: Date;
    endAt: Date;
    timeCategoryId: string;
    manualReason: string;
    description?: string;
    taskId?: string;
    expectedVersion: number;
  },
) {
  const employeeId = await requireOwnEmployee(user);
  if (!input.manualReason.trim()) {
    throw new AppError("REASON_REQUIRED", "Manual entries require a reason", 400);
  }
  if (input.endAt.getTime() <= input.startAt.getTime()) {
    throw new AppError("INVALID_RANGE", "End must be after start", 400);
  }

  const weekStart = weekStartMonday(input.workDate, COMPANY_TZ);
  let sheet = await prisma.timesheet.findUnique({
    where: { employeeId_weekStart: { employeeId, weekStart } },
    include: { entries: true },
  });
  if (!sheet) {
    sheet = await prisma.timesheet.create({
      data: { id: newId(), employeeId, weekStart, status: "draft", version: 1 },
      include: { entries: true },
    });
  }
  if (!["draft", "rejected", "correction_requested"].includes(sheet.status)) {
    throw new AppError("TIMESHEET_LOCKED", "Cannot edit this timesheet", 409);
  }
  if (sheet.version !== input.expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Timesheet was updated elsewhere", 409);
  }
  for (const e of sheet.entries) {
    if (rangesOverlap(input.startAt, input.endAt, e.startAt, e.endAt)) {
      throw new AppError("TIME_OVERLAP", "Overlaps an existing entry", 409);
    }
  }

  const hours = Number(
    round2((input.endAt.getTime() - input.startAt.getTime()) / 3_600_000),
  );

  await withAudit(
    {
      actorUserId: user.id,
      action: "timesheet.manual_entry",
      entityType: "Timesheet",
      entityId: sheet.id,
      after: { hours, workDate: input.workDate },
    },
    async (tx) => {
      await tx.timesheetEntry.create({
        data: {
          id: newId(),
          timesheetId: sheet!.id,
          employeeId,
          workDate: input.workDate,
          taskId: input.taskId,
          timeCategoryId: input.timeCategoryId,
          startAt: input.startAt,
          endAt: input.endAt,
          durationHours: round2(Math.max(0.01, hours)),
          source: "manual",
          manualReason: input.manualReason.trim(),
          description: input.description?.trim() || null,
          revisionNo: 1,
        },
      });
      await tx.timesheet.update({
        where: { id: sheet!.id },
        data: { version: { increment: 1 } },
      });
    },
  );
  return getWeekTimesheet(user, { weekStart });
}

export async function submitTimesheet(
  user: AuthUser,
  timesheetId: string,
  expectedVersion: number,
) {
  const employeeId = await requireOwnEmployee(user);
  const sheet = await loadTimesheet(timesheetId);
  if (!sheet || sheet.employeeId !== employeeId) throw notFound();
  if (!can(user, "timesheet:submit", { ownerEmployeeId: employeeId, isSelf: true })) {
    throw forbidden();
  }
  if (!canTransitionTimesheet(sheet.status, "submitted")) {
    throw new AppError("INVALID_STATUS", `Cannot submit from ${sheet.status}`, 400);
  }
  if (sheet.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Timesheet was updated elsewhere", 409);
  }
  for (const e of sheet.entries) {
    if (e.source === "manual" && !e.manualReason?.trim()) {
      throw new AppError("REASON_REQUIRED", "Every manual entry needs a reason", 400);
    }
  }
  const weekEnd = new Date(sheet.weekStart.getTime() + 7 * 86_400_000);
  const openTimer = await prisma.timerSession.findFirst({
    where: {
      employeeId,
      status: { in: ["running", "paused"] },
      activeSlot: { not: null },
      startedAt: { lt: weekEnd },
      OR: [{ endedAt: null }, { endedAt: { gt: sheet.weekStart } }],
    },
  });
  if (openTimer) {
    throw new AppError("TIMER_OPEN", "Stop open timers before submitting the week", 409);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "timesheet.submit",
      entityType: "Timesheet",
      entityId: sheet.id,
      before: { status: sheet.status },
      after: { status: "submitted" },
    },
    async (tx) => {
      await tx.timesheet.update({
        where: { id: sheet.id },
        data: {
          status: "submitted",
          submittedAt: new Date(),
          version: { increment: 1 },
        },
      });
      await tx.timesheetApproval.create({
        data: {
          id: newId(),
          timesheetId: sheet.id,
          action: "submitted",
          actorId: employeeId,
        },
      });
      const { recomputeTasksActualHours } = await import(
        "@/services/timesheet/actual-hours"
      );
      await recomputeTasksActualHours(
        sheet.entries.map((e) => e.taskId),
        tx,
      );
    },
  );
  return loadTimesheet(timesheetId);
}

export async function approveTimesheet(
  user: AuthUser,
  timesheetId: string,
  expectedVersion: number,
  comment?: string,
) {
  const sheet = await loadTimesheet(timesheetId);
  if (!sheet) throw notFound();
  assertCanRead(user, sheet.employeeId, sheet.employee.departmentId);
  if (!can(user, "timesheet:approve", { ownerEmployeeId: sheet.employeeId })) {
    throw forbidden();
  }
  if (sheet.employeeId === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "You cannot approve your own timesheet", 403);
  }
  if (!canTransitionTimesheet(sheet.status, "approved")) {
    throw new AppError("INVALID_STATUS", `Cannot approve from ${sheet.status}`, 400);
  }
  if (sheet.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Timesheet was updated elsewhere", 409);
  }
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Approver needs employee profile", 400);

  await withAudit(
    {
      actorUserId: user.id,
      action: "timesheet.approve",
      entityType: "Timesheet",
      entityId: sheet.id,
      before: { status: sheet.status },
      after: { status: "approved" },
    },
    async (tx) => {
      await tx.timesheet.update({
        where: { id: sheet.id },
        data: { status: "approved", version: { increment: 1 } },
      });
      await tx.timesheetApproval.create({
        data: {
          id: newId(),
          timesheetId: sheet.id,
          action: "approved",
          actorId: user.employeeId!,
          comment: comment?.trim() || null,
        },
      });
      const { recomputeTasksActualHours } = await import(
        "@/services/timesheet/actual-hours"
      );
      await recomputeTasksActualHours(
        sheet.entries.map((e) => e.taskId),
        tx,
      );
    },
  );
  try {
    const { emitToEmployeeUser } = await import("@/services/notification/emit");
    await emitToEmployeeUser(sheet.employeeId, {
      type: "timesheet.approved",
      title: "Timesheet approved",
      link: `/timesheets/${sheet.id}`,
      dedupeKey: `timesheet.approved:${sheet.id}:${sheet.version}`,
    });
  } catch {
    /* non-fatal */
  }
  return loadTimesheet(timesheetId);
}

export async function rejectTimesheet(
  user: AuthUser,
  timesheetId: string,
  expectedVersion: number,
  comment: string,
) {
  const sheet = await loadTimesheet(timesheetId);
  if (!sheet) throw notFound();
  if (!can(user, "timesheet:approve", { ownerEmployeeId: sheet.employeeId })) {
    throw forbidden();
  }
  if (sheet.employeeId === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "You cannot reject your own timesheet", 403);
  }
  if (!comment.trim()) throw new AppError("REASON_REQUIRED", "Rejection reason required", 400);
  if (!canTransitionTimesheet(sheet.status, "rejected")) {
    throw new AppError("INVALID_STATUS", `Cannot reject from ${sheet.status}`, 400);
  }
  if (sheet.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Timesheet was updated elsewhere", 409);
  }
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Actor needs employee profile", 400);

  await withAudit(
    {
      actorUserId: user.id,
      action: "timesheet.reject",
      entityType: "Timesheet",
      entityId: sheet.id,
      before: { status: sheet.status },
      after: { status: "rejected" },
    },
    async (tx) => {
      await tx.timesheet.update({
        where: { id: sheet.id },
        data: { status: "rejected", version: { increment: 1 } },
      });
      await tx.timesheetApproval.create({
        data: {
          id: newId(),
          timesheetId: sheet.id,
          action: "rejected",
          actorId: user.employeeId!,
          comment: comment.trim(),
        },
      });
      const { recomputeTasksActualHours } = await import(
        "@/services/timesheet/actual-hours"
      );
      await recomputeTasksActualHours(
        sheet.entries.map((e) => e.taskId),
        tx,
      );
    },
  );
  try {
    const { emitToEmployeeUser } = await import("@/services/notification/emit");
    await emitToEmployeeUser(sheet.employeeId, {
      type: "timesheet.rejected",
      title: "Timesheet rejected",
      link: `/timesheets/${sheet.id}`,
      dedupeKey: `timesheet.rejected:${sheet.id}:${sheet.version}`,
    });
  } catch {
    /* non-fatal */
  }
  return loadTimesheet(timesheetId);
}

export async function requestTimesheetCorrection(
  user: AuthUser,
  timesheetId: string,
  expectedVersion: number,
  comment: string,
) {
  const sheet = await loadTimesheet(timesheetId);
  if (!sheet) throw notFound();
  if (!can(user, "timesheet:approve", { ownerEmployeeId: sheet.employeeId })) {
    throw forbidden();
  }
  if (sheet.employeeId === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "Cannot request correction on your own timesheet", 403);
  }
  if (!comment.trim()) throw new AppError("REASON_REQUIRED", "Comment required", 400);
  if (!canTransitionTimesheet(sheet.status, "correction_requested")) {
    throw new AppError("INVALID_STATUS", `Cannot request correction from ${sheet.status}`, 400);
  }
  if (sheet.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Timesheet was updated elsewhere", 409);
  }
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Actor needs employee profile", 400);

  await withAudit(
    {
      actorUserId: user.id,
      action: "timesheet.correction_requested",
      entityType: "Timesheet",
      entityId: sheet.id,
      before: { status: sheet.status },
      after: { status: "correction_requested" },
    },
    async (tx) => {
      await tx.timesheet.update({
        where: { id: sheet.id },
        data: { status: "correction_requested", version: { increment: 1 } },
      });
      await tx.timesheetApproval.create({
        data: {
          id: newId(),
          timesheetId: sheet.id,
          action: "correction_requested",
          actorId: user.employeeId!,
          comment: comment.trim(),
        },
      });
      const { recomputeTasksActualHours } = await import(
        "@/services/timesheet/actual-hours"
      );
      await recomputeTasksActualHours(
        sheet.entries.map((e) => e.taskId),
        tx,
      );
    },
  );
  return loadTimesheet(timesheetId);
}

/** Adjust a draft/rejected/correction entry start/end (day timeline drag). */
export async function updateDraftEntryRange(
  user: AuthUser,
  input: {
    entryId: string;
    startAt: Date;
    endAt: Date;
    expectedVersion: number;
    reason?: string;
  },
) {
  const employeeId = await requireOwnEmployee(user);
  if (!can(user, "timesheet:write", { ownerEmployeeId: employeeId, isSelf: true })) {
    throw forbidden();
  }
  if (input.endAt.getTime() <= input.startAt.getTime()) {
    throw new AppError("INVALID_RANGE", "End must be after start", 400);
  }

  const entry = await prisma.timesheetEntry.findUnique({
    where: { id: input.entryId },
    include: { timesheet: true },
  });
  if (!entry || entry.employeeId !== employeeId) throw notFound();
  if (!["draft", "rejected", "correction_requested"].includes(entry.timesheet.status)) {
    throw new AppError("TIMESHEET_LOCKED", "Approved entries are immutable", 409);
  }
  if (entry.timesheet.status === "approved") {
    throw new AppError("IMMUTABLE", "Approved entries cannot be edited", 409);
  }
  if (entry.timesheet.version !== input.expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Timesheet was updated elsewhere", 409);
  }

  const siblings = await prisma.timesheetEntry.findMany({
    where: { timesheetId: entry.timesheetId, id: { not: entry.id } },
  });
  for (const e of siblings) {
    if (rangesOverlap(input.startAt, input.endAt, e.startAt, e.endAt)) {
      throw new AppError("TIME_OVERLAP", "Overlaps an existing entry", 409);
    }
  }

  const hours = Number(
    round2((input.endAt.getTime() - input.startAt.getTime()) / 3_600_000),
  );
  const before = {
    startAt: entry.startAt.toISOString(),
    endAt: entry.endAt.toISOString(),
    durationHours: Number(entry.durationHours),
  };
  const after = {
    startAt: input.startAt.toISOString(),
    endAt: input.endAt.toISOString(),
    durationHours: Math.max(0.01, hours),
  };

  await withAudit(
    {
      actorUserId: user.id,
      action: "timesheet.entry_update",
      entityType: "TimesheetEntry",
      entityId: entry.id,
      before,
      after,
    },
    async (tx) => {
      const nextRev = entry.revisionNo + 1;
      await tx.timesheetEntryRevision.create({
        data: {
          id: newId(),
          entryId: entry.id,
          revisionNo: nextRev,
          before,
          after,
          reason: input.reason?.trim() || "Timeline adjust",
          changedById: employeeId,
        },
      });
      await tx.timesheetEntry.update({
        where: { id: entry.id },
        data: {
          startAt: input.startAt,
          endAt: input.endAt,
          durationHours: round2(Math.max(0.01, hours)),
          workDate: new Date(
            Date.UTC(
              input.startAt.getUTCFullYear(),
              input.startAt.getUTCMonth(),
              input.startAt.getUTCDate(),
            ),
          ),
          revisionNo: nextRev,
        },
      });
      await tx.timesheet.update({
        where: { id: entry.timesheetId },
        data: { version: { increment: 1 } },
      });
    },
  );
  return getWeekTimesheet(user, { weekStart: entry.timesheet.weekStart });
}

/** Assert approved entries cannot be mutated. */
export async function assertEntryMutable(entryId: string) {
  const entry = await prisma.timesheetEntry.findUnique({
    where: { id: entryId },
    include: { timesheet: true },
  });
  if (!entry) throw notFound();
  if (entry.timesheet.status === "approved") {
    throw new AppError("IMMUTABLE", "Approved entries are immutable; request a correction", 409);
  }
  return entry;
}

export async function commentTimesheet(
  user: AuthUser,
  timesheetId: string,
  comment: string,
) {
  const sheet = await loadTimesheet(timesheetId);
  if (!sheet) throw notFound();
  assertCanRead(user, sheet.employeeId, sheet.employee.departmentId);
  if (
    !can(user, "timesheet:comment", {
      ownerEmployeeId: sheet.employeeId,
      departmentId: sheet.employee.departmentId,
    })
  ) {
    throw forbidden();
  }
  if (!comment.trim()) throw new AppError("REASON_REQUIRED", "Comment required", 400);
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Actor needs employee profile", 400);

  await withAudit(
    {
      actorUserId: user.id,
      action: "timesheet.comment",
      entityType: "Timesheet",
      entityId: sheet.id,
      after: { comment: comment.trim() },
    },
    async (tx) => {
      await tx.timesheetApproval.create({
        data: {
          id: newId(),
          timesheetId: sheet.id,
          action: "comment",
          actorId: user.employeeId!,
          comment: comment.trim(),
        },
      });
    },
  );
  return loadTimesheet(timesheetId);
}

export async function listPendingTimesheets(user: AuthUser) {
  if (!can(user, "timesheet:approve") && !can(user, "timesheet:comment")) {
    throw forbidden();
  }
  const where =
    user.roleKey === "team_leader"
      ? {
          status: "submitted" as const,
          employee: { departmentId: { in: user.ledDepartmentIds } },
        }
      : { status: "submitted" as const };

  return prisma.timesheet.findMany({
    where,
    include: { employee: true, entries: true },
    orderBy: { submittedAt: "asc" },
  });
}
