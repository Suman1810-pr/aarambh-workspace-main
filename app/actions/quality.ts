"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import {
  completeReview,
  upsertCriterion,
} from "@/services/quality/review";
import { prisma } from "@/lib/prisma";
import { isReworkReasonCode } from "@/lib/quality/rework-reasons";

export async function completeReviewAction(formData: FormData) {
  await runFormAction("/reviews", async () => {
    const user = await requireUser();
    const taskId = String(formData.get("taskId") ?? "");
    const version = Number(formData.get("version"));
    const decision = String(formData.get("decision") ?? "") as "approved" | "rework";
    const feedback = String(formData.get("feedback") ?? "") || undefined;
    const nextId = String(formData.get("nextTaskId") ?? "") || undefined;
    const reasonCodeRaw = String(formData.get("reasonCode") ?? "");
    const reasonCode = isReworkReasonCode(reasonCodeRaw) ? reasonCodeRaw : undefined;

    const criteria = await prisma.qualityCriterion.findMany({
      where: { isActive: true, deletedAt: null },
    });
    const scores = criteria
      .map((c) => ({
        criterionId: c.id,
        stars: Number(formData.get(`stars_${c.id}`) ?? 0),
      }))
      .filter((s) => s.stars >= 1);

    const attributionEmployeeIds = formData
      .getAll("attributionEmployeeId")
      .map(String)
      .filter(Boolean);

    const otherFlag = formData.get("otherEmployeeCaused");
    const overrideFlag = formData.get("overrideEmployeeCaused");
    const reworkHoursRaw = formData.get("reworkHours");

    await completeReview(user, {
      taskId,
      expectedVersion: version,
      decision,
      feedback,
      scores,
      reasonCode,
      otherEmployeeCaused:
        otherFlag === "true" ? true : otherFlag === "false" ? false : undefined,
      overrideEmployeeCaused:
        overrideFlag === "true" ? true : overrideFlag === "false" ? false : undefined,
      overrideJustification: String(formData.get("overrideJustification") ?? "") || undefined,
      reworkHours: reworkHoursRaw ? Number(reworkHoursRaw) : undefined,
      attributionEmployeeIds:
        attributionEmployeeIds.length > 0 ? attributionEmployeeIds : undefined,
    });
    revalidatePath("/reviews");
    revalidatePath(`/reviews/${taskId}`);
    revalidatePath(`/tasks/${taskId}`);
    revalidatePath("/reports/quality");
    if (nextId) redirect(`/reviews/${nextId}`);
    redirect("/reviews");
  });
}

export async function upsertCriterionAction(formData: FormData) {
  await runFormAction("/reviews", async () => {
    const user = await requireUser();
    const id = String(formData.get("id") ?? "") || undefined;
    const name = String(formData.get("name") ?? "");
    const departmentId = String(formData.get("departmentId") ?? "") || null;
    await upsertCriterion(user, {
      id,
      name,
      departmentId,
      isActive: formData.get("isActive") !== "false",
    });
    revalidatePath("/reviews");
    redirect("/reviews?tab=criteria");
  });
}
