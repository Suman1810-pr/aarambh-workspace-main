import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { withAudit } from "@/lib/audit";
import { AppError, forbidden } from "@/lib/errors";
import { can, type AuthUser } from "@/lib/permissions/can";

export async function changePassword(
  user: AuthUser,
  input: { currentPassword: string; newPassword: string },
) {
  if (!can(user, "profile:update", { isSelf: true })) {
    throw forbidden();
  }
  if (input.newPassword.length < 8 || input.newPassword.length > 128) {
    throw new AppError("WEAK_PASSWORD", "Password must be between 8 and 128 characters", 400);
  }
  if (input.currentPassword === input.newPassword) {
    throw new AppError(
      "PASSWORD_REUSED",
      "New password must be different from the current password",
      400,
    );
  }

  const row = await prisma.user.findUnique({ where: { id: user.id } });
  if (!row || row.status !== "active" || row.deletedAt) {
    throw new AppError("UNAUTHORIZED", "Sign in required", 401);
  }

  const ok = await verifyPassword(row.passwordHash, input.currentPassword);
  if (!ok) {
    throw new AppError("INVALID_CREDENTIALS", "Current password is incorrect", 401);
  }

  const passwordHash = await hashPassword(input.newPassword);
  await withAudit(
    {
      actorUserId: user.id,
      action: "user.password_change",
      entityType: "User",
      entityId: user.id,
      after: { mustChangePassword: false },
    },
    async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, mustChangePassword: false },
      });
    },
  );
}
