"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { forbidden } from "@/lib/errors";
import {
  markAllNotificationsRead,
  markNotificationRead,
  upsertPreference,
} from "@/services/notification/emit";

export async function markReadAction(formData: FormData) {
  await runFormAction("/notifications", async () => {
    const user = await requireUser();
    if (!can(user, "notification:read")) throw forbidden();
    const id = String(formData.get("id") ?? "");
    if (id) await markNotificationRead(user.id, id);
    revalidatePath("/notifications");
  });
}

export async function markAllReadAction() {
  await runFormAction("/notifications", async () => {
    const user = await requireUser();
    if (!can(user, "notification:read")) throw forbidden();
    await markAllNotificationsRead(user.id);
    revalidatePath("/notifications");
  });
}

export async function savePreferenceAction(formData: FormData) {
  await runFormAction("/notifications/preferences", async () => {
    const user = await requireUser();
    if (!can(user, "notification:manage_self")) throw forbidden();
    const eventType = String(formData.get("eventType") ?? "");
    const channel = String(formData.get("channel") ?? "");
    const enabled = formData.get("enabled") === "on" || formData.get("enabled") === "true";
    if (eventType && channel) {
      await upsertPreference(user.id, eventType, channel, enabled);
    }
    revalidatePath("/notifications/preferences");
  });
}
