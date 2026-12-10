"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import {
  assignDepartmentLead,
  createDepartment,
  createDesignation,
  endDepartmentLead,
  softDeleteDepartment,
  softDeleteDesignation,
} from "@/services/org/department";

export async function createDepartmentAction(formData: FormData) {
  await runFormAction("/departments", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        code: z.string().min(1).max(32),
        name: z.string().min(1).max(128),
      })
      .parse({
        code: formData.get("code"),
        name: formData.get("name"),
      });
    await createDepartment(user, parsed);
    redirect("/departments");
  });
}

export async function createDesignationAction(formData: FormData) {
  await runFormAction("/departments", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        departmentId: z.string().min(1),
        name: z.string().min(1).max(128),
      })
      .parse({
        departmentId: formData.get("departmentId"),
        name: formData.get("name"),
      });
    await createDesignation(user, parsed);
    redirect("/departments");
  });
}

export async function softDeleteDepartmentAction(formData: FormData) {
  await runFormAction("/departments", async () => {
    const user = await requireUser();
    const id = String(formData.get("id") ?? "");
    await softDeleteDepartment(user, id);
    redirect("/departments");
  });
}

export async function softDeleteDesignationAction(formData: FormData) {
  await runFormAction("/departments", async () => {
    const user = await requireUser();
    const id = String(formData.get("id") ?? "");
    await softDeleteDesignation(user, id);
    redirect("/departments");
  });
}

export async function assignDepartmentLeadAction(formData: FormData) {
  await runFormAction("/departments", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        departmentId: z.string().min(1),
        employeeId: z.string().min(1),
        effectiveFrom: z.string().min(1),
      })
      .parse({
        departmentId: formData.get("departmentId"),
        employeeId: formData.get("employeeId"),
        effectiveFrom: formData.get("effectiveFrom"),
      });
    await assignDepartmentLead(user, parsed);
    redirect("/departments");
  });
}

export async function endDepartmentLeadAction(formData: FormData) {
  await runFormAction("/departments", async () => {
    const user = await requireUser();
    const id = String(formData.get("id") ?? "");
    await endDepartmentLead(user, id);
    redirect("/departments");
  });
}
