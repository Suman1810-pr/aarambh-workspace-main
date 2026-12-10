import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";

export async function listAppraisals(
  user: AuthUser,
  input?: { periodMonth?: string; status?: string },
) {
  if (!can(user, "kpi:read_live") && !can(user, "appraisal:calculate") && !can(user, "appraisal:read_published")) {
    throw forbidden();
  }
  const where: Record<string, unknown> = {};
  if (input?.periodMonth) where.periodMonth = input.periodMonth;
  if (input?.status) where.status = input.status;
  if (!can(user, "kpi:read_live") && !can(user, "appraisal:calculate")) {
    if (!user.employeeId) return [];
    where.status = { in: ["published", "acknowledged"] };
    where.employeeId = user.employeeId;
  }
  return prisma.monthlyAppraisal.findMany({
    where,
    include: {
      employee: { select: { id: true, fullName: true, employeeCode: true, departmentId: true } },
      evaluation: { include: { components: { include: { kpiDefinition: true } } } },
      adjustments: { orderBy: { createdAt: "asc" } },
      feedback: true,
    },
    orderBy: [{ periodMonth: "desc" }, { updatedAt: "desc" }],
  });
}

export async function getAppraisal(user: AuthUser, id: string) {
  const app = await prisma.monthlyAppraisal.findUnique({
    where: { id },
    include: {
      employee: true,
      evaluation: {
        include: {
          components: { include: { kpiDefinition: true } },
          weightSet: { include: { items: true } },
        },
      },
      adjustments: { orderBy: { createdAt: "asc" }, include: { author: true } },
      feedback: true,
    },
  });
  if (!app) throw notFound();
  const published = ["published", "acknowledged"].includes(app.status);
  const isOwner = app.employeeId === user.employeeId;
  if (published) {
    if (
      !can(user, "appraisal:read_published", {
        isSelf: isOwner,
        ownerEmployeeId: app.employeeId,
      }) &&
      !can(user, "kpi:read_live")
    ) {
      throw forbidden();
    }
    return app;
  }
  if (!can(user, "kpi:read_live") && !can(user, "appraisal:calculate")) {
    throw forbidden();
  }
  return app;
}

export async function openForReview(user: AuthUser, appraisalId: string) {
  if (!can(user, "appraisal:adjust") && !can(user, "appraisal:approve")) throw forbidden();
  const app = await prisma.monthlyAppraisal.findUnique({ where: { id: appraisalId } });
  if (!app) throw notFound();
  if (app.status !== "calculated" && app.status !== "adjusted") {
    throw new AppError("INVALID_STATUS", "Must be calculated or adjusted", 400);
  }
  await prisma.monthlyAppraisal.update({
    where: { id: appraisalId },
    data: { status: "under_review" },
  });
  return getAppraisal(user, appraisalId);
}

export async function adjustAppraisal(
  user: AuthUser,
  input: {
    appraisalId: string;
    previousScore: number;
    revisedScore: number;
    reason: string;
    kpiDefinitionId?: string;
  },
) {
  if (!can(user, "appraisal:adjust")) throw forbidden();
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee required", 400);
  if (!input.reason.trim()) throw new AppError("REASON_REQUIRED", "Reason required", 400);
  const app = await prisma.monthlyAppraisal.findUnique({ where: { id: input.appraisalId } });
  if (!app) throw notFound();
  if (["published", "acknowledged"].includes(app.status)) {
    throw new AppError("FROZEN", "Cannot adjust published appraisal", 409);
  }
  if (!["under_review", "adjusted", "calculated"].includes(app.status)) {
    throw new AppError("INVALID_STATUS", "Cannot adjust in this status", 400);
  }

  const adjId = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "appraisal.adjust",
      entityType: "AppraisalAdjustment",
      entityId: adjId,
      after: input,
    },
    async (tx) => {
      await tx.appraisalAdjustment.create({
        data: {
          id: adjId,
          appraisalId: input.appraisalId,
          kpiDefinitionId: input.kpiDefinitionId ?? null,
          previousScore: input.previousScore,
          revisedScore: input.revisedScore,
          reason: input.reason.trim(),
          authorId: user.employeeId!,
        },
      });
      await tx.monthlyAppraisal.update({
        where: { id: input.appraisalId },
        data: {
          status: "adjusted",
          finalScore: input.revisedScore,
        },
      });
    },
  );
  return getAppraisal(user, input.appraisalId);
}

