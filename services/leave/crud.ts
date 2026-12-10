import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { round2 } from "@/lib/decimal";
import { countLeaveDays, dateRangesOverlap } from "@/lib/leave/day-count";
import {
  getPolicyForDate,
  holidayYmdsInRange,
  specialWorkingYmdsInRange,
  toPolicySnapshot,
} from "@/services/attendance/policy";
import { recomputeAttendanceStatus } from "@/services/attendance/crud";
import { parseWorkDate, workDateToday } from "@/lib/attendance/status";
import {
  assertExtensionMatches,
  detectMimeFromBuffer,
  sha256Hex,
} from "@/lib/files/magic";
import { env } from "@/lib/env";
import { saveUploadedFile } from "@/lib/files/storage";
import type { Prisma } from "@/generated/prisma/client";

const ACTIVE_LEAVE_STATUSES = ["pending", "approved", "clarification_requested"] as const;

export async function listLeaveTypes() {
  return prisma.leaveType.findMany({ orderBy: { key: "asc" } });
}

export async function getLeaveBalance(employeeId: string, leaveTypeId: string): Promise<number> {
  const entries = await prisma.leaveLedger.findMany({
    where: { employeeId, leaveTypeId },
    select: { entryType: true, days: true },
  });
  let bal = 0;
  for (const e of entries) {
    const d = Number(e.days);
    bal += e.entryType === "credit" ? d : -d;
  }
  return Number(round2(bal));
}

export async function getBalancesForEmployee(employeeId: string) {
  const types = await listLeaveTypes();
  const result = [];
  for (const t of types) {
    const balance = await getLeaveBalance(employeeId, t.id);
    result.push({ leaveType: t, balance });
  }
  return result;
}

async function resolveDayCount(input: {
  startDate: Date;
  endDate: Date;
  startHalfDay?: boolean;
  endHalfDay?: boolean;
}): Promise<number> {
  const policy = await getPolicyForDate(input.startDate);
  const weekdays = policy ? toPolicySnapshot(policy).weekdays : [1, 2, 3, 4, 5, 6];
  const holidays = await holidayYmdsInRange(input.startDate, input.endDate);
  const specials = await specialWorkingYmdsInRange(input.startDate, input.endDate);
  return countLeaveDays({
    startDate: input.startDate,
    endDate: input.endDate,
    startHalfDay: input.startHalfDay,
    endHalfDay: input.endHalfDay,
    weekdays,
    holidayYmds: holidays,
    specialWorkingYmds: specials,
  });
}

export async function findTeamConflicts(
  employeeId: string,
  startDate: Date,
  endDate: Date,
): Promise<{ fullName: string; startDate: Date; endDate: Date; status: string }[]> {
  const emp = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (!emp?.departmentId) return [];
  const peers = await prisma.leaveApplication.findMany({
    where: {
      employeeId: { not: employeeId },
      status: { in: ["pending", "approved"] },
      startDate: { lte: endDate },
      endDate: { gte: startDate },
      employee: { departmentId: emp.departmentId, status: "active" },
    },
    include: { employee: { select: { fullName: true } } },
  });
  return peers.map((p) => ({
    fullName: p.employee.fullName,
    startDate: p.startDate,
    endDate: p.endDate,
    status: p.status,
  }));
}

