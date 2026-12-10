import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/permissions/can";
import {
  addManualEntry,
  approveTimesheet,
  assertEntryMutable,
  requestTimesheetCorrection,
  submitTimesheet,
  updateDraftEntryRange,
} from "@/services/timesheet/workflow";
import { getWeekTimesheet } from "@/services/timesheet/read";
import { startTimer, stopTimer } from "@/services/timer/crud";
import { AppError } from "@/lib/errors";
import { weekStartMonday, COMPANY_TZ } from "@/lib/time/segments";
import { splitSegmentAtMidnight } from "@/lib/time/segments";

describe("timesheet gap-close (MySQL)", () => {
  let employee: AuthUser;
  let other: AuthUser;
  let management: AuthUser;
  let categoryId: string;
  let taskA: string;
  let taskB: string;

  beforeAll(async () => {
    const rohan = await prisma.user.findUniqueOrThrow({
      where: { email: "rohan@aarambhgrow.local" },
    });
    employee = {
      id: rohan.id,
      roleKey: "employee",
      employeeId: rohan.employeeId,
      ledDepartmentIds: [],
    };
    const kavya = await prisma.user.findUniqueOrThrow({
      where: { email: "kavya@aarambhgrow.local" },
    });
    other = {
      id: kavya.id,
      roleKey: "team_leader",
      employeeId: kavya.employeeId,
      ledDepartmentIds: [],
    };
    const anita = await prisma.user.findUniqueOrThrow({
      where: { email: "anita@aarambhgrow.local" },
    });
    management = {
      id: anita.id,
      roleKey: "management",
      employeeId: anita.employeeId,
      ledDepartmentIds: [],
    };
    categoryId = (await prisma.timeCategory.findUniqueOrThrow({ where: { key: "break" } })).id;
    taskA = (await prisma.task.findFirstOrThrow({ where: { code: "TSK-002" } })).id;
    taskB = (await prisma.task.findFirstOrThrow({ where: { code: "TSK-003" } })).id;

    await prisma.timerSession.updateMany({
      where: { employeeId: employee.employeeId!, activeSlot: { not: null } },
      data: { activeSlot: null, status: "stopped", endedAt: new Date() },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("rejects concurrent second startTimer (only one slot-1)", async () => {
    await prisma.timerSession.updateMany({
      where: { employeeId: employee.employeeId!, activeSlot: { not: null } },
      data: { activeSlot: null, status: "stopped", endedAt: new Date() },
    });
    await prisma.task.update({ where: { id: taskA }, data: { status: "in_progress" } });
    await prisma.task.update({ where: { id: taskB }, data: { status: "in_progress" } });

    const results = await Promise.allSettled([
      startTimer(employee, { taskId: taskA, idempotencyKey: `c1-${Date.now()}` }),
      startTimer(employee, { taskId: taskB, idempotencyKey: `c2-${Date.now()}` }),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const bad = results.filter((r) => r.status === "rejected");
    expect(ok.length).toBe(1);
    expect(bad.length).toBe(1);
    if (ok[0]?.status === "fulfilled") {
      await stopTimer(employee, {
        sessionId: ok[0].value.id,
        description: "concurrent cleanup",
      });
    }
  });

  it("rejects overlapping manual entries", async () => {
    const day = new Date("2026-09-08T10:00:00.000Z");
    const weekStart = weekStartMonday(day, COMPANY_TZ);
    await prisma.timesheetEntry.deleteMany({
      where: { employeeId: employee.employeeId!, timesheet: { weekStart } },
    });
    await prisma.timesheetApproval.deleteMany({
      where: { timesheet: { employeeId: employee.employeeId!, weekStart } },
    });
    await prisma.timesheet.deleteMany({
      where: { employeeId: employee.employeeId!, weekStart },
    });

    await addManualEntry(employee, {
      workDate: day,
      startAt: new Date("2026-09-08T04:00:00.000Z"),
      endAt: new Date("2026-09-08T05:00:00.000Z"),
      timeCategoryId: categoryId,
      manualReason: "first",
      expectedVersion: 1,
    });
    const sheet = await prisma.timesheet.findUniqueOrThrow({
      where: { employeeId_weekStart: { employeeId: employee.employeeId!, weekStart } },
    });
    await expect(
      addManualEntry(employee, {
        workDate: day,
        startAt: new Date("2026-09-08T04:30:00.000Z"),
        endAt: new Date("2026-09-08T05:30:00.000Z"),
        timeCategoryId: categoryId,
        manualReason: "overlap",
        expectedVersion: sheet.version,
      }),
    ).rejects.toMatchObject({ code: "TIME_OVERLAP" });
  });

  it("splits midnight-crossing segment into two pieces", () => {
    // 23:00 IST to 01:00 IST next day
    const start = new Date("2026-11-30T17:30:00.000Z");
    const end = new Date("2026-11-30T19:30:00.000Z");
    const pieces = splitSegmentAtMidnight(start, end, COMPANY_TZ);
    expect(pieces.length).toBe(2);
  });

  it("blocks mutation of approved entries and supports correction revisions", async () => {
    const day = new Date("2026-08-11T10:00:00.000Z");
    const weekStart = weekStartMonday(day, COMPANY_TZ);
    await prisma.timesheetEntryRevision.deleteMany({
      where: { entry: { employeeId: employee.employeeId!, timesheet: { weekStart } } },
    });
    await prisma.timesheetEntry.deleteMany({
      where: { employeeId: employee.employeeId!, timesheet: { weekStart } },
    });
    await prisma.timesheetApproval.deleteMany({
      where: { timesheet: { employeeId: employee.employeeId!, weekStart } },
    });
    await prisma.timesheet.deleteMany({
      where: { employeeId: employee.employeeId!, weekStart },
    });

    await addManualEntry(employee, {
      workDate: day,
      startAt: new Date("2026-08-11T04:00:00.000Z"),
      endAt: new Date("2026-08-11T06:00:00.000Z"),
      timeCategoryId: categoryId,
      manualReason: "immutable test",
      expectedVersion: 1,
    });
    let sheet = await prisma.timesheet.findUniqueOrThrow({
      where: { employeeId_weekStart: { employeeId: employee.employeeId!, weekStart } },
      include: { entries: true },
    });
    const entryId = sheet.entries[0]!.id;

    await updateDraftEntryRange(employee, {
      entryId,
      startAt: new Date("2026-08-11T04:15:00.000Z"),
      endAt: new Date("2026-08-11T06:00:00.000Z"),
      expectedVersion: sheet.version,
      reason: "drag adjust",
    });
    const rev = await prisma.timesheetEntryRevision.findFirst({
      where: { entryId },
    });
    expect(rev).toBeTruthy();

    sheet = await prisma.timesheet.findUniqueOrThrow({
      where: { id: sheet.id },
      include: { entries: true },
    });
    await submitTimesheet(employee, sheet.id, sheet.version);
    sheet = await prisma.timesheet.findUniqueOrThrow({ where: { id: sheet.id } });
    await approveTimesheet(management, sheet.id, sheet.version);

    await expect(assertEntryMutable(entryId)).rejects.toMatchObject({
      code: "IMMUTABLE",
    });
    await expect(
      updateDraftEntryRange(employee, {
        entryId,
        startAt: new Date("2026-08-11T05:00:00.000Z"),
        endAt: new Date("2026-08-11T07:00:00.000Z"),
        expectedVersion: sheet.version + 1,
      }),
    ).rejects.toBeInstanceOf(AppError);

    sheet = await prisma.timesheet.findUniqueOrThrow({ where: { id: sheet.id } });
    await requestTimesheetCorrection(management, sheet.id, sheet.version, "Fix hours");
    const corrected = await prisma.timesheet.findUniqueOrThrow({ where: { id: sheet.id } });
    expect(corrected.status).toBe("correction_requested");
  });

  it("IDOR: employee cannot read another employee's timesheet", async () => {
    await expect(
      getWeekTimesheet(employee, { employeeId: other.employeeId! }),
    ).rejects.toBeInstanceOf(AppError);
  });
});