export async function approveAppraisal(
  user: AuthUser,
  input: { appraisalId: string; justification?: string },
) {
  if (!can(user, "appraisal:approve")) throw forbidden();
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee required", 400);
  const app = await prisma.monthlyAppraisal.findUnique({
    where: { id: input.appraisalId },
    include: { evaluation: true },
  });
  if (!app) throw notFound();
  if (app.employeeId === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "Cannot approve own appraisal", 403);
  }
  if (!["under_review", "adjusted", "calculated"].includes(app.status)) {
    throw new AppError("INVALID_STATUS", "Not ready for approval", 400);
  }
  if (app.evaluation?.needsManualReview && !input.justification?.trim()) {
    throw new AppError(
      "JUSTIFICATION_REQUIRED",
      "Coverage below threshold — justification required",
      400,
    );
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "appraisal.approve",
      entityType: "MonthlyAppraisal",
      entityId: app.id,
    },
    async (tx) => {
      await tx.monthlyAppraisal.update({
        where: { id: app.id },
        data: {
          status: "approved",
          approvedById: user.employeeId,
          approveJustification: input.justification?.trim() || null,
        },
      });
    },
  );
  return getAppraisal(user, app.id);
}

export async function publishAppraisal(user: AuthUser, appraisalId: string) {
  if (!can(user, "appraisal:publish")) throw forbidden();
  const app = await prisma.monthlyAppraisal.findUnique({ where: { id: appraisalId } });
  if (!app) throw notFound();
  if (app.status !== "approved") {
    throw new AppError("INVALID_STATUS", "Must be approved first", 400);
  }
  await withAudit(
    {
      actorUserId: user.id,
      action: "appraisal.publish",
      entityType: "MonthlyAppraisal",
      entityId: appraisalId,
    },
    async (tx) => {
      await tx.monthlyAppraisal.update({
        where: { id: appraisalId },
        data: { status: "published", publishedAt: new Date() },
      });
    },
  );
  try {
    const { emitToEmployeeUser } = await import("@/services/notification/emit");
    await emitToEmployeeUser(app.employeeId, {
      type: "appraisal.published",
      title: `Appraisal published for ${app.periodMonth}`,
      link: "/my-appraisal",
      dedupeKey: `appraisal.published:${appraisalId}`,
    });
  } catch {
    /* non-fatal */
  }
  return getAppraisal(user, appraisalId);
}

export async function acknowledgeAppraisal(
  user: AuthUser,
  input: { appraisalId: string; comment?: string },
) {
  if (!can(user, "appraisal:acknowledge", { isSelf: true, ownerEmployeeId: user.employeeId })) {
    throw forbidden();
  }
  const app = await prisma.monthlyAppraisal.findUnique({ where: { id: input.appraisalId } });
  if (!app) throw notFound();
  if (app.employeeId !== user.employeeId) throw forbidden();
  if (app.status !== "published" && app.status !== "acknowledged") {
    throw new AppError("INVALID_STATUS", "Only published appraisals can be acknowledged", 400);
  }
  await prisma.monthlyAppraisal.update({
    where: { id: app.id },
    data: {
      status: "acknowledged",
      acknowledgedAt: new Date(),
      employeeComment: input.comment?.trim() || null,
    },
  });
  return getAppraisal(user, app.id);
}

export async function addFeedback(
  user: AuthUser,
  input: {
    appraisalId: string;
    kind: "strength" | "improvement" | "comment";
    body: string;
    visibleToEmployee?: boolean;
  },
) {
  if (!can(user, "appraisal:adjust") && !can(user, "appraisal:approve")) throw forbidden();
  const app = await prisma.monthlyAppraisal.findUnique({ where: { id: input.appraisalId } });
  if (!app) throw notFound();
  await prisma.appraisalFeedback.create({
    data: {
      id: newId(),
      appraisalId: input.appraisalId,
      kind: input.kind,
      body: input.body,
      visibleToEmployee: input.visibleToEmployee ?? true,
    },
  });
  return getAppraisal(user, input.appraisalId);
}

export async function proposeTarget(
  user: AuthUser,
  input: {
    employeeId: string;
    kpiDefinitionId: string;
    periodMonth: string;
    targetType: "numeric" | "percentage" | "checklist";
    baseValue: number;
    checklistJson?: unknown;
  },
) {
  if (!can(user, "kpi:configure") && !can(user, "appraisal:calculate")) throw forbidden();
  const id = newId();
  await prisma.kPITarget.create({
    data: {
      id,
      employeeId: input.employeeId,
      kpiDefinitionId: input.kpiDefinitionId,
      periodMonth: input.periodMonth,
      targetType: input.targetType,
      baseValue: input.baseValue,
      checklistJson: input.checklistJson as never,
      status: "proposed",
      proposedById: user.employeeId,
      revisionNo: 1,
    },
  });
  return prisma.kPITarget.findUniqueOrThrow({ where: { id } });
}

export async function approveTarget(user: AuthUser, targetId: string) {
  if (!can(user, "appraisal:approve") && !can(user, "kpi:configure")) throw forbidden();
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee required", 400);
  const t = await prisma.kPITarget.findUnique({ where: { id: targetId } });
  if (!t) throw notFound();
  if (t.employeeId === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "Cannot approve own target", 403);
  }
  return prisma.kPITarget.update({
    where: { id: targetId },
    data: { status: "approved", approvedById: user.employeeId },
  });
}

