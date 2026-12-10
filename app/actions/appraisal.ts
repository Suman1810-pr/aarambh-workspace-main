"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { calculateEvaluation } from "@/services/performance/evaluate";
import {
  adjustAppraisal,
  approveAppraisal,
  publishAppraisal,
  acknowledgeAppraisal,
  openForReview,
  addFeedback,
  proposeTarget,
  approveTarget,
  upsertManagerRating,
  createPip,
} from "@/services/appraisal/workflow";

export async function calculateAppraisalAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    const employeeId = String(formData.get("employeeId") ?? "");
    const periodMonth = String(formData.get("periodMonth") ?? "");
    await calculateEvaluation(user, { employeeId, periodMonth });
    revalidatePath("/appraisals");
    redirect(`/appraisals?period=${periodMonth}`);
  });
}

export async function openReviewAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    const id = String(formData.get("id") ?? "");
    await openForReview(user, id);
    revalidatePath(`/appraisals/${id}`);
    revalidatePath("/appraisals");
  });
}

export async function adjustAppraisalAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        appraisalId: z.string().min(1),
        previousScore: z.coerce.number(),
        revisedScore: z.coerce.number(),
        reason: z.string().min(1),
      })
      .parse({
        appraisalId: formData.get("appraisalId"),
        previousScore: formData.get("previousScore"),
        revisedScore: formData.get("revisedScore"),
        reason: formData.get("reason"),
      });
    await adjustAppraisal(user, parsed);
    revalidatePath(`/appraisals/${parsed.appraisalId}`);
  });
}

export async function approveAppraisalAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    const appraisalId = String(formData.get("appraisalId") ?? "");
    const justification = String(formData.get("justification") ?? "") || undefined;
    await approveAppraisal(user, { appraisalId, justification });
    revalidatePath(`/appraisals/${appraisalId}`);
    revalidatePath("/appraisals");
  });
}

export async function publishAppraisalAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    const appraisalId = String(formData.get("appraisalId") ?? "");
    await publishAppraisal(user, appraisalId);
    revalidatePath(`/appraisals/${appraisalId}`);
    revalidatePath("/appraisals");
    revalidatePath("/my-appraisal");
  });
}

export async function acknowledgeAppraisalAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    const appraisalId = String(formData.get("appraisalId") ?? "");
    const comment = String(formData.get("comment") ?? "") || undefined;
    await acknowledgeAppraisal(user, { appraisalId, comment });
    revalidatePath("/my-appraisal");
  });
}

export async function addFeedbackAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    const appraisalId = String(formData.get("appraisalId") ?? "");
    const kind = String(formData.get("kind") ?? "comment") as
      | "strength"
      | "improvement"
      | "comment";
    const body = String(formData.get("body") ?? "");
    await addFeedback(user, { appraisalId, kind, body });
    revalidatePath(`/appraisals/${appraisalId}`);
  });
}

export async function proposeTargetAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    const baseValue = Number(formData.get("baseValue"));
    if (!Number.isFinite(baseValue) || baseValue < 0) {
      throw new AppError("INVALID_TARGET", "Target value must be a valid number", 400);
    }
    await proposeTarget(user, {
      employeeId: String(formData.get("employeeId") ?? ""),
      kpiDefinitionId: String(formData.get("kpiDefinitionId") ?? ""),
      periodMonth: String(formData.get("periodMonth") ?? ""),
      targetType: String(formData.get("targetType") ?? "numeric") as
        | "numeric"
        | "percentage"
        | "checklist",
      baseValue,
    });
    revalidatePath("/appraisals/targets");
  });
}

export async function approveTargetAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    await approveTarget(user, String(formData.get("id") ?? ""));
    revalidatePath("/appraisals/targets");
  });
}

export async function upsertRatingAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    const rating = Number(formData.get("rating"));
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      throw new AppError("INVALID_RATING", "Rating must be between 1 and 5", 400);
    }
    await upsertManagerRating(user, {
      employeeId: String(formData.get("employeeId") ?? ""),
      periodMonth: String(formData.get("periodMonth") ?? ""),
      rating,
      notes: String(formData.get("notes") ?? "") || undefined,
    });
    revalidatePath("/appraisals");
  });
}

export async function createPipAction(formData: FormData) {
  await runFormAction("/appraisals", async () => {
    const user = await requireUser();
    const startDate = new Date(String(formData.get("startDate") ?? ""));
    if (Number.isNaN(startDate.getTime())) {
      throw new AppError("INVALID_DATE", "Start date is invalid", 400);
    }
    const endRaw = String(formData.get("endDate") ?? "").trim();
    const endDate = endRaw ? new Date(endRaw) : undefined;
    if (endDate && Number.isNaN(endDate.getTime())) {
      throw new AppError("INVALID_DATE", "End date is invalid", 400);
    }
    await createPip(user, {
      employeeId: String(formData.get("employeeId") ?? ""),
      startDate,
      endDate,
      employeeVisibleSummary: String(formData.get("summary") ?? "") || undefined,
    });
    revalidatePath("/appraisals");
  });
}
