"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { runFormAction } from "@/lib/actions/run-form-action";
import {
  addProjectMember,
  createProject,
  removeProjectMember,
  transitionProject,
} from "@/services/project/crud";

export async function createProjectAction(formData: FormData) {
  await runFormAction("/projects", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        name: z.string().min(1).max(160),
        type: z.enum(["client", "internal"]),
        departmentId: z.string().min(1),
        ownerId: z.string().min(1),
        startDate: z.string().optional(),
        estimatedHours: z.string().optional(),
      })
      .parse({
        name: String(formData.get("name") ?? "").trim(),
        type: formData.get("type"),
        departmentId: formData.get("departmentId"),
        ownerId: formData.get("ownerId"),
        startDate: String(formData.get("startDate") ?? "").trim() || undefined,
        estimatedHours: String(formData.get("estimatedHours") ?? "").trim() || undefined,
      });
    const project = await createProject(user, parsed);
    redirect(`/projects/${project.id}`);
  });
}

export async function transitionProjectAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await runFormAction(`/projects/${id || ""}`, async () => {
    const user = await requireUser();
    const toStatus = String(formData.get("toStatus") ?? "");
    const version = Number(formData.get("version") ?? 0);
    await transitionProject(user, id, toStatus, version);
    redirect(`/projects/${id}`);
  });
}

export async function addProjectMemberAction(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  await runFormAction(`/projects/${projectId || ""}`, async () => {
    const user = await requireUser();
    const employeeId = String(formData.get("employeeId") ?? "");
    await addProjectMember(user, projectId, employeeId);
    redirect(`/projects/${projectId}`);
  });
}

export async function removeProjectMemberAction(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  await runFormAction(`/projects/${projectId || ""}`, async () => {
    const user = await requireUser();
    const employeeId = String(formData.get("employeeId") ?? "");
    await removeProjectMember(user, projectId, employeeId);
    redirect(`/projects/${projectId}`);
  });
}
