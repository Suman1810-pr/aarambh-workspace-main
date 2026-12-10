"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import {
  applyLeave,
  decideLeave,
  cancelLeave,
} from "@/services/leave/crud";
import { parseWorkDate } from "@/lib/attendance/status";
import { AppError } from "@/lib/errors";
import { ZodError } from "zod";

export type ApplyLeaveState = {
  error?: string;
  ok?: boolean;
  warnName?: string;
} | null;

async function submitLeaveForm(formData: FormData) {
  const user = await requireUser();
  const file = formData.get("document");
  let documentBytes: Buffer | undefined;
  let documentName: string | undefined;
  if (file && typeof file !== "string" && file.size > 0) {
    documentBytes = Buffer.from(await file.arrayBuffer());
    documentName = file.name;
  }

  const parsed = z
    .object({
      leaveTypeId: z.string().min(1),
      startDate: z.string().min(1),
      endDate: z.string().min(1),
      startHalfDay: z.boolean().optional(),
      endHalfDay: z.boolean().optional(),
      reason: z.string().optional(),
      resubmitOfId: z.string().optional(),
    })
    .parse({
      leaveTypeId: formData.get("leaveTypeId"),
      startDate: formData.get("startDate"),
      endDate: formData.get("endDate"),
      startHalfDay: formData.get("startHalfDay") === "on",
      endHalfDay: formData.get("endHalfDay") === "on",
      reason: String(formData.get("reason") ?? "") || undefined,
      resubmitOfId: String(formData.get("resubmitOfId") ?? "") || undefined,
    });

  const result = await applyLeave(user, {
    leaveTypeId: parsed.leaveTypeId,
    startDate: parseWorkDate(parsed.startDate),
    endDate: parseWorkDate(parsed.endDate),
    startHalfDay: parsed.startHalfDay,
    endHalfDay: parsed.endHalfDay,
    reason: parsed.reason,
    documentBytes,
    documentName,
    resubmitOfId: parsed.resubmitOfId,
  });

  revalidatePath("/leave");
  revalidatePath("/attendance");
  return result;
}

export async function applyLeaveSheetAction(
  _prev: ApplyLeaveState,
  formData: FormData,
): Promise<ApplyLeaveState> {
  try {
    const result = await submitLeaveForm(formData);
    const warnName =
      result.teamConflicts.length > 0
        ? result.teamConflicts.map((c) => c.fullName).join(", ")
        : undefined;
    return { ok: true, warnName };
  } catch (err) {
    if (err instanceof AppError) return { error: err.message };
    if (err instanceof ZodError) return { error: "Check the form and try again." };
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sign in required." };
    }
    return { error: "Could not submit leave application." };
  }
}

export async function applyLeaveAction(formData: FormData) {
  await runFormAction("/leave", async () => {
    const result = await submitLeaveForm(formData);
    const warn =
      result.teamConflicts.length > 0
        ? `?warn=${encodeURIComponent(
            result.teamConflicts.map((c) => c.fullName).join(", "),
          )}`
        : "";
    redirect(`/leave${warn}`);
  });
}

export async function decideLeaveAction(formData: FormData) {
  await runFormAction("/leave", async () => {
    const user = await requireUser();
    const id = String(formData.get("id") ?? "");
    const decision = String(formData.get("decision") ?? "") as
      | "approved"
      | "rejected"
      | "clarification_requested";
    const note = String(formData.get("note") ?? "") || undefined;
    await decideLeave(user, { id, decision, note });
    revalidatePath("/leave");
    revalidatePath("/attendance");
  });
}

export async function cancelLeaveAction(formData: FormData) {
  await runFormAction("/leave", async () => {
    const user = await requireUser();
    await cancelLeave(user, String(formData.get("id") ?? ""));
    revalidatePath("/leave");
    revalidatePath("/attendance");
  });
}
