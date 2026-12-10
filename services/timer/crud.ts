import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { round2 } from "@/lib/decimal";
import {
  COMPANY_TZ,
  elapsedHours,
  rangesOverlap,
  splitSegmentAtMidnight,
  TASK_TIMER_STATUSES,
  TIMER_STATUSES,
  weekStartMonday,
} from "@/lib/time/segments";
import { canTransitionTimer, isOpenTimerStatus } from "@/lib/time/transitions";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

const sessionInclude = {
  segments: { orderBy: { startedAt: "asc" as const } },
  task: true,
  timeCategory: true,
} as const;

async function requireEmployee(user: AuthUser) {
  if (!user.employeeId) {
    throw new AppError("NO_EMPLOYEE", "An employee profile is required for timers", 400);
  }
  return user.employeeId;
}

async function getProductiveCategory(tx: Tx = prisma) {
  const cat =
    (await tx.timeCategory.findUnique({ where: { key: "productive" } })) ??
    (await tx.timeCategory.findFirst({ where: { requiresTask: true, isProductive: true } }));
  if (!cat) {
    throw new AppError("NO_TIME_CATEGORY", "No productive time category configured", 500);
  }
  return cat;
}

async function loadOpenSession(employeeId: string, slot = 1) {
  return prisma.timerSession.findFirst({
    where: {
      employeeId,
      status: { in: [TIMER_STATUSES.running, TIMER_STATUSES.paused] },
      activeSlot: slot,
    },
    include: sessionInclude,
  });
}

async function loadAnyOpenSession(employeeId: string) {
  return prisma.timerSession.findFirst({
    where: {
      employeeId,
      status: { in: [TIMER_STATUSES.running, TIMER_STATUSES.paused] },
      activeSlot: { not: null },
    },
    include: sessionInclude,
    orderBy: { activeSlot: "asc" },
  });
}

export async function getActiveTimer(user: AuthUser) {
  const employeeId = await requireEmployee(user);
  if (!can(user, "timer:use", { ownerEmployeeId: employeeId, isSelf: true })) {
    throw forbidden();
  }
  return loadAnyOpenSession(employeeId);
}

export async function listOpenTimers(user: AuthUser) {
  const employeeId = await requireEmployee(user);
  if (!can(user, "timer:use", { ownerEmployeeId: employeeId, isSelf: true })) {
    throw forbidden();
  }
  return prisma.timerSession.findMany({
    where: {
      employeeId,
      status: { in: [TIMER_STATUSES.running, TIMER_STATUSES.paused] },
      activeSlot: { not: null },
    },
    include: sessionInclude,
    orderBy: { activeSlot: "asc" },
  });
}

export async function getTimerSession(user: AuthUser, sessionId: string) {
  const session = await prisma.timerSession.findUnique({
    where: { id: sessionId },
    include: sessionInclude,
  });
  if (!session) throw notFound();
  if (
    !can(user, "timer:use", {
      ownerEmployeeId: session.employeeId,
      isSelf: session.employeeId === user.employeeId,
    }) &&
    !can(user, "timesheet:read", { ownerEmployeeId: session.employeeId })
  ) {
    throw notFound();
  }
  return session;
}

async function assertNoOverlap(
  tx: Tx,
  employeeId: string,
  startAt: Date,
  endAt: Date,
  excludeSessionId?: string,
) {
  const entries = await tx.timesheetEntry.findMany({
    where: {
      employeeId,
      ...(excludeSessionId ? { timerSessionId: { not: excludeSessionId } } : {}),
    },
    select: { startAt: true, endAt: true },
  });
  for (const e of entries) {
    if (rangesOverlap(startAt, endAt, e.startAt, e.endAt)) {
      throw new AppError("TIME_OVERLAP", "Time range overlaps an existing timesheet entry", 409);
    }
  }
}

async function ensureDraftTimesheet(tx: Tx, employeeId: string, at: Date) {
  const weekStart = weekStartMonday(at, COMPANY_TZ);
  const existing = await tx.timesheet.findUnique({
    where: { employeeId_weekStart: { employeeId, weekStart } },
  });
  if (existing) {
    if (existing.status !== "draft") {
      throw new AppError(
        "TIMESHEET_LOCKED",
        "Cannot add timer entries to a non-draft timesheet",
        409,
      );
    }
    return existing;
  }
  return tx.timesheet.create({
    data: {
      id: newId(),
      employeeId,
      weekStart,
      status: "draft",
      version: 1,
    },
  });
}