export async function applyLeave(
  user: AuthUser,
  input: {
    leaveTypeId: string;
    startDate: Date;
    endDate: Date;
    startHalfDay?: boolean;
    endHalfDay?: boolean;
    reason?: string;
    documentBytes?: Buffer;
    documentName?: string;
    resubmitOfId?: string;
  },
) {
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee required", 400);
  if (!can(user, "leave:apply", { isSelf: true, ownerEmployeeId: user.employeeId })) {
    throw forbidden();
  }
  if (input.endDate.getTime() < input.startDate.getTime()) {
    throw new AppError("INVALID_RANGE", "End before start", 400);
  }
  const type = await prisma.leaveType.findUnique({ where: { id: input.leaveTypeId } });
  if (!type) throw new AppError("INVALID_TYPE", "Leave type not found", 400);

  if ((input.startHalfDay || input.endHalfDay) && !type.halfDayAllowed) {
    throw new AppError("HALF_DAY_NOT_ALLOWED", "Half day not allowed for this type", 400);
  }

  if (type.documentRequired && !input.documentBytes?.length && !input.resubmitOfId) {
    throw new AppError("DOCUMENT_REQUIRED", "Supporting document required", 400);
  }

  const dayCount = await resolveDayCount({
    startDate: input.startDate,
    endDate: input.endDate,
    startHalfDay: input.startHalfDay,
    endHalfDay: input.endHalfDay,
  });
  if (dayCount <= 0) {
    throw new AppError("ZERO_DAYS", "No countable leave days in range", 400);
  }

  const overlapping = await prisma.leaveApplication.findMany({
    where: {
      employeeId: user.employeeId,
      status: { in: [...ACTIVE_LEAVE_STATUSES] },
      ...(input.resubmitOfId ? { id: { not: input.resubmitOfId } } : {}),
      startDate: { lte: input.endDate },
      endDate: { gte: input.startDate },
    },
  });
  for (const o of overlapping) {
    if (dateRangesOverlap(input.startDate, input.endDate, o.startDate, o.endDate)) {
      throw new AppError("OVERLAP", "Overlaps an existing leave application", 409);
    }
  }

  if (type.isPaid) {
    const balance = await getLeaveBalance(user.employeeId, type.id);
    if (balance < dayCount) {
      throw new AppError("INSUFFICIENT_BALANCE", "Insufficient leave balance", 400);
    }
  }

  const teamConflicts = await findTeamConflicts(
    user.employeeId,
    input.startDate,
    input.endDate,
  );

  let documentFileId: string | null = null;
  if (input.documentBytes?.length && input.documentName) {
    const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
    if (input.documentBytes.length > maxBytes) {
      throw new AppError("FILE_TOO_LARGE", `Max upload is ${env.MAX_UPLOAD_MB} MB`, 400);
    }
    const detected = detectMimeFromBuffer(input.documentBytes);
    assertExtensionMatches(input.documentName, detected);
    documentFileId = newId();
    const storageKey = `leave/${user.employeeId}/${documentFileId}.${detected.extension}`;
    await prisma.fileAsset.create({
      data: {
        id: documentFileId,
        storageKey,
        originalName: input.documentName.slice(0, 255),
        mimeType: detected.mimeType,
        sizeBytes: input.documentBytes.length,
        sha256: sha256Hex(input.documentBytes),
        ownerType: "LeaveApplication",
        ownerId: user.employeeId,
        uploadedById: user.id,
      },
    });
    await saveUploadedFile(documentFileId, storageKey, input.documentBytes);
  }

  // Resubmit from clarification
  if (input.resubmitOfId) {
    const existing = await prisma.leaveApplication.findUnique({
      where: { id: input.resubmitOfId },
    });
    if (!existing || existing.employeeId !== user.employeeId) throw notFound();
    if (existing.status !== "clarification_requested") {
      throw new AppError("INVALID_STATUS", "Not awaiting clarification", 400);
    }
    await withAudit(
      {
        actorUserId: user.id,
        action: "leave.resubmit",
        entityType: "LeaveApplication",
        entityId: existing.id,
        after: { dayCount, startDate: input.startDate, endDate: input.endDate },
      },
      async (tx) => {
        await tx.leaveApplication.update({
          where: { id: existing.id },
          data: {
            leaveTypeId: input.leaveTypeId,
            startDate: input.startDate,
            endDate: input.endDate,
            startHalfDay: input.startHalfDay ?? false,
            endHalfDay: input.endHalfDay ?? false,
            dayCount: round2(dayCount),
            reason: input.reason ?? existing.reason,
            documentFileId: documentFileId ?? existing.documentFileId,
            status: "pending",
            clarificationNote: null,
          },
        });
      },
    );
    return {
      application: await prisma.leaveApplication.findUniqueOrThrow({
        where: { id: existing.id },
        include: { leaveType: true },
      }),
      teamConflicts,
    };
  }

  const id = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "leave.apply",
      entityType: "LeaveApplication",
      entityId: id,
      after: {
        leaveTypeId: input.leaveTypeId,
        startDate: input.startDate,
        endDate: input.endDate,
        dayCount,
      },
    },
    async (tx) => {
      await tx.leaveApplication.create({
        data: {
          id,
          employeeId: user.employeeId!,
          leaveTypeId: input.leaveTypeId,
          startDate: input.startDate,
          endDate: input.endDate,
          startHalfDay: input.startHalfDay ?? false,
          endHalfDay: input.endHalfDay ?? false,
          dayCount: round2(dayCount),
          reason: input.reason ?? null,
          documentFileId,
          status: "pending",
        },
      });
    },
  );

  return {
    application: await prisma.leaveApplication.findUniqueOrThrow({
      where: { id },
      include: { leaveType: true },
    }),
    teamConflicts,
  };
}

