import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/permissions/can";
import {
  autoStopSession,
  confirmAutoStoppedEnd,
  pauseTimer,
  processForgottenTimers,
  resumeTimer,
  startTimer,
  stopTimer,
} from "@/services/timer/crud";
import { AppError } from "@/lib/errors";
import { newId } from "@/lib/id";

describe("timer flows", () => {
  let assignee: AuthUser;
  let taskId: string;
  let sessionId: string | null = null;

  beforeAll(async () => {
    const rohan = await prisma.user.findUniqueOrThrow({
      where: { email: "rohan@aarambhgrow.local" },
    });
    assignee = {
      id: rohan.id,
      roleKey: "employee",
      employeeId: rohan.employeeId,
      ledDepartmentIds: [],
    };

    // Prefer seeded assigned task; ensure no open timer; keep current week draft
    await prisma.timerSession.updateMany({
      where: { employeeId: rohan.employeeId!, activeSlot: 1 },
      data: { activeSlot: null, status: "stopped", endedAt: new Date() },
    });
    await prisma.timesheet.updateMany({
      where: { employeeId: rohan.employeeId!, status: { not: "draft" } },
      data: { status: "draft" },
    });

    const task = await prisma.task.findFirstOrThrow({
      where: {
        code: "TSK-002",
        deletedAt: null,
      },
    });
    await prisma.task.update({
      where: { id: task.id },
      data: { status: "assigned" },
    });
    taskId = task.id;
  });

  afterAll(async () => {
    if (sessionId) {
      await prisma.timesheetEntry.deleteMany({ where: { timerSessionId: sessionId } });
      await prisma.timerSegment.deleteMany({ where: { timerSessionId: sessionId } });
      await prisma.timerSession.delete({ where: { id: sessionId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("starts (Assigned→In Progress), pauses, resumes, stops with draft entries", async () => {
    const started = await startTimer(assignee, { taskId });
    sessionId = started.id;
    expect(started.status).toBe("running");
    expect(started.activeSlot).toBe(1);

    const task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    expect(task.status).toBe("in_progress");

    await pauseTimer(assignee, started.id);
    const paused = await prisma.timerSession.findUniqueOrThrow({ where: { id: started.id } });
    expect(paused.status).toBe("paused");

    await resumeTimer(assignee, started.id);

    // Second open timer rejected
    const other = await prisma.task.findFirstOrThrow({
      where: { code: "TSK-003", deletedAt: null },
    });
    await expect(startTimer(assignee, { taskId: other.id })).rejects.toBeInstanceOf(AppError);

    const stopped = await stopTimer(assignee, {
      sessionId: started.id,
      description: "Worked on My Day lite",
    });
    expect(stopped.status).toBe("stopped");
    expect(stopped.activeSlot).toBeNull();

    const entries = await prisma.timesheetEntry.findMany({
      where: { timerSessionId: started.id },
    });
    expect(entries.length).toBeGreaterThanOrEqual(1);
    expect(entries[0]!.source).toBe("timer");
    expect(entries[0]!.description).toBe("Worked on My Day lite");

    const audit = await prisma.auditLog.findFirst({
      where: { entityId: started.id, action: "timer.stop" },
    });
    expect(audit).toBeTruthy();
  });

  it("auto-stops and confirms end time", async () => {
    // Clear prior timer-sourced entries so a long auto-stop window cannot overlap them
    await prisma.timesheetEntryRevision.deleteMany({
      where: { entry: { employeeId: assignee.employeeId! } },
    });
    await prisma.timesheetEntry.deleteMany({
      where: { employeeId: assignee.employeeId! },
    });
    await prisma.timerSession.updateMany({
      where: { employeeId: assignee.employeeId!, activeSlot: 1 },
      data: { activeSlot: null, status: "stopped", endedAt: new Date() },
    });

    await prisma.task.update({ where: { id: taskId }, data: { status: "in_progress" } });
    const started = await startTimer(assignee, {
      taskId,
      description: "pre",
    });
    sessionId = started.id;

    const past = new Date("2026-11-01T04:00:00.000Z");
    const pastEnd = new Date("2026-11-01T15:00:00.000Z");
    await prisma.timerSession.update({
      where: { id: started.id },
      data: { startedAt: past },
    });
    await prisma.timerSegment.updateMany({
      where: { timerSessionId: started.id, endedAt: null },
      data: { startedAt: past },
    });

    const results = await processForgottenTimers(pastEnd);
    expect(results.some((r) => r && r.id === started.id)).toBe(true);

    const auto = await prisma.timerSession.findUniqueOrThrow({ where: { id: started.id } });
    expect(auto.status).toBe("auto_stopped");

    const confirmed = await confirmAutoStoppedEnd(assignee, {
      sessionId: started.id,
      confirmedEndAt: pastEnd,
      description: "Confirmed after auto-stop",
    });
    expect(confirmed.status).toBe("stopped");
    const entries = await prisma.timesheetEntry.findMany({
      where: { timerSessionId: started.id },
    });
    expect(entries.length).toBeGreaterThanOrEqual(1);
  });

  it("rejects autoStop when already closed via helper", async () => {
    const r = await autoStopSession(newId());
    expect(r).toBeNull();
  });
});
