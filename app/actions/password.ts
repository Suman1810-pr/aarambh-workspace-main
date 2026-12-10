"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { changePassword } from "@/services/auth/password-change";
import {
  adminCreateEmployeeUser,
  adminUpdateUserPassword,
} from "@/services/auth/password-admin";
import { can } from "@/lib/permissions/can";
import type { RoleKey } from "@/lib/permissions/keys";
import { AppError } from "@/lib/errors";

export type ChangePasswordState = { error?: string; success?: string } | null;
export type AdminPasswordState = { error?: string; success?: string } | null;

export async function changePasswordAction(
  _prev: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const user = await requireUser();
  const parsed = z
    .object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8).max(128),
      confirmPassword: z.string().min(8).max(128),
    })
    .safeParse({
      currentPassword: formData.get("currentPassword"),
      newPassword: formData.get("newPassword"),
      confirmPassword: formData.get("confirmPassword"),
    });

  if (!parsed.success) {
    return { error: "Password must be between 8 and 128 characters." };
  }
  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    return { error: "New passwords do not match." };
  }

  try {
    await changePassword(user, {
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.newPassword,
    });
  } catch (err) {
    if (err instanceof AppError) return { error: err.message };
    return { error: "Could not change password." };
  }

  if (user.mustChangePassword) {
    redirect("/dashboard");
  }
  revalidatePath("/settings/password");
  return { success: "Password updated." };
}

export async function adminResetUserPasswordAction(
  _prev: AdminPasswordState,
  formData: FormData,
): Promise<AdminPasswordState> {
  const user = await requireUser();
  if (!can(user, "user:password_reset")) {
    return { error: "You do not have permission to update user passwords." };
  }

  const parsed = z
    .object({
      targetUserId: z.string().min(1),
      employeeId: z.string().optional(),
      newPassword: z.string().min(8).max(128),
      confirmPassword: z.string().min(8).max(128),
    })
    .safeParse({
      targetUserId: formData.get("targetUserId"),
      employeeId: formData.get("employeeId") || undefined,
      newPassword: formData.get("newPassword"),
      confirmPassword: formData.get("confirmPassword"),
    });

  if (!parsed.success) {
    return { error: "Password must be between 8 and 128 characters." };
  }
  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    return { error: "New passwords do not match." };
  }

  const requirePasswordChange = formData.get("requirePasswordChange") === "on";

  try {
    const res = await adminUpdateUserPassword(user, {
      targetUserId: parsed.data.targetUserId,
      newPassword: parsed.data.newPassword,
      requirePasswordChange,
    });
    revalidatePath("/settings/users");
    revalidatePath("/employees");
    if (parsed.data.employeeId) {
      revalidatePath(`/employees/${parsed.data.employeeId}`);
    }
    return { success: `Password updated for ${res.email}.` };
  } catch (err) {
    if (err instanceof AppError) return { error: err.message };
    return { error: "Could not update password." };
  }
}

export async function adminCreateEmployeeLoginAction(
  _prev: AdminPasswordState,
  formData: FormData,
): Promise<AdminPasswordState> {
  const user = await requireUser();
  if (!can(user, "user:password_reset")) {
    return { error: "You do not have permission to create user logins." };
  }

  const parsed = z
    .object({
      employeeId: z.string().min(1),
      roleKey: z.enum(["employee", "team_leader", "management", "super_admin"]),
      newPassword: z.string().min(8).max(128),
      confirmPassword: z.string().min(8).max(128),
    })
    .safeParse({
      employeeId: formData.get("employeeId"),
      roleKey: formData.get("roleKey"),
      newPassword: formData.get("newPassword"),
      confirmPassword: formData.get("confirmPassword"),
    });

  if (!parsed.success) {
    return { error: "Check all fields. Password must be between 8 and 128 characters." };
  }
  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    return { error: "Passwords do not match." };
  }

  const requirePasswordChange = formData.get("requirePasswordChange") === "on";

  try {
    const res = await adminCreateEmployeeUser(user, {
      employeeId: parsed.data.employeeId,
      roleKey: parsed.data.roleKey as RoleKey,
      password: parsed.data.newPassword,
      requirePasswordChange,
    });
    revalidatePath("/settings/users");
    revalidatePath("/employees");
    revalidatePath(`/employees/${parsed.data.employeeId}`);
    return { success: `Login created for ${res.email}.` };
  } catch (err) {
    if (err instanceof AppError) return { error: err.message };
    return { error: "Could not create login account." };
  }
}
