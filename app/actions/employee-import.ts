"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { forbidden } from "@/lib/errors";
import { importEmployeesCsv } from "@/services/employee/import";

export async function importEmployeesAction(formData: FormData) {
  return runFormAction("/employees/import", async () => {
    const user = await requireUser();
    if (!can(user, "employee:create")) throw forbidden();
    const file = formData.get("file");
    const dryRun = formData.get("dryRun") === "on";
    const createUsers = formData.get("createUsers") === "on";
    if (!(file instanceof File)) {
      return { ok: false as const, message: "CSV file required" };
    }
    const text = await file.text();
    const result = await importEmployeesCsv(user, text, { dryRun, createUsers });
    revalidatePath("/employees");
    revalidatePath("/employees/import");
    return { ok: true as const, result };
  });
}