async function markAttendanceOnLeave(
  tx: Prisma.TransactionClient,
  employeeId: string,
  startDate: Date,
  endDate: Date,
  startHalfDay: boolean,
  endHalfDay: boolean,
) {
  let cursor = parseWorkDate(startDate.toISOString().slice(0, 10));
  const end = parseWorkDate(endDate.toISOString().slice(0, 10));
  const startYmd = startDate.toISOString().slice(0, 10);
  const endYmd = endDate.toISOString().slice(0, 10);
  while (cursor.getTime() <= end.getTime()) {
    const ymd = cursor.toISOString().slice(0, 10);
    const isStart = ymd === startYmd;
    const isEnd = ymd === endYmd;
    const half = (isStart && startHalfDay) || (isEnd && endHalfDay);
    const status = half ? "half_day" : "on_leave";
    const policy = await getPolicyForDate(cursor);
    const existing = await tx.attendance.findUnique({
      where: { employeeId_workDate: { employeeId, workDate: cursor } },
    });
    if (!existing) {
      await tx.attendance.create({
        data: {
          id: newId(),
          employeeId,
          workDate: cursor,
          status,
          policyId: policy?.id,
        },
      });
    } else if (!existing.checkInAt) {
      await tx.attendance.update({
        where: { id: existing.id },
        data: { status, policyId: policy?.id ?? existing.policyId },
      });
    } else {
      await recomputeAttendanceStatus(employeeId, cursor, tx);
    }
    cursor = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1),
    );
  }
}

export async function decideLeave(
  user: AuthUser,
  input: {
    id: string;
    decision: "approved" | "rejected" | "clarification_requested";
    note?: string;
  },
) {
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Decider needs employee", 400);
  const app = await prisma.leaveApplication.findUnique({
    where: { id: input.id },
    include: { employee: true, leaveType: true },
  });
  if (!app) throw notFound();
  if (
    !can(user, "leave:approve", {
      departmentId: app.employee.departmentId,
      ownerEmployeeId: app.employeeId,
    })
  ) {
    throw forbidden();
  }
  if (app.employeeId === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "Cannot decide your own leave", 403);
  }
  if (app.status !== "pending") {
    throw new AppError("INVALID_STATUS", "Not pending", 400);
  }
  if (
    (input.decision === "rejected" || input.decision === "clarification_requested") &&
    !input.note?.trim()
  ) {
    throw new AppError("NOTE_REQUIRED", "Note required", 400);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: `leave.${input.decision}`,
      entityType: "LeaveApplication",
      entityId: app.id,
      before: { status: app.status },
      after: { status: input.decision },
    },
    async (tx) => {
      await tx.leaveApplication.update({
        where: { id: app.id },
        data: {
          status: input.decision,
          decidedById: user.employeeId,
          decisionNote: input.note?.trim() || null,
          clarificationNote:
            input.decision === "clarification_requested" ? input.note?.trim() : null,
        },
      });
      if (input.decision === "approved") {
        await tx.leaveLedger.create({
          data: {
            id: newId(),
            employeeId: app.employeeId,
            leaveTypeId: app.leaveTypeId,
            entryType: "debit",
            days: app.dayCount,
            reason: "Approved leave",
            leaveApplicationId: app.id,
            createdById: user.employeeId!,
          },
        });
        await markAttendanceOnLeave(
          tx,
          app.employeeId,
          app.startDate,
          app.endDate,
          app.startHalfDay,
          app.endHalfDay,
        );
      }
    },
  );
  try {
    const { emitToEmployeeUser } = await import("@/services/notification/emit");
    await emitToEmployeeUser(app.employeeId, {
      type: "leave.decided",
      title: `Leave ${input.decision.replaceAll("_", " ")}`,
      link: "/leave",
      dedupeKey: `leave.decided:${app.id}:${input.decision}`,
    });
  } catch {
    /* non-fatal */
  }
  return prisma.leaveApplication.findUniqueOrThrow({
    where: { id: app.id },
    include: { leaveType: true },
  });
}

