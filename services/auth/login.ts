import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { verifyPassword } from "@/lib/auth/password";
import {
  createSession,
  revokeAllUserSessions,
  setSessionCookie,
} from "@/lib/auth/session";
import { AppError } from "@/lib/errors";

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;
const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_FAILURES = 30;

export async function login(input: {
  email: string;
  password: string;
  ipAddress?: string | null;
}) {
  const email = input.email.trim().toLowerCase();

  if (input.ipAddress) {
    const since = new Date(Date.now() - IP_WINDOW_MS);
    const ipFails = await prisma.loginHistory.count({
      where: {
        ipAddress: input.ipAddress,
        success: false,
        createdAt: { gte: since },
      },
    });
    if (ipFails >= IP_MAX_FAILURES) {
      await recordAttempt(email, null, false, "ip_throttled", input.ipAddress);
      throw new AppError(
        "RATE_LIMITED",
        "Too many failed login attempts from this network. Try again later.",
        429,
      );
    }
  }

  const user = await prisma.user.findUnique({
    where: { email },
    include: { role: true },
  });

  if (!user || user.deletedAt || user.status !== "active") {
    await recordAttempt(email, null, false, "invalid_credentials", input.ipAddress);
    throw new AppError("INVALID_CREDENTIALS", "Invalid email or password", 401);
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await recordAttempt(email, user.id, false, "locked", input.ipAddress);
    throw new AppError("ACCOUNT_LOCKED", "Account temporarily locked. Try again later.", 423);
  }

  const ok = await verifyPassword(user.passwordHash, input.password);
  if (!ok) {
    const failures = user.failedLoginCount + 1;
    const lockedUntil =
      failures >= MAX_FAILURES
        ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
        : null;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: failures, lockedUntil },
    });
    await recordAttempt(email, user.id, false, "invalid_credentials", input.ipAddress);
    throw new AppError("INVALID_CREDENTIALS", "Invalid email or password", 401);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null },
  });

  await revokeAllUserSessions(user.id);
  const token = await createSession(user.id);
  await setSessionCookie(token);
  await recordAttempt(email, user.id, true, null, input.ipAddress);

  return {
    userId: user.id,
    email: user.email,
    roleKey: user.role.key,
    mustChangePassword: user.mustChangePassword,
  };
}

async function recordAttempt(
  email: string,
  userId: string | null,
  success: boolean,
  failureReason: string | null,
  ipAddress?: string | null,
) {
  await prisma.loginHistory.create({
    data: {
      id: newId(),
      userId: userId ?? undefined,
      emailTried: email,
      success,
      failureReason: failureReason ?? undefined,
      ipAddress: ipAddress ?? undefined,
    },
  });
}
