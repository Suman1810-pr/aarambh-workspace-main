"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { AppError, forbidden } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";

export async function upsertLeaveTypeAction(formData: FormData) {
  await runFormAction("/settings", async () => {
    const user = await requireUser();
    if (!can(user, "policy:manage")) throw forbidden();
    const id = String(formData.get("id") ?? "").trim();
    const key = String(formData.get("key") ?? "").trim();
    if (!key) throw new AppError("KEY_REQUIRED", "Leave type key is required", 400);
    const isPaid = formData.get("isPaid") === "on";
    const halfDayAllowed = formData.get("halfDayAllowed") === "on";
    const documentRequired = formData.get("documentRequired") === "on";
    const accrualRaw = String(formData.get("accrualDaysPerYear") ?? "").trim();
    let accrualDaysPerYear: number | null = null;
    if (accrualRaw) {
      const parsed = Number(accrualRaw);
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new AppError("INVALID_ACCRUAL", "Accrual days per year must be 0 or greater", 400);
      }
      accrualDaysPerYear = parsed;
    }

    if (id) {
      await prisma.leaveType.update({
        where: { id },
        data: { isPaid, halfDayAllowed, documentRequired, accrualDaysPerYear },
      });
    } else {
      await prisma.leaveType.create({
        data: {
          id: newId(),
          key,
          isPaid,
          halfDayAllowed,
          documentRequired,
          accrualDaysPerYear,
        },
      });
    }
    revalidatePath("/settings/leave-types");
  });
}

export async function upsertTimeCategoryAction(formData: FormData) {
  await runFormAction("/settings", async () => {
    const user = await requireUser();
    if (!can(user, "time_category:manage")) throw forbidden();
    const id = String(formData.get("id") ?? "").trim();
    const key = String(formData.get("key") ?? "").trim();
    const name = String(formData.get("name") ?? "").trim();
    if (!key || !name) {
      throw new AppError("VALIDATION", "Category key and name are required", 400);
    }
    const isProductive = formData.get("isProductive") === "on";
    const requiresTask = formData.get("requiresTask") === "on";

    if (id) {
      await prisma.timeCategory.update({
        where: { id },
        data: { name, isProductive, requiresTask },
      });
    } else {
      await prisma.timeCategory.create({
        data: { id: newId(), key, name, isProductive, requiresTask },
      });
    }
    revalidatePath("/settings/time-categories");
  });
}
