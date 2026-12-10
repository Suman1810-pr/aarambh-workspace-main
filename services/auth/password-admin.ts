import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { withAudit } from "@/lib/audit";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { can, type AuthUser } from "@/lib/permissions/can";
import type { RoleKey } from "@/lib/permissions/keys";
import { newId } from "@/lib/id";

const ROLE_ORDER: Record<string, number> = {
  super_admin: 0,
  management: 1,
  team_leader: 2,
  employee: 3,
};

function validatePasswordLength(password: string) {
  if (password.length < 8 || password.length > 128) {
    throw new AppError(
      "WEAK_PASSWORD",
      "Password must be between 8 and 128 characters",
      400,
    );
  }
}

/**
 * Lists all active/disabled user accounts across every role (plus employees without a login)
 * for Super Admin password management.
 */
export async function listUsersForPasswordAccess(actor: AuthUser) {
  if (!can(actor, "user:password_reset")) throw forbidden();

  const [users, employeesWithoutLogin] = await Promise.all([
    prisma.user.findMany({
      where: { deletedAt: null },
      include: {
        role: true,
        employee: {
          include: {
            department: true,
            designation: true,
          },
        },
      },
      orderBy: { email: "asc" },
    }),
    prisma.employee.findMany({
      where: {
        deletedAt: null,
        user: { is: null },
      },
      include: {
        department: true,
        designation: true,
      },
      orderBy: { fullName: "asc" },
    }),
  ]);

  users.sort((a, b) => {
    const rDiff = (ROLE_ORDER[a.role.key] ?? 99) - (ROLE_ORDER[b.role.key] ?? 99);
    if (rDiff !== 0) return rDiff;
    const nameA = a.employee?.fullName ?? a.email;
    const nameB = b.employee?.fullName ?? b.email;
    return nameA.localeCompare(nameB);
  });

  return { users, employeesWithoutLogin };
}

/**
 * Updates/resets the password for any user (any role or employee) by a Super Admin.
 * Clears account lockouts and revokes existing sessions for other users (or when forced).
 */
export async function adminUpdateUserPassword(
  actor: AuthUser,
  input: {
    targetUserId: string;
    newPassword: string;
    requirePasswordChange?: boolean;
  },
) {
  if (!can(actor, "user:password_reset")) throw forbidden();
  validatePasswordLength(input.newPassword);

  const target = await prisma.user.findFirst({
    where: { id: input.targetUserId, deletedAt: null },
    include: { role: true, employee: true },
  });
  if (!target) throw notFound();

  const passwordHash = await hashPassword(input.newPassword);
  const requireChange = input.requirePasswordChange ?? true;
  const wasLocked = Boolean(target.lockedUntil && target.lockedUntil > new Date());
  const shouldRevokeSessions = target.id !== actor.id || requireChange;

  await withAudit(
    {
      actorUserId: actor.id,
      action: "user.password_reset",
      entityType: "User",
      entityId: target.id,
      before: {
        status: target.status,
        mustChangePassword: target.mustChangePassword,
        locked: wasLocked,
      },
      after: {
        mustChangePassword: requireChange,
        unlocked: true,
        targetEmail: target.email,
        targetRoleKey: target.role.key,
        sessionsRevoked: shouldRevokeSessions,
      },
    },
    async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: {
          passwordHash,
          mustChangePassword: requireChange,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });
      if (shouldRevokeSessions) {
        await tx.session.updateMany({
          where: { userId: target.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    },
  );

  return {
    userId: target.id,
    email: target.email,
    roleKey: target.role.key as RoleKey,
    mustChangePassword: requireChange,
  };
}

/**
 * Creates a login User account and initial password for an existing Employee that has none.
 */
export async function adminCreateEmployeeUser(
  actor: AuthUser,
  input: {
    employeeId: string;
    roleKey: RoleKey;
    password: string;
    requirePasswordChange?: boolean;
  },
) {
  if (!can(actor, "user:password_reset")) throw forbidden();
  validatePasswordLength(input.password);

  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, deletedAt: null },
    include: { user: true },
  });
  if (!employee) throw notFound();
  if (employee.user) {
    throw new AppError("USER_EXISTS", "Employee already has a login account", 409);
  }

  const role = await prisma.role.findUnique({ where: { key: input.roleKey } });
  if (!role) throw new AppError("INVALID_ROLE", "Role not found", 400);

  const emailTaken = await prisma.user.findUnique({
    where: { email: employee.email },
  });
  if (emailTaken) {
    throw new AppError("EMAIL_TAKEN", "A user with this email already exists", 409);
  }

  const passwordHash = await hashPassword(input.password);
  const userId = newId();
  const requireChange = input.requirePasswordChange ?? true;
  const status = employee.status === "active" ? "active" : "disabled";

  await withAudit(
    {
      actorUserId: actor.id,
      action: "user.create_login",
      entityType: "User",
      entityId: userId,
      after: {
        email: employee.email,
        roleKey: input.roleKey,
        employeeId: employee.id,
        status,
        mustChangePassword: requireChange,
      },
    },
    async (tx) => {
      await tx.user.create({
        data: {
          id: userId,
          email: employee.email,
          passwordHash,
          roleId: role.id,
          employeeId: employee.id,
          status,
          mustChangePassword: requireChange,
        },
      });
    },
  );

  return {
    userId,
    email: employee.email,
    roleKey: input.roleKey,
    mustChangePassword: requireChange,
  };
}