export async function cancelLeave(user: AuthUser, id: string) {
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee required", 400);
  const app = await prisma.leaveApplication.findUnique({ where: { id } });
  if (!app) throw notFound();
  if (app.employeeId !== user.employeeId) {
    // Mgmt can cancel after start
    if (!can(user, "leave:approve", { ownerEmployeeId: app.employeeId })) {
      throw forbidden();
    }
  } else if (!can(user, "leave:cancel", { isSelf: true, ownerEmployeeId: user.employeeId })) {
    throw forbidden();
  }

  const todayTz = workDateToday();

  if (app.status === "approved") {
    const isOwner = app.employeeId === user.employeeId;
    if (isOwner && app.startDate.getTime() <= todayTz.getTime()) {
      throw new AppError(
        "CANCEL_TOO_LATE",
        "Cannot cancel approved leave on or after start date",
        400,
      );
    }
  } else if (app.status !== "pending" && app.status !== "clarification_requested") {
    throw new AppError("INVALID_STATUS", "Cannot cancel in this status", 400);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "leave.cancel",
      entityType: "LeaveApplication",
      entityId: app.id,
      before: { status: app.status },
      after: { status: "cancelled" },
    },
    async (tx) => {
      const wasApproved = app.status === "approved";
      await tx.leaveApplication.update({
        where: { id: app.id },
        data: { status: "cancelled" },
      });
      if (wasApproved) {
        await tx.leaveLedger.create({
          data: {
            id: newId(),
            employeeId: app.employeeId,
            leaveTypeId: app.leaveTypeId,
            entryType: "credit",
            days: app.dayCount,
            reason: "Cancel before start — reverse debit",
            leaveApplicationId: app.id,
            createdById: user.employeeId!,
          },
        });
        // Clear on_leave attendance days
        let cursor = parseWorkDate(app.startDate.toISOString().slice(0, 10));
        const end = parseWorkDate(app.endDate.toISOString().slice(0, 10));
        while (cursor.getTime() <= end.getTime()) {
          const row = await tx.attendance.findUnique({
            where: {
              employeeId_workDate: { employeeId: app.employeeId, workDate: cursor },
            },
          });
          if (row && (row.status === "on_leave" || row.status === "half_day") && !row.checkInAt) {
            await tx.attendance.delete({ where: { id: row.id } });
          } else if (row) {
            await recomputeAttendanceStatus(app.employeeId, cursor, tx);
          }
          cursor = new Date(
            Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1),
          );
        }
      }
    },
  );
  return prisma.leaveApplication.findUniqueOrThrow({ where: { id: app.id } });
}

export async function adjustLedger(
  user: AuthUser,
  input: {
    employeeId: string;
    leaveTypeId: string;
    entryType: "credit" | "debit";
    days: number;
    reason: string;
  },
) {
  if (!can(user, "leave_ledger:adjust")) throw forbidden();
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Actor needs employee", 400);
  if (input.days <= 0) throw new AppError("INVALID_DAYS", "Days must be positive", 400);
  const id = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "leave_ledger.adjust",
      entityType: "LeaveLedger",
      entityId: id,
      after: input,
    },
    async (tx) => {
      await tx.leaveLedger.create({
        data: {
          id,
          employeeId: input.employeeId,
          leaveTypeId: input.leaveTypeId,
          entryType: input.entryType,
          days: round2(input.days),
          reason: input.reason,
          createdById: user.employeeId!,
        },
      });
    },
  );
  return prisma.leaveLedger.findUniqueOrThrow({ where: { id } });
}

