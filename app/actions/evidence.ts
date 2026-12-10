"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { addEvidenceFile, addEvidenceUrl, submitForReview } from "@/services/task/evidence";
import { EVIDENCE_TYPES } from "@/lib/quality/evidence-types";

export async function addEvidenceUrlAction(formData: FormData) {
  await runFormAction("/tasks", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        taskId: z.string().min(1),
        url: z.string().url(),
        type: z.enum(EVIDENCE_TYPES),
      })
      .parse({
        taskId: formData.get("taskId"),
        url: formData.get("url"),
        type: formData.get("type"),
      });
    await addEvidenceUrl(user, parsed);
    revalidatePath(`/tasks/${parsed.taskId}`);
    redirect(`/tasks/${parsed.taskId}`);
  });
}

export async function addEvidenceFileAction(formData: FormData) {
  await runFormAction("/tasks", async () => {
    const user = await requireUser();
    const taskId = String(formData.get("taskId") ?? "");
    const type = String(formData.get("type") ?? "");
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new Error("File required");
    }
    const parsedType = z.enum(EVIDENCE_TYPES).parse(type);
    const bytes = Buffer.from(await file.arrayBuffer());
    await addEvidenceFile(user, {
      taskId,
      type: parsedType,
      originalName: file.name,
      bytes,
    });
    revalidatePath(`/tasks/${taskId}`);
    redirect(`/tasks/${taskId}`);
  });
}

export async function submitForReviewAction(formData: FormData) {
  await runFormAction("/tasks", async () => {
    const user = await requireUser();
    const taskId = String(formData.get("taskId") ?? "");
    const version = Number(formData.get("version"));
    await submitForReview(user, taskId, version);
    revalidatePath(`/tasks/${taskId}`);
    revalidatePath("/reviews");
    redirect(`/tasks/${taskId}`);
  });
}
