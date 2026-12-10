import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getSessionToken,
  revokeSessionByToken,
} from "@/lib/auth/session";

export async function POST() {
  const token = await getSessionToken();
  if (token) await revokeSessionByToken(token);
  await clearSessionCookie();
  return NextResponse.json({ data: { ok: true } });
}
