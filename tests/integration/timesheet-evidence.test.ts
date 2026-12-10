import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/permissions/can";
import {
  addManualEntry,
  approveTimesheet,
  submitTimesheet,
} from "@/services/timesheet/workflow";
import { addEvidenceUrl, submitForReview } from "@/services/task/evidence";
import { AppError } from "@/lib/errors";
import { newId } from "@/lib/id";
import { weekStartMonday, COMPANY_TZ } from "@/lib/time/segments";

describe("timesheet + evidence", () => {
  let employee: AuthUser;
  let management: AuthUser;
  let taskId: string;
  let categoryId: string;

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
    const anita = await prisma.user.findUniqueOrThrow({
      where: { email: "anita@aarambhgrow.local" },
    });
    management = {
      id: anita.id,
      roleKey: "management",
      employeeId: anita.employeeId,
      ledDepartmentIds: [],
    };
    const cat = await prisma.timeCategory.findUniqueOrThrow({ where: { key: "break" } });
    categoryId = cat.id;
    const task = await prisma.task.findFirstOrThrow({ where: { code: "TSK-003" } });
    await prisma.task.update({
      where: { id: task.id },
      data: { status: "in_progress" },
    });
    await prisma.taskChecklistItem.deleteMany({ where: { taskId: task.id } });
    await prisma.evidenceItem.deleteMany({ where: { taskId: task.id } });
    taskId = task.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("submits and approves a timesheet with manual entry", async () => {
    await prisma.timerSession.updateMany({
      where: { employeeId: employee.employeeId!, activeSlot: 1 },
      data: { activeSlot: null, status: "stopped", endedAt: new Date() },
    });
    // Use a past week so we do not lock the current week for timer tests
    const day = new Date("2026-10-06T10:00:00.000Z");
    const start = new Date("2026-10-06T04:00:00.000Z");
    const end = new Date("2026-10-06T05:00:00.000Z");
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
      startAt: start,
      endAt: end,
      timeCategoryId: categoryId,
      manualReason: "Sync call",
      expectedVersion: 1,
    });

    const sheet = await prisma.timesheet.findUniqueOrThrow({
      where: {
        employeeId_weekStart: { employeeId: employee.employeeId!, weekStart },
      },
    });
    await submitTimesheet(employee, sheet.id, sheet.version);
    const submitted = await prisma.timesheet.findUniqueOrThrow({ where: { id: sheet.id } });
    expect(submitted.status).toBe("submitted");

    await approveTimesheet(management, sheet.id, submitted.version);
    const approved = await prisma.timesheet.findUniqueOrThrow({ where: { id: sheet.id } });
    expect(approved.status).toBe("approved");

    await expect(
      approveTimesheet(employee, sheet.id, approved.version),
    ).rejects.toBeInstanceOf(AppError);
  });

  it("adds evidence and submits task for review", async () => {
    await addEvidenceUrl(employee, {
      taskId,
      url: `https://example.com/evidence/${newId().slice(-6)}`,
      type: "website_url",
    });
    const task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    const submitted = await submitForReview(employee, taskId, task.version);
    expect(submitted.status).toBe("submitted_for_review");
  });
});
