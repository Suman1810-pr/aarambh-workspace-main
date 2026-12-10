import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

describe("password", () => {
  it("hashes and verifies with argon2id", async () => {
    const hash = await hashPassword("ChangeMe!123");
    expect(hash.startsWith("$argon2")).toBe(true);
    expect(await verifyPassword(hash, "ChangeMe!123")).toBe(true);
    expect(await verifyPassword(hash, "wrong")).toBe(false);
  });
});
