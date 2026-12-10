import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/permissions/can";
import { AppError } from "@/lib/errors";
import { calculateEvaluation, getEvaluation } from "@/services/performance/evaluate";
import {
  adjustAppraisal,
  approveAppraisal,
  publishAppraisal,
  acknowledgeAppraisal,
} from "@/services/appraisal/workflow";

describe("KPI appraisal §7 gap-close (MySQL)", () => {
  let management: AuthUser;
  let employee: AuthUser;
  let employeeId: string;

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
    employeeId = rohan.employeeId!;
    employee = {
      id: rohan.id,
      roleKey: "employee",
      employeeId,
      ledDepartmentIds: [],
    };
  });

  it("calculates versioned evaluation and employee cannot fetch unpublished", async () => {
    const periodMonth = "2026-10";
    // Ensure rating for communication leaf
    await prisma.managerRating.upsert({
      where: {
        employeeId_periodMonth: { employeeId, periodMonth },
      },
      create: {
        id: (await import("@/lib/id")).newId(),
        employeeId,
        periodMonth,
        rating: 4,
        ratedById: management.employeeId!,
      },
      update: { rating: 4 },
    });

    const ev1 = await calculateEvaluation(management, { employeeId, periodMonth });
    expect(ev1.version).toBeGreaterThanOrEqual(1);
    expect(ev1.components.length).toBeGreaterThan(0);

    await expect(getEvaluation(employee, ev1.id)).rejects.toBeInstanceOf(AppError);

    const ev2 = await calculateEvaluation(management, { employeeId, periodMonth });
    expect(ev2.version).toBe(ev1.version + 1);
  });

  it("adjustments are append-only; publish freezes; self-approve blocked", async () => {
    const periodMonth = "2026-09";
    // Clean prior run state so repeated test runs start from an unpublished month.
    const priorApp = await prisma.monthlyAppraisal.findUnique({
      where: { employeeId_periodMonth: { employeeId, periodMonth } },
    });
    if (priorApp) {
      await prisma.appraisalAdjustment.deleteMany({ where: { appraisalId: priorApp.id } });
      await prisma.appraisalFeedback.deleteMany({ where: { appraisalId: priorApp.id } });
      await prisma.monthlyAppraisal.delete({ where: { id: priorApp.id } });
    }
    const priorEvals = await prisma.kPIEvaluation.findMany({
      where: { employeeId, periodMonth },
      select: { id: true },
    });
    if (priorEvals.length) {
      await prisma.kPIScoreComponent.deleteMany({
        where: { evaluationId: { in: priorEvals.map((e) => e.id) } },
      });
      await prisma.kPIEvaluation.deleteMany({ where: { id: { in: priorEvals.map((e) => e.id) } } });
    }
    await prisma.managerRating.upsert({
      where: { employeeId_periodMonth: { employeeId, periodMonth } },
      create: {
        id: (await import("@/lib/id")).newId(),
        employeeId,
        periodMonth,
        rating: 3,
        ratedById: management.employeeId!,
      },
      update: { rating: 3 },
    });
    await calculateEvaluation(management, { employeeId, periodMonth });
    const app = await prisma.monthlyAppraisal.findUniqueOrThrow({
      where: { employeeId_periodMonth: { employeeId, periodMonth } },
    });

    await adjustAppraisal(management, {
      appraisalId: app.id,
      previousScore: Number(app.finalScore ?? 0),
      revisedScore: Number(app.finalScore ?? 0) + 1,
      reason: "test adjust 1",
    });
    await adjustAppraisal(management, {
      appraisalId: app.id,
      previousScore: Number(app.finalScore ?? 0) + 1,
      revisedScore: Number(app.finalScore ?? 0) + 2,
      reason: "test adjust 2",
    });
    const adjustments = await prisma.appraisalAdjustment.findMany({
      where: { appraisalId: app.id },
      orderBy: { createdAt: "asc" },
    });
    expect(adjustments.length).toBeGreaterThanOrEqual(2);

    // Self-approve as Rohan forged management — still same employeeId
    const selfMgmt: AuthUser = {
      ...employee,
      roleKey: "management",
    };
    await expect(
      approveAppraisal(selfMgmt, { appraisalId: app.id, justification: "self" }),
    ).rejects.toMatchObject({ code: "SELF_APPROVAL" });

    const needsReview = (
      await prisma.kPIEvaluation.findUniqueOrThrow({ where: { id: app.evaluationId! } })
    ).needsManualReview;
    await approveAppraisal(management, {
      appraisalId: app.id,
      justification: needsReview ? "Coverage accepted for test" : undefined,
    });
    await publishAppraisal(management, app.id);

    await expect(
      calculateEvaluation(management, { employeeId, periodMonth }),
    ).rejects.toMatchObject({ code: "FROZEN" });

    const frozen = await prisma.kPIEvaluation.findUniqueOrThrow({
      where: { id: app.evaluationId! },
    });
    const scoreBefore = String(frozen.finalScore);

    await acknowledgeAppraisal(employee, { appraisalId: app.id, comment: "ok" });
    const after = await prisma.kPIEvaluation.findUniqueOrThrow({
      where: { id: app.evaluationId! },
    });
    expect(String(after.finalScore)).toBe(scoreBefore);
  });
});
