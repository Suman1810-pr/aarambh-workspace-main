"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import {
  confirmAutoStoppedEnd,
  grantTimerException,
  pauseTimer,
  resumeTimer,
  startTimer,
  stopTimer,
  switchTimer,
} from "@/services/timer/crud";
import { newId } from "@/lib/id";

function refreshTimerPaths() {
  revalidatePath("/my-day");
  revalidatePath("/tasks");
  revalidatePath("/timesheets");
  revalidatePath("/", "layout");
}

export async function startTimerAction(formData: FormData) {
  await runFormAction("/my-day", async () => {
    const user = await requireUser();
    const taskId = String(formData.get("taskId") ?? "");
    const description = String(formData.get("description") ?? "") || undefined;
    await startTimer(user, {
      taskId,
      description,
      idempotencyKey: `timer-start-${user.id}-${taskId}-${newId().slice(-8)}`,
    });
    refreshTimerPaths();
    redirect(`/tasks/${taskId}`);
  });
}

export async function pauseTimerAction(formData: FormData) {
  await runFormAction("/my-day", async () => {
    const user = await requireUser();
    const sessionId = String(formData.get("sessionId") ?? "") || undefined;
    await pauseTimer(user, sessionId);
    refreshTimerPaths();
  });
}

export async function resumeTimerAction(formData: FormData) {
  await runFormAction("/my-day", async () => {
    const user = await requireUser();
    const sessionId = String(formData.get("sessionId") ?? "") || undefined;
    await resumeTimer(user, sessionId);
    refreshTimerPaths();
  });
}

export async function stopTimerAction(formData: FormData) {
  await runFormAction("/my-day", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        sessionId: z.string().optional(),
        description: z.string().min(1),
        taskId: z.string().optional(),
      })
      .parse({
        sessionId: formData.get("sessionId") || undefined,
        description: formData.get("description"),
        taskId: formData.get("taskId") || undefined,
      });
    await stopTimer(user, {
      sessionId: parsed.sessionId,
      description: parsed.description,
      idempotencyKey: `timer-stop-${user.id}-${newId().slice(-8)}`,
    });
    refreshTimerPaths();
    if (parsed.taskId) redirect(`/tasks/${parsed.taskId}`);
    redirect("/timesheets");
  });
}

export async function switchTimerAction(formData: FormData) {
  await runFormAction("/my-day", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        toTaskId: z.string().min(1),
        description: z.string().min(1),
      })
      .parse({
        toTaskId: formData.get("toTaskId"),
        description: formData.get("description"),
      });
    await switchTimer(user, parsed);
    refreshTimerPaths();
    redirect(`/tasks/${parsed.toTaskId}`);
  });
}

export async function confirmAutoStopAction(formData: FormData) {
  await runFormAction("/my-day", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        sessionId: z.string().min(1),
        confirmedEndAt: z.string().min(1),
        description: z.string().min(1),
      })
      .parse({
        sessionId: formData.get("sessionId"),
        confirmedEndAt: formData.get("confirmedEndAt"),
        description: formData.get("description"),
      });
    await confirmAutoStoppedEnd(user, {
      sessionId: parsed.sessionId,
      confirmedEndAt: new Date(parsed.confirmedEndAt),
      description: parsed.description,
    });
    refreshTimerPaths();
    redirect("/timesheets");
  });
}

export async function grantTimerExceptionAction(formData: FormData) {
  await runFormAction("/my-day", async () => {
    const user = await requireUser();
    const employeeId = String(formData.get("employeeId") ?? "");
    await grantTimerException(user, employeeId);
    refreshTimerPaths();
  });
}

export async function startExceptionTimerAction(formData: FormData) {
  await runFormAction("/my-day", async () => {
    const user = await requireUser();
    const taskId = String(formData.get("taskId") ?? "");
    await startTimer(user, {
      taskId,
      useExceptionSlot: true,
      idempotencyKey: `timer-start-slot2-${user.id}-${taskId}-${newId().slice(-8)}`,
    });
    refreshTimerPaths();
    redirect(`/tasks/${taskId}`);
  });
}