export async function listMyLeave(user: AuthUser) {
  if (!user.employeeId) return [];
  return prisma.leaveApplication.findMany({
    where: { employeeId: user.employeeId },
    include: { leaveType: true, documentFile: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function listPendingLeave(user: AuthUser) {
  if (!can(user, "leave:approve")) return [];
  const where =
    user.roleKey === "team_leader"
      ? {
          status: { in: ["pending", "clarification_requested"] as string[] },
          employee: { departmentId: { in: user.ledDepartmentIds } },
        }
      : { status: { in: ["pending", "clarification_requested"] as string[] } };
  return prisma.leaveApplication.findMany({
    where,
    include: { employee: true, leaveType: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function getTeamLeaveCalendar(
  user: AuthUser,
  input: { from: Date; to: Date; departmentId?: string },
) {
  if (!can(user, "leave:read") && !can(user, "attendance:read")) throw forbidden();
  const deptFilter =
    input.departmentId ??
    (user.roleKey === "team_leader" ? user.ledDepartmentIds[0] : undefined);

  const where: Prisma.LeaveApplicationWhereInput = {
    status: { in: ["pending", "approved"] },
    startDate: { lte: input.to },
    endDate: { gte: input.from },
  };
  if (deptFilter) {
    where.employee = { departmentId: deptFilter };
  } else if (user.roleKey === "team_leader") {
    where.employee = { departmentId: { in: user.ledDepartmentIds } };
  } else if (user.roleKey === "employee" && user.employeeId) {
    const me = await prisma.employee.findUnique({ where: { id: user.employeeId } });
    if (me?.departmentId) where.employee = { departmentId: me.departmentId };
  }

  return prisma.leaveApplication.findMany({
    where,
    include: {
      employee: { select: { id: true, fullName: true, departmentId: true } },
      leaveType: true,
    },
    orderBy: { startDate: "asc" },
  });
}

export async function getLeaveDocumentForDownload(user: AuthUser, applicationId: string) {
  const app = await prisma.leaveApplication.findUnique({
    where: { id: applicationId },
    include: { documentFile: true, employee: true },
  });
  if (!app?.documentFile) throw notFound();

  const isOwner = app.employeeId === user.employeeId;
  const canRead =
    isOwner ||
    can(user, "leave:read", {
      departmentId: app.employee.departmentId,
      ownerEmployeeId: app.employeeId,
    }) ||
    can(user, "leave:approve", {
      departmentId: app.employee.departmentId,
      ownerEmployeeId: app.employeeId,
    });
  if (!canRead) throw forbidden();
  return app.documentFile;
}

export async function getLeaveReport(
  user: AuthUser,
  input: { from: Date; to: Date; departmentId?: string },
) {
  if (!can(user, "metrics:operational") && !can(user, "leave:read")) throw forbidden();

  const empWhere: Prisma.EmployeeWhereInput = { status: "active", deletedAt: null };
  if (input.departmentId) empWhere.departmentId = input.departmentId;
  if (user.roleKey === "team_leader") {
    empWhere.departmentId = { in: user.ledDepartmentIds };
  }

  const apps = await prisma.leaveApplication.findMany({
    where: {
      createdAt: { gte: input.from, lte: input.to },
      employee: empWhere,
    },
    include: { leaveType: true, employee: { select: { id: true, fullName: true } } },
  });

  const byType = new Map<string, { key: string; days: number; count: number }>();
  let approvalLagSum = 0;
  let approvalLagN = 0;
  for (const a of apps) {
    const cur = byType.get(a.leaveTypeId) ?? {
      key: a.leaveType.key,
      days: 0,
      count: 0,
    };
    if (a.status === "approved") {
      cur.days += Number(a.dayCount);
      cur.count += 1;
      approvalLagSum += a.updatedAt.getTime() - a.createdAt.getTime();
      approvalLagN += 1;
    }
    byType.set(a.leaveTypeId, cur);
  }

  const employees = await prisma.employee.findMany({
    where: empWhere,
    select: { id: true, fullName: true },
  });
  const balances = [];
  for (const e of employees) {
    balances.push({
      employee: e,
      balances: await getBalancesForEmployee(e.id),
    });
  }

  return {
    usageByType: [...byType.values()],
    avgApprovalLagHours:
      approvalLagN > 0 ? Number(round2(approvalLagSum / approvalLagN / 3_600_000)) : null,
    balances,
  };
}