async function materializeEntries(
  tx: Tx,
  session: {
    id: string;
    employeeId: string;
    taskId: string | null;
    timeCategoryId: string;
    description: string | null;
    segments: { startedAt: Date; endedAt: Date | null }[];
  },
) {
  const existing = await tx.timesheetEntry.count({ where: { timerSessionId: session.id } });
  if (existing > 0) return;

  const closed = session.segments.filter((s): s is { startedAt: Date; endedAt: Date } =>
    Boolean(s.endedAt),
  );
  for (const seg of closed) {
    for (const piece of splitSegmentAtMidnight(seg.startedAt, seg.endedAt, COMPANY_TZ)) {
      await assertNoOverlap(tx, session.employeeId, piece.startedAt, piece.endedAt);
      const ts = await ensureDraftTimesheet(tx, session.employeeId, piece.startedAt);
      const rawHours =
        (piece.endedAt.getTime() - piece.startedAt.getTime()) / 3_600_000;
      if (rawHours <= 0) continue;
      // Floor tiny positive spans to 0.01h so instantaneous stop still writes a row
      const hours = Number(round2(Math.max(0.01, rawHours)));
      const ymd = piece.startedAt.toLocaleDateString("en-CA", { timeZone: COMPANY_TZ });
      const [y, m, d] = ymd.split("-").map(Number);
      await tx.timesheetEntry.create({
        data: {
          id: newId(),
          timesheetId: ts.id,
          employeeId: session.employeeId,
          workDate: new Date(Date.UTC(y!, m! - 1, d!)),
          taskId: session.taskId,
          timeCategoryId: session.timeCategoryId,
          timerSessionId: session.id,
          startAt: piece.startedAt,
          endAt: piece.endedAt,
          durationHours: round2(hours),
          source: "timer",
          description: session.description,
          revisionNo: 1,
        },
      });
    }
  }
}

export async function startTimer(
  user: AuthUser,
  input: {
    taskId: string;
    description?: string;
    idempotencyKey?: string;
    /** Use slot 2 only when an authorised exception grant exists on an open slot-1 timer. */
    useExceptionSlot?: boolean;
  },
) {
  const employeeId = await requireEmployee(user);
  if (!can(user, "timer:use", { ownerEmployeeId: employeeId, isSelf: true })) {
    throw forbidden();
  }

  if (input.idempotencyKey) {
    const hit = await prisma.idempotencyKey.findUnique({ where: { key: input.idempotencyKey } });
    if (hit && hit.userId === user.id && hit.route === "timer.start") {
      return prisma.timerSession.findUniqueOrThrow({
        where: { id: String((hit.response as { sessionId?: string }).sessionId) },
        include: sessionInclude,
      });
    }
  }

  const task = await prisma.task.findFirst({
    where: { id: input.taskId, deletedAt: null },
    include: {
      assignments: { where: { unassignedAt: null } },
      dependencies: { include: { dependsOn: true } },
    },
  });
  if (!task) throw notFound();
  if (!TASK_TIMER_STATUSES.has(task.status)) {
    throw new AppError("INVALID_TASK_STATUS", "Timer cannot be started on this task status", 400);
  }
  const isAssignee = task.assignments.some((a) => a.employeeId === employeeId);
  if (!isAssignee) {
    throw new AppError("NOT_ASSIGNEE", "Only an assignee can start a timer on this task", 403);
  }

  const slot1 = await loadOpenSession(employeeId, 1);
  const slot2 = await loadOpenSession(employeeId, 2);
  let activeSlot = 1;
  let exceptionGrantedById: string | null = null;

  if (input.useExceptionSlot) {
    if (!slot1?.exceptionGrantedById) {
      throw new AppError(
        "NO_EXCEPTION",
        "A management exception is required to run a second timer",
        403,
      );
    }
    if (slot2) {
      throw new AppError("TIMER_ALREADY_OPEN", "Exception slot is already in use", 409);
    }
    activeSlot = 2;
    exceptionGrantedById = slot1.exceptionGrantedById;
  } else if (slot1) {
    throw new AppError(
      "TIMER_ALREADY_OPEN",
      "Stop or pause is not enough — close the open timer first",
      409,
    );
  }

  const unfinishedDeps = task.dependencies.filter(
    (d) => d.dependsOn.status !== "approved" && d.dependsOn.status !== "cancelled",
  );
  const dependencyWarning = unfinishedDeps.length > 0;

  const now = new Date();
  const sessionId = newId();
  const category = await getProductiveCategory();

  try {
    const session = await withAudit(
      {
        actorUserId: user.id,
        action: "timer.start",
        entityType: "TimerSession",
        entityId: sessionId,
        after: {
          taskId: task.id,
          status: TIMER_STATUSES.running,
          dependencyWarning,
          activeSlot,
        },
      },
      async (tx) => {
        if (task.status === "assigned") {
          await tx.task.update({
            where: { id: task.id },
            data: { status: "in_progress", version: { increment: 1 } },
          });
          await tx.taskActivity.create({
            data: {
              id: newId(),
              taskId: task.id,
              actorId: employeeId,
              type: "timer_started",
              data: { sessionId },
            },
          });
        }

        await tx.timerSession.create({
          data: {
            id: sessionId,
            employeeId,
            taskId: task.id,
            timeCategoryId: category.id,
            status: TIMER_STATUSES.running,
            activeSlot,
            startedAt: now,
            description: input.description?.trim() || null,
            exceptionGrantedById,
          },
        });
        await tx.timerSegment.create({
          data: {
            id: newId(),
            timerSessionId: sessionId,
            startedAt: now,
          },
        });

        if (input.idempotencyKey) {
          await tx.idempotencyKey.create({
            data: {
              key: input.idempotencyKey,
              userId: user.id,
              route: "timer.start",
              response: { sessionId },
            },
          });
        }

        return tx.timerSession.findUniqueOrThrow({
          where: { id: sessionId },
          include: sessionInclude,
        });
      },
    );

    return { ...session, dependencyWarning };
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: string }).code)
        : "";
    if (code === "P2002") {
      throw new AppError(
        "TIMER_ALREADY_OPEN",
        "Another timer is already active in this slot",
        409,
      );
    }
    throw err;
  }
}

