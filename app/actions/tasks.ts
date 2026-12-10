"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { runFormAction } from "@/lib/actions/run-form-action";
import {
  addChecklistItem,
  addComment,
  addDependency,
  addSubtask,
  approveDeadlineRevision,
  approveEstimateRevision,
  approveProposal,
  assignTask,
  cancelTask,
  createTask,
  holdTask,
  proposeTask,
  rejectProposal,
  requestDeadlineRevision,
  requestEstimateRevision,
  resumeTask,
  setTaskRecurrence,
  startWork,
  toggleChecklistItem,
  toggleSubtask,
} from "@/services/task/crud";

export async function createTaskAction(formData: FormData) {
  await runFormAction("/tasks/new", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        title: z.string().min(1).max(255),
        description: z.string().optional(),
        departmentId: z.string().min(1),
        projectId: z.string().optional(),
        categoryId: z.string().min(1),
        priority: z.string().optional(),
      })
      .parse({
        title: formData.get("title"),
        description: formData.get("description") || undefined,
        departmentId: formData.get("departmentId"),
        projectId: formData.get("projectId") || undefined,
        categoryId: formData.get("categoryId"),
        priority: formData.get("priority") || undefined,
      });
    const task = await createTask(user, parsed);
    redirect(`/tasks/${task.id}`);
  });
}

export async function proposeTaskAction(formData: FormData) {
  await runFormAction("/tasks/propose", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        title: z.string().min(1).max(255),
        description: z.string().optional(),
        departmentId: z.string().min(1),
        projectId: z.string().optional(),
        categoryId: z.string().min(1),
        proposedEstimateHours: z.string().min(1),
        proposedDeadline: z.string().min(1),
        priority: z.string().optional(),
      })
      .parse({
        title: formData.get("title"),
        description: formData.get("description") || undefined,
        departmentId: formData.get("departmentId"),
        projectId: formData.get("projectId") || undefined,
        categoryId: formData.get("categoryId"),
        proposedEstimateHours: formData.get("proposedEstimateHours"),
        proposedDeadline: formData.get("proposedDeadline"),
        priority: formData.get("priority") || undefined,
      });
    const task = await proposeTask(user, parsed);
    redirect(`/tasks/${task.id}`);
  });
}

export async function assignTaskAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const employeeId = String(formData.get("employeeId") ?? "");
    const parsed = z
      .object({
        complexityLevelId: z.string().min(1),
        estimateHours: z.string().min(1),
        deadline: z.string().min(1),
        version: z.coerce.number().int(),
      })
      .parse({
        complexityLevelId: formData.get("complexityLevelId"),
        estimateHours: formData.get("estimateHours"),
        deadline: formData.get("deadline"),
        version: formData.get("version"),
      });
    await assignTask(user, taskId, {
      ...parsed,
      expectedVersion: parsed.version,
      assignees: [{ employeeId, share: 1 }],
    });
    redirect(`/tasks/${taskId}`);
  });
}

export async function approveProposalAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const employeeId = String(formData.get("employeeId") ?? "");
    const parsed = z
      .object({
        complexityLevelId: z.string().min(1),
        estimateHours: z.string().min(1),
        deadline: z.string().min(1),
        version: z.coerce.number().int(),
      })
      .parse({
        complexityLevelId: formData.get("complexityLevelId"),
        estimateHours: formData.get("estimateHours"),
        deadline: formData.get("deadline"),
        version: formData.get("version"),
      });
    await approveProposal(user, taskId, {
      ...parsed,
      expectedVersion: parsed.version,
      assignees: [{ employeeId, share: 1 }],
    });
    redirect(`/tasks/${taskId}`);
  });
}

export async function startWorkAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const version = Number(formData.get("version") ?? 0);
    await startWork(user, taskId, version);
    redirect(`/tasks/${taskId}`);
  });
}

export async function holdTaskAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const reason = String(formData.get("reason") ?? "");
    const version = Number(formData.get("version") ?? 0);
    await holdTask(user, taskId, reason, version);
    redirect(`/tasks/${taskId}`);
  });
}

export async function resumeTaskAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const version = Number(formData.get("version") ?? 0);
    await resumeTask(user, taskId, version);
    redirect(`/tasks/${taskId}`);
  });
}

