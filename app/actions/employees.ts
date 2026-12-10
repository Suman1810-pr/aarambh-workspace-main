"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import {
  createEmployee,
  deactivateEmployee,
  updateEmployee,
} from "@/services/employee/crud";
import type { RoleKey } from "@/lib/permissions/keys";

const createSchema = z.object({
  fullName: z.string().min(1).max(160),
  email: z.string().email().max(255),
  mobile: z.string().max(32).optional(),
  departmentId: z.string().min(1),
  designationId: z.string().min(1),
  joiningDate: z.string().min(1),
  roleKey: z.enum(["employee", "team_leader", "management", "super_admin"]),
  temporaryPassword: z.string().min(8).max(128),
});

export async function createEmployeeAction(formData: FormData) {
  await runFormAction("/employees", async () => {
    const user = await requireUser();
    const parsed = createSchema.parse({
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      mobile: formData.get("mobile") || undefined,
      departmentId: formData.get("departmentId"),
      designationId: formData.get("designationId"),
      joiningDate: formData.get("joiningDate"),
      roleKey: formData.get("roleKey"),
      temporaryPassword: formData.get("temporaryPassword"),
    });
    const employee = await createEmployee(user, {
      ...parsed,
      roleKey: parsed.roleKey as RoleKey,
    });
    redirect(`/employees/${employee.id}`);
  });
}

export async function updateEmployeeAction(formData: FormData) {
  await runFormAction("/employees", async () => {
    const user = await requireUser();
    const id = String(formData.get("id") ?? "");
    const parsed = z
      .object({
        fullName: z.string().min(1).max(160),
        mobile: z.string().max(32).optional(),
        departmentId: z.string().min(1),
        designationId: z.string().min(1),
      })
      .parse({
        fullName: formData.get("fullName"),
        mobile: formData.get("mobile") || undefined,
        departmentId: formData.get("departmentId"),
        designationId: formData.get("designationId"),
      });
    await updateEmployee(user, id, parsed);
    redirect(`/employees/${id}`);
  });
}

export async function deactivateEmployeeAction(formData: FormData) {
  await runFormAction("/employees", async () => {
    const user = await requireUser();
    const id = String(formData.get("id") ?? "");
    await deactivateEmployee(user, id);
    redirect(`/employees/${id}`);
  });
}
