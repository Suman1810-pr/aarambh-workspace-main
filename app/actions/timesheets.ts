"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import {
  addManualEntry,
  approveTimesheet,
  commentTimesheet,
  rejectTimesheet,
  requestTimesheetCorrection,
  submitTimesheet,
  updateDraftEntryRange,
} from "@/services/timesheet/workflow";

function refresh() {
  revalidatePath("/timesheets");
  revalidatePath("/reports/time");
  revalidatePath("/my-day");
}

function weekRedirect(week?: string) {
  return week ? `/timesheets?week=${encodeURIComponent(week)}` : "/timesheets";
}

export async function addManualEntryAction(formData: FormData) {
  await runFormAction("/timesheets", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        workDate: z.string().min(1),
        startAt: z.string().min(1),
        endAt: z.string().min(1),
        timeCategoryId: z.string().min(1),
        manualReason: z.string().min(1),
        description: z.string().optional(),
        taskId: z.string().optional(),
        expectedVersion: z.coerce.number(),
        week: z.string().optional(),
      })
      .parse({
        workDate: formData.get("workDate"),
        startAt: formData.get("startAt"),
        endAt: formData.get("endAt"),
        timeCategoryId: formData.get("timeCategoryId"),
        manualReason: formData.get("manualReason"),
        description: formData.get("description") || undefined,
        taskId: formData.get("taskId") || undefined,
        expectedVersion: formData.get("expectedVersion"),
        week: formData.get("week") || undefined,
      });
    await addManualEntry(user, {
      workDate: new Date(parsed.workDate),
      startAt: new Date(parsed.startAt),
      endAt: new Date(parsed.endAt),
      timeCategoryId: parsed.timeCategoryId,
      manualReason: parsed.manualReason,
      description: parsed.description,
      taskId: parsed.taskId || undefined,
      expectedVersion: parsed.expectedVersion,
    });
    refresh();
    redirect(weekRedirect(parsed.week));
  });
}

export async function updateDraftEntryAction(formData: FormData) {
  await runFormAction("/timesheets", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        entryId: z.string().min(1),
        startAt: z.string().min(1),
        endAt: z.string().min(1),
        expectedVersion: z.coerce.number(),
        week: z.string().optional(),
        reason: z.string().optional(),
      })
      .parse({
        entryId: formData.get("entryId"),
        startAt: formData.get("startAt"),
        endAt: formData.get("endAt"),
        expectedVersion: formData.get("expectedVersion"),
        week: formData.get("week") || undefined,
        reason: formData.get("reason") || undefined,
      });
    await updateDraftEntryRange(user, {
      entryId: parsed.entryId,
      startAt: new Date(parsed.startAt),
      endAt: new Date(parsed.endAt),
      expectedVersion: parsed.expectedVersion,
      reason: parsed.reason,
    });
    refresh();
    redirect(weekRedirect(parsed.week));
  });
}

export async function submitTimesheetAction(formData: FormData) {
  await runFormAction("/timesheets", async () => {
    const user = await requireUser();
    const id = String(formData.get("timesheetId") ?? "");
    const version = Number(formData.get("version"));
    await submitTimesheet(user, id, version);
    refresh();
    redirect("/timesheets");
  });
}

export async function approveTimesheetAction(formData: FormData) {
  await runFormAction("/timesheets", async () => {
    const user = await requireUser();
    await approveTimesheet(
      user,
      String(formData.get("timesheetId") ?? ""),
      Number(formData.get("version")),
      String(formData.get("comment") ?? "") || undefined,
    );
    refresh();
  });
}

export async function rejectTimesheetAction(formData: FormData) {
  await runFormAction("/timesheets", async () => {
    const user = await requireUser();
    await rejectTimesheet(
      user,
      String(formData.get("timesheetId") ?? ""),
      Number(formData.get("version")),
      String(formData.get("comment") ?? ""),
    );
    refresh();
  });
}

export async function requestCorrectionAction(formData: FormData) {
  await runFormAction("/timesheets", async () => {
    const user = await requireUser();
    await requestTimesheetCorrection(
      user,
      String(formData.get("timesheetId") ?? ""),
      Number(formData.get("version")),
      String(formData.get("comment") ?? ""),
    );
    refresh();
  });
}

export async function commentTimesheetAction(formData: FormData) {
  await runFormAction("/timesheets", async () => {
    const user = await requireUser();
    await commentTimesheet(
      user,
      String(formData.get("timesheetId") ?? ""),
      String(formData.get("comment") ?? ""),
    );
    refresh();
  });
}
