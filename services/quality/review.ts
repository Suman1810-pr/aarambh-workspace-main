import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { canTransitionTask } from "@/lib/work/transitions";
import { reviewOverallFromStars } from "@/lib/quality/score";
import {
  classifyEmployeeCaused,
  isReworkReasonCode,
  REWORK_REASON_LABELS,
  type ReworkReasonCode,
} from "@/lib/quality/rework-reasons";

export async function listCriteriaForTask(departmentId: string, designationId?: string | null) {
  return prisma.qualityCriterion.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      OR: [
        { departmentId: null, designationId: null },
        { departmentId },
        ...(designationId ? [{ designationId }] : []),
      ],
    },
    orderBy: { name: "asc" },
  });
}

export async function listReviewQueue(
  user: AuthUser,
  filters?: {
    departmentId?: string;
    assigneeId?: string;
    sort?: "oldest" | "newest";
  },
) {
  if (!can(user, "quality:review")) throw forbidden();
  const baseWhere =
    user.roleKey === "team_leader"
      ? {
          status: "submitted_for_review" as const,
          deletedAt: null,
          departmentId: { in: user.ledDepartmentIds },
        }
      : { status: "submitted_for_review" as const, deletedAt: null };

  const where = {
    ...baseWhere,
    ...(filters?.departmentId ? { departmentId: filters.departmentId } : {}),
    ...(filters?.assigneeId
      ? {
          assignments: {
            some: { employeeId: filters.assigneeId, unassignedAt: null },
          },
        }
      : {}),
  };

  return prisma.task.findMany({
    where,
    include: {
      assignments: { where: { unassignedAt: null }, include: { employee: true } },
      evidenceItems: { include: { fileAsset: true }, orderBy: { createdAt: "asc" } },
      creator: true,
      department: true,
      qualityReviews: { orderBy: { cycleNo: "asc" } },
    },
    orderBy: { updatedAt: filters?.sort === "newest" ? "desc" : "asc" },
  });
}

export async function getReviewWorkspaceTask(user: AuthUser, taskId: string) {
  if (!can(user, "quality:review")) throw forbidden();
  const task = await prisma.task.findFirst({
    where: { id: taskId, deletedAt: null },
    include: {
      assignments: { where: { unassignedAt: null }, include: { employee: true } },
      evidenceItems: { include: { fileAsset: true }, orderBy: { createdAt: "asc" } },
      checklistItems: { orderBy: { sortOrder: "asc" } },
      creator: true,
      department: true,
      qualityReviews: {
        orderBy: { cycleNo: "asc" },
        include: { scores: true, rework: true },
      },
    },
  });
  if (!task) throw notFound();
  if (
    !can(user, "quality:review", { departmentId: task.departmentId })
  ) {
    throw notFound();
  }
  return task;
}