export async function reviseTarget(
  user: AuthUser,
  input: {
    employeeId: string;
    kpiDefinitionId: string;
    periodMonth: string;
    baseValue: number;
    reason: string;
    targetType?: "numeric" | "percentage" | "checklist";
  },
) {
  if (!can(user, "kpi:configure") && !can(user, "appraisal:approve")) throw forbidden();
  if (!input.reason.trim()) throw new AppError("REASON_REQUIRED", "Reason required", 400);
  const latest = await prisma.kPITarget.findFirst({
    where: {
      employeeId: input.employeeId,
      kpiDefinitionId: input.kpiDefinitionId,
      periodMonth: input.periodMonth,
    },
    orderBy: { revisionNo: "desc" },
  });
  const id = newId();
  await prisma.kPITarget.create({
    data: {
      id,
      employeeId: input.employeeId,
      kpiDefinitionId: input.kpiDefinitionId,
      periodMonth: input.periodMonth,
      targetType: input.targetType ?? latest?.targetType ?? "numeric",
      baseValue: input.baseValue,
      status: "approved",
      proposedById: user.employeeId,
      approvedById: user.employeeId,
      revisionNo: (latest?.revisionNo ?? 0) + 1,
      revisionReason: input.reason.trim(),
    },
  });
  return prisma.kPITarget.findUniqueOrThrow({ where: { id } });
}

export async function upsertManagerRating(
  user: AuthUser,
  input: { employeeId: string; periodMonth: string; rating: number; notes?: string },
) {
  if (!can(user, "appraisal:calculate") && !can(user, "kpi:configure")) throw forbidden();
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee required", 400);
  if (input.rating < 1 || input.rating > 5) {
    throw new AppError("INVALID_RATING", "Rating must be 1–5", 400);
  }
  return prisma.managerRating.upsert({
    where: {
      employeeId_periodMonth: {
        employeeId: input.employeeId,
        periodMonth: input.periodMonth,
      },
    },
    create: {
      id: newId(),
      employeeId: input.employeeId,
      periodMonth: input.periodMonth,
      rating: input.rating,
      notes: input.notes,
      ratedById: user.employeeId,
    },
    update: {
      rating: input.rating,
      notes: input.notes,
      ratedById: user.employeeId,
    },
  });
}

export async function createPip(
  user: AuthUser,
  input: {
    employeeId: string;
    startDate: Date;
    endDate?: Date;
    employeeVisibleSummary?: string;
  },
) {
  if (!can(user, "appraisal:approve") && !can(user, "kpi:configure")) throw forbidden();
  const id = newId();
  await prisma.performanceImprovementPlan.create({
    data: {
      id,
      employeeId: input.employeeId,
      status: "draft",
      startDate: input.startDate,
      endDate: input.endDate,
      employeeVisibleSummary: input.employeeVisibleSummary,
    },
  });
  return prisma.performanceImprovementPlan.findUniqueOrThrow({ where: { id } });
}

export async function monthCloseChecklist(user: AuthUser, periodMonth: string) {
  if (!can(user, "appraisal:calculate") && !can(user, "kpi:read_live")) throw forbidden();
  const employees = await prisma.employee.findMany({
    where: { status: "active", deletedAt: null },
    select: { id: true, fullName: true },
  });
  const targetDef = await prisma.kPIDefinition.findUnique({ where: { key: "task_target" } });
  const rows = [];
  for (const e of employees) {
    const target = targetDef
      ? await prisma.kPITarget.findFirst({
          where: {
            employeeId: e.id,
            kpiDefinitionId: targetDef.id,
            periodMonth,
            status: { in: ["approved", "locked"] },
          },
        })
      : null;
    const rating = await prisma.managerRating.findUnique({
      where: { employeeId_periodMonth: { employeeId: e.id, periodMonth } },
    });
    const appraisal = await prisma.monthlyAppraisal.findUnique({
      where: { employeeId_periodMonth: { employeeId: e.id, periodMonth } },
    });
    rows.push({
      employee: e,
      targetLocked: target?.status === "locked" || target?.status === "approved",
      ratingEntered: Boolean(rating),
      calculated: Boolean(appraisal?.evaluationId),
      needsManualReview: false as boolean,
      status: appraisal?.status ?? "collecting_data",
      published: appraisal?.status === "published" || appraisal?.status === "acknowledged",
    });
    if (appraisal?.evaluationId) {
      const ev = await prisma.kPIEvaluation.findUnique({
        where: { id: appraisal.evaluationId },
      });
      rows[rows.length - 1]!.needsManualReview = Boolean(ev?.needsManualReview);
    }
  }
  return rows;
}