/** Management grants a one-time exception so the employee may open slot 2. */
export async function grantTimerException(user: AuthUser, employeeId: string) {
  if (!can(user, "timesheet:approve", { ownerEmployeeId: employeeId })) {
    throw forbidden();
  }
  if (!user.employeeId) {
    throw new AppError("NO_EMPLOYEE", "Grantor needs an employee profile", 400);
  }
  if (user.employeeId === employeeId) {
    throw new AppError("SELF_APPROVAL", "Cannot grant yourself a timer exception", 403);
  }
  const open = await loadOpenSession(employeeId, 1);
  if (!open) {
    throw new AppError("NO_OPEN_TIMER", "Employee has no open primary timer to attach an exception to", 400);
  }
  return withAudit(
    {
      actorUserId: user.id,
      action: "timer.exception_grant",
      entityType: "TimerSession",
      entityId: open.id,
      after: { exceptionGrantedById: user.employeeId },
    },
    async (tx) =>
      tx.timerSession.update({
        where: { id: open.id },
        data: { exceptionGrantedById: user.employeeId! },
        include: sessionInclude,
      }),
  );
}

export async function pauseTimer(user: AuthUser, sessionId?: string) {
  const employeeId = await requireEmployee(user);
  const session =
    (sessionId
      ? await prisma.timerSession.findUnique({ where: { id: sessionId }, include: sessionInclude })
      : await loadAnyOpenSession(employeeId)) ?? null;
  if (!session || session.employeeId !== employeeId) throw notFound();
  if (session.status !== TIMER_STATUSES.running) {
    throw new AppError("INVALID_STATUS", "Only a running timer can be paused", 400);
  }
  if (!canTransitionTimer(session.status, TIMER_STATUSES.paused)) {
    throw new AppError("INVALID_TRANSITION", "Cannot pause", 400);
  }

  const now = new Date();
  return withAudit(
    {
      actorUserId: user.id,
      action: "timer.pause",
      entityType: "TimerSession",
      entityId: session.id,
      before: { status: session.status },
      after: { status: TIMER_STATUSES.paused },
    },
    async (tx) => {
      const openSeg = session.segments.find((s) => !s.endedAt);
      if (openSeg) {
        await tx.timerSegment.update({
          where: { id: openSeg.id },
          data: { endedAt: now },
        });
      }
      await tx.timerSession.update({
        where: { id: session.id },
        data: { status: TIMER_STATUSES.paused },
      });
      return tx.timerSession.findUniqueOrThrow({
        where: { id: session.id },
        include: sessionInclude,
      });
    },
  );
}