export async function completeReview(
  user: AuthUser,
  input: {
    taskId: string;
    expectedVersion: number;
    decision: "approved" | "rework";
    feedback?: string;
    scores: { criterionId: string; stars: number }[];
    reasonCode?: ReworkReasonCode;
    otherEmployeeCaused?: boolean;
    overrideEmployeeCaused?: boolean;
    overrideJustification?: string;
    reworkHours?: number;
    attributionEmployeeIds?: string[];
  },
) {
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Reviewer needs employee profile", 400);
  const task = await prisma.task.findFirst({
    where: { id: input.taskId, deletedAt: null },
    include: {
      assignments: { where: { unassignedAt: null } },
      qualityReviews: true,
    },
  });
  if (!task) throw notFound();
  if (
    !can(user, "quality:review", {
      departmentId: task.departmentId,
    })
  ) {
    throw forbidden();
  }

  // G2: reviewer can never be an assignee
  if (task.assignments.some((a) => a.employeeId === user.employeeId)) {
    throw new AppError("SELF_REVIEW", "You cannot review a task assigned to you", 403);
  }

  if (task.status !== "submitted_for_review") {
    throw new AppError("INVALID_STATUS", "Task is not awaiting review", 400);
  }
  if (task.version !== input.expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Task was updated elsewhere", 409);
  }
  if (input.scores.length < 1) {
    throw new AppError("SCORES_REQUIRED", "Score at least one criterion", 400);
  }
  for (const s of input.scores) {
    if (s.stars < 1 || s.stars > 5) {
      throw new AppError("INVALID_STARS", "Stars must be 1–5", 400);
    }
  }

  const targetStatus = input.decision === "approved" ? "approved" : "rework_required";
  if (!canTransitionTask(task.status, targetStatus)) {
    throw new AppError("INVALID_TRANSITION", `Cannot move to ${targetStatus}`, 400);
  }

  let employeeCaused = true;
  let reasonCode: ReworkReasonCode = "other";
  let reasonText = input.feedback?.trim() || "Rework required";
  let causeOverriddenById: string | null = null;
  let overrideJustification: string | null = null;

  if (input.decision === "rework") {
    if (!input.reasonCode || !isReworkReasonCode(input.reasonCode)) {
      throw new AppError("REASON_REQUIRED", "Rework reason code is required", 400);
    }
    reasonCode = input.reasonCode;
    try {
      employeeCaused = classifyEmployeeCaused(reasonCode, input.otherEmployeeCaused);
    } catch {
      throw new AppError(
        "OTHER_FLAG_REQUIRED",
        "For reason Other, mark whether it is employee-caused",
        400,
      );
    }
    reasonText = `${REWORK_REASON_LABELS[reasonCode]}${
      input.feedback?.trim() ? `: ${input.feedback.trim()}` : ""
    }`;

    if (typeof input.overrideEmployeeCaused === "boolean") {
      if (!can(user, "rework_cause:override", { departmentId: task.departmentId })) {
        throw forbidden();
      }
      if (!input.overrideJustification?.trim()) {
        throw new AppError(
          "OVERRIDE_JUSTIFICATION",
          "Override requires a justification",
          400,
        );
      }
      employeeCaused = input.overrideEmployeeCaused;
      causeOverriddenById = user.employeeId;
      overrideJustification = input.overrideJustification.trim();
    }

    // Client/management change must never end up employee-caused unless overridden with justification
    if (
      (reasonCode === "client_change" || reasonCode === "management_change") &&
      employeeCaused &&
      !causeOverriddenById
    ) {
      throw new AppError(
        "INVALID_CAUSE",
        "Client or management change cannot be marked employee-caused without an override",
        400,
      );
    }
  }

  const { overallStars, overallScore } = reviewOverallFromStars(
    input.scores.map((s) => s.stars),
  );
  const cycleNo = task.qualityReviews.length + 1;
  const reviewId = newId();
  const now = new Date();

  await withAudit(
    {
      actorUserId: user.id,
      action: `quality.${input.decision}`,
      entityType: "QualityReview",
      entityId: reviewId,
      before: { status: task.status },
      after: { status: targetStatus, overallScore, cycleNo },
    },
    async (tx) => {
      await tx.qualityReview.create({
        data: {
          id: reviewId,
          taskId: task.id,
          cycleNo,
          reviewerId: user.employeeId!,
          decision: input.decision === "approved" ? "approved" : "rework",
          overallStars,
          overallScore,
          isFirstPass: cycleNo === 1,
          feedback: input.feedback?.trim() || null,
          submittedAt: task.firstSubmittedAt ?? now,
          reviewedAt: now,
          scores: {
            create: input.scores.map((s) => ({
              criterionId: s.criterionId,
              stars: s.stars,
            })),
          },
        },
      });

      if (input.decision === "approved") {
        await tx.task.update({
          where: { id: task.id },
          data: {
            status: "approved",
            finalApprovedAt: now,
            version: { increment: 1 },
          },
        });
      } else {
        const reworkId = newId();
        const attrs =
          input.attributionEmployeeIds?.length
            ? input.attributionEmployeeIds
            : task.assignments.map((a) => a.employeeId);
        await tx.reworkRecord.create({
          data: {
            id: reworkId,
            reviewId,
            taskId: task.id,
            reasonCode,
            reason: reasonText,
            employeeCaused,
            causeOverriddenById,
            overrideJustification,
            reworkHours:
              typeof input.reworkHours === "number" && Number.isFinite(input.reworkHours)
                ? input.reworkHours
                : null,
            attributions: {
              create: attrs.map((employeeId) => ({ employeeId })),
            },
          },
        });
        await tx.task.update({
          where: { id: task.id },
          data: { status: "rework_required", version: { increment: 1 } },
        });
      }

      await tx.taskActivity.create({
        data: {
          id: newId(),
          taskId: task.id,
          actorId: user.employeeId!,
          type: input.decision === "approved" ? "quality_approved" : "rework_required",
          data: { reviewId, overallScore, cycleNo, reasonCode },
        },
      });
    },
  );

  try {
    const { emitToEmployeeUser } = await import("@/services/notification/emit");
    const type =
      input.decision === "approved" ? "review.completed" : "rework.requested";
    const title =
      input.decision === "approved"
        ? `Review approved: ${task.title}`
        : `Rework requested: ${task.title}`;
    for (const a of task.assignments) {
      await emitToEmployeeUser(a.employeeId, {
        type,
        title,
        link: `/tasks/${task.id}`,
        dedupeKey: `${type}:${task.id}:${reviewId}:${a.employeeId}`,
      });
    }
  } catch {
    /* non-fatal */
  }

  return prisma.qualityReview.findUniqueOrThrow({
    where: { id: reviewId },
    include: { scores: true, rework: true },
  });
}

export async function listCriteriaManage(user: AuthUser) {
  if (!can(user, "quality_criteria:manage")) throw forbidden();
  return prisma.qualityCriterion.findMany({
    where: { deletedAt: null },
    orderBy: [{ departmentId: "asc" }, { name: "asc" }],
  });
}

export async function upsertCriterion(
  user: AuthUser,
  input: {
    id?: string;
    name: string;
    departmentId?: string | null;
    designationId?: string | null;
    isActive?: boolean;
  },
) {
  if (!can(user, "quality_criteria:manage")) throw forbidden();
  const name = input.name.trim();
  if (!name) throw new AppError("NAME_REQUIRED", "Criterion name required", 400);

  if (input.id) {
    return prisma.qualityCriterion.update({
      where: { id: input.id },
      data: {
        name,
        departmentId: input.departmentId ?? null,
        designationId: input.designationId ?? null,
        isActive: input.isActive ?? true,
      },
    });
  }
  return prisma.qualityCriterion.create({
    data: {
      id: newId(),
      name,
      departmentId: input.departmentId ?? null,
      designationId: input.designationId ?? null,
      isActive: input.isActive ?? true,
    },
  });
}
