import type { PrismaClient } from "../../generated/prisma/client";
import { newId, nextSeqCode } from "../../lib/id";
import { elapsedHours, TIMER_STATUSES } from "../../lib/time/segments";

export function createWorkerHandlers(prisma: PrismaClient, workerId: string) {
  async function claimNext() {
    const now = new Date();
    const candidate = await prisma.job.findFirst({
      where: { status: "pending", runAt: { lte: now } },
      orderBy: { runAt: "asc" },
    });
    if (!candidate) return null;

    const updated = await prisma.job.updateMany({
      where: { id: candidate.id, status: "pending" },
      data: {
        status: "running",
        lockedBy: workerId,
        lockedAt: now,
        attempts: { increment: 1 },
      },
    });
    if (updated.count !== 1) return null;
    return prisma.job.findUnique({ where: { id: candidate.id } });
  }

  async function getMaxOpenHours(): Promise<number> {
    const row = await prisma.systemSetting.findUnique({ where: { key: "timer.maxOpenHours" } });
    const v = row?.value;
    if (typeof v === "number") return v;
    if (typeof v === "string") return Number(v) || 10;
    return 10;
  }

  async function enqueueJob(
    type: string,
    dedupeKey: string,
    payload: object = {},
    runAt = new Date(),
  ) {
    try {
      await prisma.job.create({
        data: {
          id: newId(),
          type,
          payload,
          status: "pending",
          runAt,
          dedupeKey,
        },
      });
    } catch {
      /* unique dedupe */
    }
  }

  async function handleForgottenTimers() {
    const now = new Date();
    const maxHours = await getMaxOpenHours();
    const cutoffMs = maxHours * 3_600_000;
    const open = await prisma.timerSession.findMany({
      where: {
        status: { in: [TIMER_STATUSES.running, TIMER_STATUSES.paused] },
        activeSlot: { not: null },
      },
      include: { segments: true },
    });

    let count = 0;
    for (const s of open) {
      const hours = elapsedHours(s.segments, now);
      const wall = now.getTime() - s.startedAt.getTime();
      if (hours < maxHours && wall < cutoffMs) continue;

      const openSeg = s.segments.find((seg) => !seg.endedAt);
      await prisma.$transaction(async (tx) => {
        if (openSeg) {
          await tx.timerSegment.update({
            where: { id: openSeg.id },
            data: { endedAt: now },
          });
        }
        await tx.timerSession.update({
          where: { id: s.id },
          data: {
            status: TIMER_STATUSES.auto_stopped,
            activeSlot: null,
            endedAt: now,
            autoStopped: true,
          },
        });
        await tx.auditLog.create({
          data: {
            id: newId(),
            actorUserId: null,
            action: "timer.auto_stop",
            entityType: "TimerSession",
            entityId: s.id,
            before: { status: s.status },
            after: { status: TIMER_STATUSES.auto_stopped },
          },
        });
      });
      count += 1;
    }
    if (count) console.log(`[${workerId}] auto-stopped ${count} forgotten timer(s)`);
    return count;
  }

  async function emitToEmployee(
    employeeId: string,
    input: {
      type: string;
      title: string;
      link?: string;
      dedupeKey: string;
    },
  ) {
    const user = await prisma.user.findFirst({
      where: { employeeId, deletedAt: null, status: "active" },
    });
    if (!user) return;

    const inAppKey = `${input.dedupeKey}:in_app`;
    const existing = await prisma.notificationOutbox.findUnique({ where: { dedupeKey: inAppKey } });
    if (existing) return;

    const prefs = await prisma.notificationPreference.findMany({
      where: { userId: user.id, eventType: input.type },
    });
    const prefMap = new Map(prefs.map((p) => [p.channel, p.enabled]));
    const notificationId = newId();
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.notification.create({
        data: {
          id: notificationId,
          userId: user.id,
          type: input.type,
          title: input.title.slice(0, 255),
          link: input.link ?? null,
        },
      });
      for (const channel of ["in_app", "email", "whatsapp"] as const) {
        if ((prefMap.get(channel) ?? true) === false) continue;
        try {
          await tx.notificationOutbox.create({
            data: {
              id: newId(),
              notificationId,
              channel,
              status: channel === "in_app" ? "delivered" : "pending",
              attempts: channel === "in_app" ? 1 : 0,
              deliveredAt: channel === "in_app" ? now : null,
              dedupeKey: `${input.dedupeKey}:${channel}`,
              payload: {},
            },
          });
        } catch {
          /* unique */
        }
      }
    });
  }

  async function handleDeadlineReminders() {
    const now = new Date();
    const approaching = new Date(now.getTime() + 3 * 86_400_000);
    const tasks = await prisma.task.findMany({
      where: {
        deletedAt: null,
        status: { notIn: ["approved", "cancelled"] },
        currentDeadline: { not: null, lte: approaching },
      },
      include: { assignments: { where: { unassignedAt: null } } },
      take: 200,
    });
    let n = 0;
    for (const t of tasks) {
      const overdue = t.currentDeadline! < now;
      const type = overdue ? "deadline.overdue" : "deadline.approaching";
      const title = overdue ? `Overdue: ${t.title}` : `Deadline approaching: ${t.title}`;
      for (const a of t.assignments) {
        await emitToEmployee(a.employeeId, {
          type,
          title,
          link: `/tasks/${t.id}`,
          dedupeKey: `${type}:${t.id}:${t.currentDeadline!.toISOString().slice(0, 10)}:${a.employeeId}`,
        });
        n += 1;
      }
    }
    if (n) console.log(`[${workerId}] deadline alerts touched ${n} assignee(s)`);
    return n;
  }

  async function handleNotificationOutbox() {
    const pending = await prisma.notificationOutbox.findMany({
      where: { status: "pending", channel: { in: ["email", "whatsapp"] } },
      orderBy: { createdAt: "asc" },
      take: 50,
    });
    for (const row of pending) {
      console.log(
        `[${workerId}] outbox-stub channel=${row.channel} notification=${row.notificationId}`,
      );
      await prisma.notificationOutbox.update({
        where: { id: row.id },
        data: {
          status: "delivered",
          attempts: { increment: 1 },
          deliveredAt: new Date(),
          lastError: "stub: no-op adapter",
        },
      });
    }
    if (pending.length) console.log(`[${workerId}] drained ${pending.length} outbox row(s)`);
    return pending.length;
  }

  async function handleAppraisalPending() {
    const month = new Date().toISOString().slice(0, 7);
    const pending = await prisma.monthlyAppraisal.findMany({
      where: {
        periodMonth: month,
        status: { in: ["draft", "calculated", "adjusted"] },
      },
      take: 100,
    });
    const managers = await prisma.user.findMany({
      where: {
        deletedAt: null,
        status: "active",
        role: { key: { in: ["management", "super_admin"] } },
      },
      take: 20,
    });
    for (const m of managers) {
      if (pending.length === 0) continue;
      const inAppKey = `appraisal.pending:${month}:${m.id}:in_app`;
      const existing = await prisma.notificationOutbox.findUnique({ where: { dedupeKey: inAppKey } });
      if (existing) continue;
      const notificationId = newId();
      const now = new Date();
      await prisma.$transaction(async (tx) => {
        await tx.notification.create({
          data: {
            id: notificationId,
            userId: m.id,
            type: "appraisal.pending",
            title: `${pending.length} appraisal(s) need attention for ${month}`,
            link: "/appraisals",
          },
        });
        for (const channel of ["in_app", "email", "whatsapp"] as const) {
          try {
            await tx.notificationOutbox.create({
              data: {
                id: newId(),
                notificationId,
                channel,
                status: channel === "in_app" ? "delivered" : "pending",
                attempts: channel === "in_app" ? 1 : 0,
                deliveredAt: channel === "in_app" ? now : null,
                dedupeKey: `appraisal.pending:${month}:${m.id}:${channel}`,
                payload: { count: pending.length },
              },
            });
          } catch {
            /* unique */
          }
        }
      });
    }
  }

  async function handleMonthEndSnapshot() {
    const now = new Date();
    if (now.getUTCDate() !== 1) return 0;
    const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const periodMonth = prev.toISOString().slice(0, 7);
    const employees = await prisma.employee.findMany({
      where: { status: "active", deletedAt: null },
      select: { id: true },
    });
    for (const e of employees) {
      await enqueueJob(
        "appraisal_calculate_stub",
        `appraisal_calculate:${periodMonth}:${e.id}`,
        { employeeId: e.id, periodMonth },
      );
    }
    console.log(`[${workerId}] month_end_snapshot enqueued ${employees.length} calculate stubs`);
    return employees.length;
  }

  async function handleTaskRecurrenceSpawn(job: { id: string; payload: unknown }) {
    const payload = (job.payload ?? {}) as { taskId?: string };
    const taskId = payload.taskId;
    if (!taskId) return;

    const recurrence = await prisma.taskRecurrence.findFirst({
      where: { taskId, isActive: true },
      include: {
        task: {
          include: {
            assignments: { where: { unassignedAt: null } },
            checklistItems: true,
            subtasks: true,
          },
        },
      },
    });
    if (!recurrence || !recurrence.task || recurrence.task.deletedAt) return;

    const source = recurrence.task;
    const now = new Date();
    if (recurrence.nextRunAt.getTime() > now.getTime() + 60_000) return;

    const dayKey = recurrence.nextRunAt.toISOString().slice(0, 10);
    const spawnDedupe = `task_recurrence_spawned:${taskId}:${dayKey}`;
    const already = await prisma.job.findFirst({
      where: { dedupeKey: spawnDedupe, status: "done" },
    });
    if (already) return;

    const existingCodes = await prisma.task.findMany({ select: { code: true } });
    const newTaskId = newId();
    const code = nextSeqCode(
      "TSK",
      existingCodes.map((t) => t.code),
    );

    await prisma.$transaction(async (tx) => {
      await tx.task.create({
        data: {
          id: newTaskId,
          code,
          title: source.title,
          description: source.description,
          departmentId: source.departmentId,
          projectId: source.projectId,
          categoryId: source.categoryId,
          complexityLevelId: source.complexityLevelId,
          status: source.assignments.length ? "assigned" : "new",
          priority: source.priority,
          creatorId: source.creatorId,
          isProposal: false,
          originalEstimateHours: source.originalEstimateHours,
          currentEstimateHours: source.currentEstimateHours,
          originalDeadline: source.originalDeadline,
          currentDeadline: source.currentDeadline,
        },
      });
      for (const a of source.assignments) {
        await tx.taskAssignment.create({
          data: {
            id: newId(),
            taskId: newTaskId,
            employeeId: a.employeeId,
            contributionShare: a.contributionShare,
            allocatedHours: a.allocatedHours,
          },
        });
      }
      for (const item of source.checklistItems) {
        await tx.taskChecklistItem.create({
          data: {
            id: newId(),
            taskId: newTaskId,
            label: item.label,
            isMandatory: item.isMandatory,
            isDone: false,
            sortOrder: item.sortOrder,
          },
        });
      }
      for (const s of source.subtasks) {
        await tx.subtask.create({
          data: {
            id: newId(),
            taskId: newTaskId,
            title: s.title,
            isDone: false,
            sortOrder: s.sortOrder,
          },
        });
      }

      const next = new Date(recurrence.nextRunAt);
      if (recurrence.frequency === "monthly") {
        next.setMonth(next.getMonth() + (recurrence.intervalCount || 1));
      } else {
        next.setDate(next.getDate() + 7 * (recurrence.intervalCount || 1));
      }
      await tx.taskRecurrence.update({
        where: { taskId },
        data: { lastSpawnedAt: now, nextRunAt: next },
      });
      try {
        await tx.job.create({
          data: {
            id: newId(),
            type: "task_recurrence_spawn",
            payload: { taskId },
            status: "pending",
            runAt: next,
            dedupeKey: `task_recurrence:${taskId}:${next.toISOString().slice(0, 10)}`,
          },
        });
      } catch {
        /* unique */
      }
      try {
        await tx.job.create({
          data: {
            id: newId(),
            type: "task_recurrence_spawn_marker",
            payload: { taskId, spawnedTaskId: newTaskId },
            status: "done",
            runAt: now,
            dedupeKey: spawnDedupe,
          },
        });
      } catch {
        /* unique */
      }
    });
    console.log(`[${workerId}] spawned recurrence ${code} from ${source.code}`);
  }

  async function handle(job: { id: string; type: string; payload: unknown }) {
    if (job.type === "forgotten_timers") {
      await handleForgottenTimers();
    } else if (job.type === "task_recurrence_spawn") {
      await handleTaskRecurrenceSpawn(job);
    } else if (job.type === "task_recurrence_spawn_marker") {
      /* marker only */
    } else if (job.type === "deadline_reminders" || job.type === "overdue_alerts") {
      await handleDeadlineReminders();
    } else if (job.type === "notification_outbox") {
      await handleNotificationOutbox();
    } else if (job.type === "appraisal_pending") {
      await handleAppraisalPending();
    } else if (job.type === "month_end_snapshot") {
      await handleMonthEndSnapshot();
    } else if (job.type === "appraisal_calculate_stub") {
      console.log(`[${workerId}] appraisal_calculate_stub`, job.payload);
    } else {
      console.log(`[${workerId}] noop ${job.type} (${job.id})`);
    }
    await prisma.job.update({
      where: { id: job.id },
      data: { status: "done", lastError: null },
    });
  }

  return {
    claimNext,
    enqueueJob,
    handle,
    handleForgottenTimers,
    handleDeadlineReminders,
    handleNotificationOutbox,
    handleAppraisalPending,
    handleMonthEndSnapshot,
  };
}

/** Run a single maintenance & job-drain pass (used by Vercel Cron). */
export async function runWorkerTick(prisma: PrismaClient, workerId = "cron-worker") {
  const handlers = createWorkerHandlers(prisma, workerId);
  const forgottenStopped = await handlers.handleForgottenTimers();
  const deadlineAlerts = await handlers.handleDeadlineReminders();
  const outboxDrained = await handlers.handleNotificationOutbox();
  await handlers.handleAppraisalPending();
  const monthEndEnqueued = await handlers.handleMonthEndSnapshot();

  let jobsProcessed = 0;
  for (let i = 0; i < 25; i++) {
    const job = await handlers.claimNext();
    if (!job) break;
    await handlers.handle(job);
    jobsProcessed += 1;
  }

  return {
    forgottenStopped,
    deadlineAlerts,
    outboxDrained,
    monthEndEnqueued,
    jobsProcessed,
  };
}