export async function cancelTaskAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const reason = String(formData.get("reason") ?? "");
    const version = Number(formData.get("version") ?? 0);
    await cancelTask(user, taskId, reason, version);
    redirect(`/tasks/${taskId}`);
  });
}

export async function addChecklistAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const label = String(formData.get("label") ?? "");
    await addChecklistItem(user, taskId, label, formData.get("mandatory") === "on");
    redirect(`/tasks/${taskId}`);
  });
}

export async function toggleChecklistAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const itemId = String(formData.get("itemId") ?? "");
    await toggleChecklistItem(user, taskId, itemId);
    redirect(`/tasks/${taskId}`);
  });
}

export async function addSubtaskAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const title = String(formData.get("title") ?? "");
    await addSubtask(user, taskId, title);
    redirect(`/tasks/${taskId}`);
  });
}

export async function toggleSubtaskAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const subtaskId = String(formData.get("subtaskId") ?? "");
    await toggleSubtask(user, taskId, subtaskId);
    redirect(`/tasks/${taskId}`);
  });
}

export async function addCommentAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const body = String(formData.get("body") ?? "");
    await addComment(user, taskId, body);
    redirect(`/tasks/${taskId}`);
  });
}

export async function addDependencyAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const dependsOnTaskId = String(formData.get("dependsOnTaskId") ?? "");
    await addDependency(user, taskId, dependsOnTaskId);
    redirect(`/tasks/${taskId}`);
  });
}

export async function requestDeadlineRevisionAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    await requestDeadlineRevision(user, taskId, {
      newDeadline: String(formData.get("newDeadline") ?? ""),
      reasonCategory: String(formData.get("reasonCategory") ?? "other"),
      reason: String(formData.get("reason") ?? ""),
      autoApprove: formData.get("autoApprove") === "on",
    });
    redirect(`/tasks/${taskId}`);
  });
}

export async function approveDeadlineRevisionAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const revisionId = String(formData.get("revisionId") ?? "");
    await approveDeadlineRevision(user, taskId, revisionId);
    redirect(`/tasks/${taskId}`);
  });
}

export async function rejectProposalAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const reason = String(formData.get("reason") ?? "");
    const version = Number(formData.get("version") ?? 0);
    await rejectProposal(user, taskId, reason, version);
    redirect(`/tasks/${taskId}`);
  });
}

export async function requestEstimateRevisionAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    await requestEstimateRevision(user, taskId, {
      newEstimateHours: String(formData.get("newEstimateHours") ?? ""),
      reasonCategory: String(formData.get("reasonCategory") ?? "other"),
      reason: String(formData.get("reason") ?? ""),
      autoApprove: formData.get("autoApprove") === "on",
    });
    redirect(`/tasks/${taskId}`);
  });
}

export async function approveEstimateRevisionAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const revisionId = String(formData.get("revisionId") ?? "");
    await approveEstimateRevision(user, taskId, revisionId);
    redirect(`/tasks/${taskId}`);
  });
}

export async function setTaskRecurrenceAction(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  await runFormAction(`/tasks/${taskId || ""}`, async () => {
    const user = await requireUser();
    const frequency = String(formData.get("frequency") ?? "weekly") as "weekly" | "monthly";
    const nextRunAt = String(formData.get("nextRunAt") ?? "");
    await setTaskRecurrence(user, taskId, { frequency, nextRunAt });
    redirect(`/tasks/${taskId}`);
  });
}

export async function quickCreateTaskAction(formData: FormData) {
  const view = String(formData.get("view") ?? "table");
  await runFormAction(`/tasks?view=${view}`, async () => {
    const user = await requireUser();
    const title = String(formData.get("title") ?? "").trim();
    const departmentId = String(formData.get("departmentId") ?? "");
    const categoryId = String(formData.get("categoryId") ?? "");
    const projectId = String(formData.get("projectId") ?? "") || undefined;
    if (!title || !departmentId || !categoryId) {
      redirect(`/tasks?view=${view}`);
    }
    const task = await createTask(user, { title, departmentId, categoryId, projectId });
    redirect(`/tasks?view=${view}&drawer=${task.id}`);
  });
}
