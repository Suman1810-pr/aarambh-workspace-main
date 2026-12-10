import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createEmployee, deactivateEmployee } from "@/services/employee/crud";
import { createDepartment, softDeleteDepartment } from "@/services/org/department";
import type { AuthUser } from "@/lib/permissions/can";
import { newId } from "@/lib/id";

describe("employee create / deactivate + audit", () => {
  let admin: AuthUser;
  let departmentId: string;
  let designationId: string;
  let createdEmployeeId: string | null = null;
  let createdDeptId: string | null = null;

  beforeAll(async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@aarambhgrow.local" },
      include: { role: true },
    });
    admin = {
      id: user.id,
      roleKey: "super_admin",
      employeeId: user.employeeId,
      ledDepartmentIds: [],
    };
    const dept = await prisma.department.findFirstOrThrow({
      where: { deletedAt: null },
      include: { designations: { where: { deletedAt: null }, take: 1 } },
    });
    departmentId = dept.id;
    designationId = dept.designations[0]!.id;
  });

  afterAll(async () => {
    if (createdEmployeeId) {
      const emp = await prisma.employee.findUnique({
        where: { id: createdEmployeeId },
        include: { user: true },
      });
      if (emp?.user) {
        await prisma.session.deleteMany({ where: { userId: emp.user.id } });
        await prisma.user.delete({ where: { id: emp.user.id } });
      }
      await prisma.employeePosition.deleteMany({ where: { employeeId: createdEmployeeId } });
      await prisma.employee.delete({ where: { id: createdEmployeeId } });
    }
    if (createdDeptId) {
      await prisma.department.delete({ where: { id: createdDeptId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("creates an employee and writes an audit row", async () => {
    const email = `phase1.test.${newId().slice(-8).toLowerCase()}@aarambhgrow.local`;
    const employee = await createEmployee(admin, {
      fullName: "Phase One Tester",
      email,
      departmentId,
      designationId,
      joiningDate: "2026-01-15",
      roleKey: "employee",
      temporaryPassword: "TempPass!123",
    });
    createdEmployeeId = employee.id;
    expect(employee.email).toBe(email);
    expect(employee.user?.mustChangePassword).toBe(true);

    const audit = await prisma.auditLog.findFirst({
      where: { entityType: "Employee", entityId: employee.id, action: "employee.create" },
    });
    expect(audit).not.toBeNull();
    expect(audit!.actorUserId).toBe(admin.id);
  });

  it("deactivates the employee, revokes sessions, and audits", async () => {
    expect(createdEmployeeId).toBeTruthy();
    const user = await prisma.user.findFirstOrThrow({
      where: { employeeId: createdEmployeeId! },
    });
    await prisma.session.create({
      data: {
        id: newId(),
        userId: user.id,
        tokenHash: `test-hash-${newId()}`,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    const updated = await deactivateEmployee(admin, createdEmployeeId!);
    expect(updated.status).toBe("inactive");

    const sessions = await prisma.session.findMany({ where: { userId: user.id } });
    expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);

    const audit = await prisma.auditLog.findFirst({
      where: {
        entityType: "Employee",
        entityId: createdEmployeeId!,
        action: "employee.deactivate",
      },
    });
    expect(audit).not.toBeNull();
  });

  it("restores a soft-deleted department when recreated with the same code", async () => {
    const code = `TMP${newId().slice(-5).toUpperCase()}`;
    const first = await createDepartment(admin, { code, name: "Temp Dept" });
    createdDeptId = first.id;
    await softDeleteDepartment(admin, first.id);

    const restored = await createDepartment(admin, { code, name: "Temp Dept Restored" });
    expect(restored.id).toBe(first.id);
    expect(restored.deletedAt).toBeNull();
    expect(restored.isActive).toBe(true);
    expect(restored.name).toBe("Temp Dept Restored");
  });
});
