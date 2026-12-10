import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/permissions/can";
import {
  addEvidenceFile,
  addEvidenceUrl,
  getEvidenceFileForDownload,
  submitForReview,
} from "@/services/task/evidence";
import { completeReview } from "@/services/quality/review";
import { AppError } from "@/lib/errors";
import { newId } from "@/lib/id";
import { classifyEmployeeCaused } from "@/lib/quality/rework-reasons";
import { env } from "@/lib/env";
import fs from "node:fs/promises";
import path from "node:path";

describe("quality §6.5 gap-close (MySQL)", () => {
  let management: AuthUser;
  let assignee: AuthUser;
  let otherEmployee: AuthUser;
  let taskId: string;

  beforeAll(async () => {
    const anita = await prisma.user.findUniqueOrThrow({
      where: { email: "anita@aarambhgrow.local" },
    });
    management = {
      id: anita.id,
      roleKey: "management",
      employeeId: anita.employeeId,
      ledDepartmentIds: [],
    };
    const rohan = await prisma.user.findUniqueOrThrow({
      where: { email: "rohan@aarambhgrow.local" },
    });
    assignee = {
      id: rohan.id,
      roleKey: "employee",
      employeeId: rohan.employeeId,
      ledDepartmentIds: [],
    };
    // Give Rohan quality:review scope via forging management roleKey for self-review test
    otherEmployee = {
      id: rohan.id,
      roleKey: "management",
      employeeId: rohan.employeeId,
      ledDepartmentIds: [],
    };

    const task = await prisma.task.findFirstOrThrow({ where: { code: "TSK-003" } });
    await prisma.timerSession.updateMany({
      where: { taskId: task.id, activeSlot: { not: null } },
      data: { activeSlot: null, status: "stopped", endedAt: new Date() },
    });
    const reviews = await prisma.qualityReview.findMany({ where: { taskId: task.id } });
    for (const r of reviews) {
      await prisma.reworkAttribution.deleteMany({
        where: { reworkRecord: { reviewId: r.id } },
      });
      await prisma.reworkRecord.deleteMany({ where: { reviewId: r.id } });
      await prisma.qualityReviewScore.deleteMany({ where: { reviewId: r.id } });
    }
    await prisma.qualityReview.deleteMany({ where: { taskId: task.id } });
    await prisma.evidenceItem.deleteMany({ where: { taskId: task.id } });
    await prisma.taskChecklistItem.updateMany({
      where: { taskId: task.id, isMandatory: true },
      data: { isDone: true },
    });
    await prisma.task.update({
      where: { id: task.id },
      data: { status: "in_progress", version: 1, firstSubmittedAt: null, finalApprovedAt: null },
    });
    // Ensure Rohan is assignee
    await prisma.taskAssignment.deleteMany({ where: { taskId: task.id } });
    await prisma.taskAssignment.create({
      data: {
        id: newId(),
        taskId: task.id,
        employeeId: rohan.employeeId!,
        contributionShare: "1.0000",
      },
    });
    taskId = task.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("classifies rework causes correctly", () => {
    expect(classifyEmployeeCaused("employee_mistake")).toBe(true);
    expect(classifyEmployeeCaused("client_change")).toBe(false);
    expect(classifyEmployeeCaused("management_change")).toBe(false);
    expect(classifyEmployeeCaused("other", true)).toBe(true);
    expect(classifyEmployeeCaused("other", false)).toBe(false);
    expect(() => classifyEmployeeCaused("other")).toThrow();
  });

  it("rejects submit without evidence", async () => {
    await prisma.evidenceItem.deleteMany({ where: { taskId } });
    await prisma.task.update({ where: { id: taskId }, data: { status: "in_progress", version: 1 } });
    await expect(submitForReview(assignee, taskId, 1)).rejects.toMatchObject({
      code: "EVIDENCE_REQUIRED",
    });
  });

  it("rejects fake extension upload (magic bytes)", async () => {
    const fake = Buffer.from("not an image at all");
    await expect(
      addEvidenceFile(assignee, {
        taskId,
        type: "screenshot",
        originalName: "evil.png",
        bytes: fake,
      }),
    ).rejects.toMatchObject({ code: "INVALID_FILE" });
  });

  it("accepts real PNG and blocks IDOR download", async () => {
    // Minimal 1x1 PNG
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    await prisma.task.update({ where: { id: taskId }, data: { status: "in_progress" } });
    const item = await addEvidenceFile(assignee, {
      taskId,
      type: "screenshot",
      originalName: "ok.png",
      bytes: png,
    });
    expect(item.fileAssetId).toBeTruthy();

    const strangerUser = await prisma.user.findUniqueOrThrow({
      where: { email: "kavya@aarambhgrow.local" },
    });
    // Kavya is not an assignee on this task → task:read should fail → IDOR notFound
    const stranger: AuthUser = {
      id: strangerUser.id,
      roleKey: "employee",
      employeeId: strangerUser.employeeId,
      ledDepartmentIds: [],
    };
    await expect(getEvidenceFileForDownload(stranger, item.id)).rejects.toBeInstanceOf(
      AppError,
    );

    // Cleanup file path exists under upload dir
    const fa = await prisma.fileAsset.findUniqueOrThrow({ where: { id: item.fileAssetId! } });
    const abs = path.resolve(env.UPLOAD_DIR, fa.storageKey);
    await expect(fs.stat(abs)).resolves.toBeTruthy();
  });

  it("blocks self-review even if role would allow quality:review", async () => {
    await prisma.task.update({
      where: { id: taskId },
      data: { status: "in_progress", version: { increment: 1 } },
    });
    await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    await addEvidenceUrl(assignee, {
      taskId,
      url: `https://example.com/self/${newId().slice(-6)}`,
      type: "website_url",
    });
    const again = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    await submitForReview(assignee, taskId, again.version);
    const submitted = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    const criteria = await prisma.qualityCriterion.findMany({
      where: { isActive: true, deletedAt: null },
    });
    await expect(
      completeReview(otherEmployee, {
        taskId,
        expectedVersion: submitted.version,
        decision: "approved",
        scores: criteria.map((c) => ({ criterionId: c.id, stars: 5 })),
      }),
    ).rejects.toMatchObject({ code: "SELF_REVIEW" });
  });

  it("rework then resubmit then approve with immutable cycles", async () => {
    // Reset to submitted as management-reviewable (Anita not assignee)
    await prisma.task.update({
      where: { id: taskId },
      data: { status: "submitted_for_review" },
    });
    await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    const criteria = await prisma.qualityCriterion.findMany({
      where: { isActive: true, deletedAt: null },
    });

    // Ensure a clean submitted state for this cycle
    let task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    if (task.status !== "submitted_for_review") {
      await prisma.task.update({
        where: { id: taskId },
        data: { status: "submitted_for_review" },
      });
      task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    }
    const rework = await completeReview(management, {
      taskId,
      expectedVersion: task.version,
      decision: "rework",
      feedback: "Needs polish",
      reasonCode: "poor_quality",
      scores: criteria.map((c) => ({ criterionId: c.id, stars: 2 })),
    });
    expect(rework.cycleNo).toBeGreaterThanOrEqual(1);
    expect(rework.rework?.employeeCaused).toBe(true);
    expect(rework.rework?.reasonCode).toBe("poor_quality");

    task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    expect(task.status).toBe("rework_required");
    await addEvidenceUrl(assignee, {
      taskId,
      url: `https://example.com/r2/${newId().slice(-6)}`,
      type: "website_url",
    });
    task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    await submitForReview(assignee, taskId, task.version);
    const openRework = await prisma.reworkRecord.findFirst({
      where: { taskId, resubmittedAt: { not: null } },
      orderBy: { requestedAt: "desc" },
    });
    expect(openRework?.resubmittedAt).toBeTruthy();

    task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    const approved = await completeReview(management, {
      taskId,
      expectedVersion: task.version,
      decision: "approved",
      scores: criteria.map((c) => ({ criterionId: c.id, stars: 5 })),
    });
    expect(approved.cycleNo).toBeGreaterThan(1);
    expect(approved.isFirstPass).toBe(false);
    task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    expect(task.status).toBe("approved");

    // Client change classification on a fresh rework path is covered by unit helper above
  });

  it("never marks client_change as employee-caused without override", async () => {
    expect(classifyEmployeeCaused("client_change")).toBe(false);
  });
});
