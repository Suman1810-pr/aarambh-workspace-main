import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { createSession, hashToken, revokeAllUserSessions } from "@/lib/auth/session";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: () => undefined,
    delete: () => undefined,
    get: () => undefined,
  }),
}));

describe("session + login", () => {
  let userId: string;

  beforeAll(async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@aarambhgrow.local" },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("creates a session row with hashed token", async () => {
    const token = await createSession(userId);
    const row = await prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    expect(row).not.toBeNull();
    expect(row!.userId).toBe(userId);
    expect(row!.revokedAt).toBeNull();
    await prisma.session.delete({ where: { id: row!.id } });
  });

  it("revokes all active sessions for a user", async () => {
    const a = await createSession(userId);
    const b = await createSession(userId);
    await revokeAllUserSessions(userId);
    const rows = await prisma.session.findMany({
      where: {
        tokenHash: { in: [hashToken(a), hashToken(b)] },
      },
    });
    expect(rows.every((r) => r.revokedAt !== null)).toBe(true);
  });

  it("login writes LoginHistory and rotates sessions", async () => {
    const { login } = await import("@/services/auth/login");
    const before = await createSession(userId);
    const result = await login({
      email: "admin@aarambhgrow.local",
      password: "ChangeMe!123",
      ipAddress: "127.0.0.1",
    });
    expect(result.email).toBe("admin@aarambhgrow.local");
    expect(result.roleKey).toBe("super_admin");

    const old = await prisma.session.findUnique({
      where: { tokenHash: hashToken(before) },
    });
    expect(old?.revokedAt).not.toBeNull();

    const history = await prisma.loginHistory.findFirst({
      where: { emailTried: "admin@aarambhgrow.local", success: true },
      orderBy: { createdAt: "desc" },
    });
    expect(history).not.toBeNull();
    expect(history!.ipAddress).toBe("127.0.0.1");
  });

  it("rejects bad passwords and records failure", async () => {
    const { login } = await import("@/services/auth/login");
    await expect(
      login({ email: "admin@aarambhgrow.local", password: "wrong-password" }),
    ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });

    const failure = await prisma.loginHistory.findFirst({
      where: {
        emailTried: "admin@aarambhgrow.local",
        success: false,
        failureReason: "invalid_credentials",
      },
      orderBy: { createdAt: "desc" },
    });
    expect(failure).not.toBeNull();
  });
});