export async function resumeTimer(user: AuthUser, sessionId?: string) {
  const employeeId = await requireEmployee(user);
  const session =
    (sessionId
      ? await prisma.timerSession.findUnique({ where: { id: sessionId }, include: sessionInclude })
      : await loadAnyOpenSession(employeeId)) ?? null;
  if (!session || session.employeeId !== employeeId) throw notFound();
  if (session.status !== TIMER_STATUSES.paused) {
    throw new AppError("INVALID_STATUS", "Only a paused timer can be resumed", 400);
  }

  const now = new Date();
  return withAudit(
    {
      actorUserId: user.id,
      action: "timer.resume",
      entityType: "TimerSession",
      entityId: session.id,
      before: { status: session.status },
      after: { status: TIMER_STATUSES.running },
    },
    async (tx) => {
      await tx.timerSegment.create({
        data: { id: newId(), timerSessionId: session.id, startedAt: now },
      });
      await tx.timerSession.update({
        where: { id: session.id },
        data: { status: TIMER_STATUSES.running },
      });
      return tx.timerSession.findUniqueOrThrow({
        where: { id: session.id },
        include: sessionInclude,
      });
    },
  );
}

export async function stopTimer(
  user: AuthUser,
  input: { sessionId?: string; description: string; idempotencyKey?: string },
) {
  const employeeId = await requireEmployee(user);
  const description = input.description.trim();
  if (!description) {
    throw new AppError("DESCRIPTION_REQUIRED", "Work description is required to stop a timer", 400);
  }

  if (input.idempotencyKey) {
    const hit = await prisma.idempotencyKey.findUnique({ where: { key: input.idempotencyKey } });
    if (hit && hit.userId === user.id && hit.route === "timer.stop") {
      return prisma.timerSession.findUniqueOrThrow({
        where: { id: String((hit.response as { sessionId?: string }).sessionId) },
        include: sessionInclude,
      });
    }
  }

  const session =
    (input.sessionId
      ? await prisma.timerSession.findUnique({
          where: { id: input.sessionId },
          include: sessionInclude,
        })
      : await loadAnyOpenSession(employeeId)) ?? null;
  if (!session || session.employeeId !== employeeId) throw notFound();
  if (!isOpenTimerStatus(session.status)) {
    throw new AppError("INVALID_STATUS", "Timer is not open", 400);
  }

  const now = new Date();
  return withAudit(
    {
      actorUserId: user.id,
      action: "timer.stop",
      entityType: "TimerSession",
      entityId: session.id,
      before: { status: session.status },
      after: { status: TIMER_STATUSES.stopped },
    },
    async (tx) => {
      const openSeg = session.segments.find((s) => !s.endedAt);
      if (openSeg) {
        await tx.timerSegment.update({
          where: { id: openSeg.id },
          data: { endedAt: now },
        });
      }
      await tx.timerSession.update({
        where: { id: session.id },
        data: {
          status: TIMER_STATUSES.stopped,
          activeSlot: null,
          endedAt: now,
          description,
        },
      });

      const refreshed = await tx.timerSession.findUniqueOrThrow({
        where: { id: session.id },
        include: sessionInclude,
      });
      await materializeEntries(tx, refreshed);

      if (input.idempotencyKey) {
        await tx.idempotencyKey.create({
          data: {
            key: input.idempotencyKey,
            userId: user.id,
            route: "timer.stop",
            response: { sessionId: session.id },
          },
        });
      }

      return refreshed;
    },
  );
}

/** Switch: stop current with description, then start on new task. */
export async function switchTimer(
  user: AuthUser,
  input: { toTaskId: string; description: string },
) {
  await stopTimer(user, { description: input.description });
  return startTimer(user, { taskId: input.toTaskId });
}

