import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/permissions/can";
import { addEvidenceUrl, submitForReview } from "@/services/task/evidence";
import { completeReview } from "@/services/quality/review";
import { newId } from "@/lib/id";

describe("quality review", () => {
  let reviewer: AuthUser;
  let assignee: AuthUser;
  let taskId: string;

  beforeAll(async () => {
    const anita = await prisma.user.findUniqueOrThrow({
      where: { email: "anita@aarambhgrow.local" },
    });
    reviewer = {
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

    const task = await prisma.task.findFirstOrThrow({ where: { code: "TSK-002" } });
    await prisma.timerSession.updateMany({
      where: { taskId: task.id, activeSlot: 1 },
      data: { activeSlot: null, status: "stopped", endedAt: new Date() },
    });
    await prisma.evidenceItem.deleteMany({ where: { taskId: task.id } });
    const reviews = await prisma.qualityReview.findMany({ where: { taskId: task.id } });
    for (const r of reviews) {
      await prisma.reworkAttribution.deleteMany({
        where: { reworkRecord: { reviewId: r.id } },
      });
      await prisma.reworkRecord.deleteMany({ where: { reviewId: r.id } });
      await prisma.qualityReviewScore.deleteMany({ where: { reviewId: r.id } });
    }
    await prisma.qualityReview.deleteMany({ where: { taskId: task.id } });
    await prisma.taskChecklistItem.updateMany({
      where: { taskId: task.id, isMandatory: true },
      data: { isDone: true },
    });
    await prisma.task.update({
      where: { id: task.id },
      data: { status: "in_progress", version: 1 },
    });
    taskId = task.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("approves a submitted task with criterion stars", async () => {
    await prisma.task.update({
      where: { id: taskId },
      data: { status: "in_progress" },
    });
    await addEvidenceUrl(assignee, {
      taskId,
      url: `https://example.com/q/${newId().slice(-6)}`,
      type: "website_url",
    });
    const before = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    expect(before.status).toBe("in_progress");
    await submitForReview(assignee, taskId, before.version);
    const submitted = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    const criteria = await prisma.qualityCriterion.findMany({
      where: { isActive: true, deletedAt: null },
    });
    const review = await completeReview(reviewer, {
      taskId,
      expectedVersion: submitted.version,
      decision: "approved",
      feedback: "Looks good",
      scores: criteria.map((c) => ({ criterionId: c.id, stars: 4 })),
    });
    expect(review.decision).toBe("approved");
    expect(Number(review.overallScore)).toBe(80);
    const task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    expect(task.status).toBe("approved");
  });
});
