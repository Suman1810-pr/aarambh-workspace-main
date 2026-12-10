"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { saveTaskView, type TasksViewConfig } from "@/services/saved-view/crud";

export async function saveTasksViewAction(formData: FormData) {
  await runFormAction("/tasks", async () => {
    const user = await requireUser();
    const name = String(formData.get("name") ?? "").trim();
    const view = (String(formData.get("view") ?? "table") as "table" | "board") || "table";
    const mine = formData.get("mine") === "1";
    const projectId = String(formData.get("projectId") ?? "") || undefined;
    const status = String(formData.get("status") ?? "") || undefined;
    if (!name) redirect(`/tasks?view=${view}`);
    const config: TasksViewConfig = { view, mine: mine || undefined, projectId, status };
    await saveTaskView(user, name, config);
    const q = new URLSearchParams({ view });
    if (mine) q.set("mine", "1");
    if (projectId) q.set("projectId", projectId);
    if (status) q.set("status", status);
    redirect(`/tasks?${q.toString()}`);
  });
}