export async function autoStopSession(sessionId: string, endedAt = new Date()) {
  const session = await prisma.timerSession.findUnique({
    where: { id: sessionId },
    include: sessionInclude,
  });
  if (!session || !isOpenTimerStatus(session.status)) return null;

  return withAudit(
    {
      actorUserId: null,
      action: "timer.auto_stop",
      entityType: "TimerSession",
      entityId: session.id,
      before: { status: session.status },
      after: { status: TIMER_STATUSES.auto_stopped },
    },
    async (tx) => {
      const openSeg = session.segments.find((s) => !s.endedAt);
      if (openSeg) {
        await tx.timerSegment.update({
          where: { id: openSeg.id },
          data: { endedAt },
        });
      }
      await tx.timerSession.update({
        where: { id: session.id },
        data: {
          status: TIMER_STATUSES.auto_stopped,
          activeSlot: null,
          endedAt,
          autoStopped: true,
        },
      });
      return tx.timerSession.findUniqueOrThrow({
        where: { id: session.id },
        include: sessionInclude,
      });
    },
  );
}

export async function confirmAutoStoppedEnd(
  user: AuthUser,
  input: { sessionId: string; confirmedEndAt: Date; description: string },
) {
  const employeeId = await requireEmployee(user);
  const description = input.description.trim();
  if (!description) {
    throw new AppError("DESCRIPTION_REQUIRED", "Work description is required", 400);
  }

  const session = await prisma.timerSession.findUnique({
    where: { id: input.sessionId },
    include: sessionInclude,
  });
  if (!session || session.employeeId !== employeeId) throw notFound();
  if (session.status !== TIMER_STATUSES.auto_stopped) {
    throw new AppError("INVALID_STATUS", "Session is not auto-stopped", 400);
  }
  if (input.confirmedEndAt.getTime() < session.startedAt.getTime()) {
    throw new AppError("INVALID_END", "End time cannot be before start", 400);
  }

  return withAudit(
    {
      actorUserId: user.id,
      action: "timer.confirm_end",
      entityType: "TimerSession",
      entityId: session.id,
      before: { endedAt: session.endedAt },
      after: { confirmedEndAt: input.confirmedEndAt, status: TIMER_STATUSES.stopped },
    },
    async (tx) => {
      // Adjust last segment end if confirming a different time
      const last = [...session.segments].reverse().find((s) => s.endedAt);
      if (last) {
        await tx.timerSegment.update({
          where: { id: last.id },
          data: { endedAt: input.confirmedEndAt },
        });
      }
      await tx.timerSession.update({
        where: { id: session.id },
        data: {
          status: TIMER_STATUSES.stopped,
          endedAt: input.confirmedEndAt,
          confirmedEndAt: input.confirmedEndAt,
          description,
        },
      });
      const refreshed = await tx.timerSession.findUniqueOrThrow({
        where: { id: session.id },
        include: sessionInclude,
      });
      await materializeEntries(tx, refreshed);
      return refreshed;
    },
  );
}

export async function listAutoStoppedNeedingConfirm(user: AuthUser) {
  const employeeId = await requireEmployee(user);
  return prisma.timerSession.findMany({
    where: { employeeId, status: TIMER_STATUSES.auto_stopped },
    include: sessionInclude,
    orderBy: { endedAt: "desc" },
  });
}

export async function getMaxOpenHours(): Promise<number> {
  const row = await prisma.systemSetting.findUnique({ where: { key: "timer.maxOpenHours" } });
  const v = row?.value;
  if (typeof v === "number") return v;
  if (typeof v === "string") return Number(v) || 10;
  return 10;
}

export async function findForgottenOpenSessions(now = new Date()) {
  const maxHours = await getMaxOpenHours();
  const cutoffMs = maxHours * 3_600_000;
  const open = await prisma.timerSession.findMany({
    where: {
      status: { in: [TIMER_STATUSES.running, TIMER_STATUSES.paused] },
      activeSlot: { not: null },
    },
    include: sessionInclude,
  });
  return open.filter((s) => {
    const hours = elapsedHours(s.segments, now);
    // Also use wall clock from startedAt as a safety net
    const wall = (now.getTime() - s.startedAt.getTime()) / 3_600_000;
    return hours >= maxHours || wall >= maxHours || now.getTime() - s.startedAt.getTime() >= cutoffMs;
  });
}

export async function processForgottenTimers(now = new Date()) {
  const forgotten = await findForgottenOpenSessions(now);
  const results = [];
  for (const s of forgotten) {
    results.push(await autoStopSession(s.id, now));
  }
  return results;
}

export { elapsedHours };
