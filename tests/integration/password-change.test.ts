import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { changePassword } from "@/services/auth/password-change";
import {
  adminCreateEmployeeUser,
  adminUpdateUserPassword,
  listUsersForPasswordAccess,
} from "@/services/auth/password-admin";
import { createEmployee } from "@/services/employee/crud";
import { newId } from "@/lib/id";
import type { AuthUser } from "@/lib/permissions/can";
import type { RoleKey } from "@/lib/permissions/keys";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: () => undefined,
    delete: () => undefined,
    get: () => undefined,
  }),
}));

describe("changePassword & Super Admin password access", () => {
  const stamp = newId().slice(-8).toLowerCase();
  const createdUserIds: string[] = [];
  const createdEmployeeIds: string[] = [];
  let superAdminActor: AuthUser;
  let managementActor: AuthUser;
  let teamLeaderActor: AuthUser;
  let employeeActor: AuthUser;
  let deptId: string;
  let designationId: string;

  beforeAll(async () => {
    const roles = await prisma.role.findMany();
    const roleByKey = new Map(roles.map((r) => [r.key as RoleKey, r.id]));

    const dept = await prisma.department.findFirstOrThrow({
      where: { deletedAt: null },
      include: { designations: { where: { deletedAt: null }, take: 1 } },
    });
    deptId = dept.id;
    designationId = dept.designations[0]!.id;

    const createTestUser = async (roleKey: RoleKey, withEmployee: boolean) => {
      const uid = newId();
      let empId: string | null = null;
      const email = `pw.${roleKey}.${stamp}.${uid.slice(-4).toLowerCase()}@aarambhgrow.local`;
      if (withEmployee) {
        empId = newId();
        await prisma.employee.create({
          data: {
            id: empId,
            employeeCode: `TST-${uid.slice(-6)}`,
            fullName: `Test ${roleKey}`,
            email,
            joiningDate: new Date("2026-01-15"),
            departmentId: deptId,
            designationId,
            status: "active",
          },
        });
        createdEmployeeIds.push(empId);
      }
      await prisma.user.create({
        data: {
          id: uid,
          email,
          passwordHash: await hashPassword("TempPass!123"),
          roleId: roleByKey.get(roleKey)!,
          employeeId: empId,
          status: "active",
          mustChangePassword: roleKey === "employee",
          failedLoginCount: 3,
          lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
        },
      });
      createdUserIds.push(uid);
      return {
        id: uid,
        roleKey,
        employeeId: empId,
        ledDepartmentIds: [],
        mustChangePassword: roleKey === "employee",
      } satisfies AuthUser;
    };

    superAdminActor = await createTestUser("super_admin", false);
    managementActor = await createTestUser("management", true);
    teamLeaderActor = await createTestUser("team_leader", true);
    employeeActor = await createTestUser("employee", true);
  });

  afterAll(async () => {
    if (createdUserIds.length) {
      await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.auditLog.deleteMany({
        where: {
          OR: [
            { entityId: { in: createdUserIds } },
            { actorUserId: { in: createdUserIds } },
          ],
        },
      });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    if (createdEmployeeIds.length) {
      await prisma.employeePosition.deleteMany({
        where: { employeeId: { in: createdEmployeeIds } },
      });
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: createdEmployeeIds } },
      });
      await prisma.employee.deleteMany({ where: { id: { in: createdEmployeeIds } } });
    }
    await prisma.$disconnect();
  });

  it("updates hash and clears mustChangePassword for self password change", async () => {
    await changePassword(employeeActor, {
      currentPassword: "TempPass!123",
      newPassword: "NewPass!456",
    });
    const row = await prisma.user.findUniqueOrThrow({ where: { id: employeeActor.id } });
    expect(row.mustChangePassword).toBe(false);
    expect(await verifyPassword(row.passwordHash, "NewPass!456")).toBe(true);

    const audit = await prisma.auditLog.findFirst({
      where: { entityId: employeeActor.id, action: "user.password_change" },
    });
    expect(audit).not.toBeNull();
  });

  it("allows super_admin to list users across all roles and rejects non-super_admin", async () => {
    const list = await listUsersForPasswordAccess(superAdminActor);
    const ids = new Set(list.users.map((u) => u.id));
    expect(ids.has(superAdminActor.id)).toBe(true);
    expect(ids.has(managementActor.id)).toBe(true);
    expect(ids.has(teamLeaderActor.id)).toBe(true);
    expect(ids.has(employeeActor.id)).toBe(true);

    for (const nonAdmin of [managementActor, teamLeaderActor, employeeActor]) {
      await expect(listUsersForPasswordAccess(nonAdmin)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    }
  });

  it("allows super_admin to update password for any role, clears lock, revokes sessions, and audits", async () => {
    for (const target of [superAdminActor, managementActor, teamLeaderActor, employeeActor]) {
      const sessionId = newId();
      await prisma.session.create({
        data: {
          id: sessionId,
          userId: target.id,
          tokenHash: `tok-${sessionId}`,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });

      const nextSecret = `Reset!${target.roleKey}999`;
      const requireChange = target.id !== superAdminActor.id;
      await adminUpdateUserPassword(superAdminActor, {
        targetUserId: target.id,
        newPassword: nextSecret,
        requirePasswordChange: requireChange,
      });

      const updated = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
      expect(await verifyPassword(updated.passwordHash, nextSecret)).toBe(true);
      expect(updated.mustChangePassword).toBe(requireChange);
      expect(updated.failedLoginCount).toBe(0);
      expect(updated.lockedUntil).toBeNull();

      const sess = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
      if (target.id !== superAdminActor.id) {
        expect(sess.revokedAt).not.toBeNull();
      } else {
        expect(sess.revokedAt).toBeNull();
      }

      const audit = await prisma.auditLog.findFirst({
        where: { entityId: target.id, action: "user.password_reset" },
        orderBy: { createdAt: "desc" },
      });
      expect(audit).not.toBeNull();
      expect(JSON.stringify(audit?.after ?? {})).not.toContain(nextSecret);
    }
  });

  it("blocks management, team_leader, and employee from resetting another user's password", async () => {
    for (const actor of [managementActor, teamLeaderActor, employeeActor]) {
      await expect(
        adminUpdateUserPassword(actor, {
          targetUserId: superAdminActor.id,
          newPassword: "HijackPass!123",
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
  });

  it("allows super_admin to create login access for an employee without a user account", async () => {
    const empId = newId();
    const email = `unlinked.${stamp}@aarambhgrow.local`;
    await prisma.employee.create({
      data: {
        id: empId,
        employeeCode: `UL-${empId.slice(-6)}`,
        fullName: "Unlinked Employee",
        email,
        joiningDate: new Date("2026-02-01"),
        departmentId: deptId,
        designationId,
        status: "active",
      },
    });
    createdEmployeeIds.push(empId);

    await expect(
      adminCreateEmployeeUser(managementActor, {
        employeeId: empId,
        roleKey: "employee",
        password: "InitPass!123",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const created = await adminCreateEmployeeUser(superAdminActor, {
      employeeId: empId,
      roleKey: "team_leader",
      password: "InitPass!123",
      requirePasswordChange: true,
    });
    createdUserIds.push(created.userId);

    const row = await prisma.user.findUniqueOrThrow({
      where: { id: created.userId },
      include: { role: true },
    });
    expect(row.employeeId).toBe(empId);
    expect(row.role.key).toBe("team_leader");
    expect(row.mustChangePassword).toBe(true);
    expect(await verifyPassword(row.passwordHash, "InitPass!123")).toBe(true);
  });

  it("allows only super_admin to create an employee with super_admin role", async () => {
    await expect(
      createEmployee(managementActor, {
        fullName: "Blocked Super Admin",
        email: `blocked.sa.${stamp}@aarambhgrow.local`,
        departmentId: deptId,
        designationId,
        joiningDate: "2026-02-01",
        roleKey: "super_admin",
        temporaryPassword: "TempPass!123",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const emp = await createEmployee(superAdminActor, {
      fullName: "Created Super Admin",
      email: `created.sa.${stamp}@aarambhgrow.local`,
      departmentId: deptId,
      designationId,
      joiningDate: "2026-02-01",
      roleKey: "super_admin",
      temporaryPassword: "TempPass!123",
    });
    createdEmployeeIds.push(emp.id);
    if (emp.user) createdUserIds.push(emp.user.id);
    expect(emp.user?.role.key).toBe("super_admin");
  });
});
