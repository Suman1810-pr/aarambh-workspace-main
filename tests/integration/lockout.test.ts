import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { newId } from "@/lib/id";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: () => undefined,
    delete: () => undefined,
    get: () => undefined,
  }),
}));

describe("login lockout", () => {
  const email = `lockout.${newId().slice(-8).toLowerCase()}@aarambhgrow.local`;
  let userId: string;

  beforeAll(async () => {
    const role = await prisma.role.findUniqueOrThrow({ where: { key: "employee" } });
    userId = newId();
    await prisma.user.create({
      data: {
        id: userId,
        email,
        passwordHash: await hashPassword("CorrectPass!123"),
        roleId: role.id,
        status: "active",
        failedLoginCount: 0,
        mustChangePassword: false,
      },
    });
  });

  afterAll(async () => {
    await prisma.loginHistory.deleteMany({ where: { emailTried: email } });
    await prisma.session.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("locks after five failed attempts", async () => {
    const { login } = await import("@/services/auth/login");
    for (let i = 0; i < 5; i++) {
      await expect(
        login({ email, password: "wrong-password" }),
      ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    }
    await expect(login({ email, password: "wrong-password" })).rejects.toMatchObject({
      code: "ACCOUNT_LOCKED",
    });
    await expect(login({ email, password: "CorrectPass!123" })).rejects.toMatchObject({
      code: "ACCOUNT_LOCKED",
    });

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.failedLoginCount).toBeGreaterThanOrEqual(5);
    expect(user.lockedUntil).not.toBeNull();
  });
});
