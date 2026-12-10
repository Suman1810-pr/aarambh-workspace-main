"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { redirect } from "next/navigation";
import {
  clearSessionCookie,
  getSessionToken,
  revokeSessionByToken,
} from "@/lib/auth/session";

export async function logoutAction() {
  await runFormAction("/login", async () => {
    const token = await getSessionToken();
    if (token) await revokeSessionByToken(token);
    await clearSessionCookie();
    redirect("/login");
  });
}
