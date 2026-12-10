import { prisma } from "@/lib/prisma";
import { newId, nextSeqCode } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { notFound, forbidden, AppError } from "@/lib/errors";
import { hashPassword } from "@/lib/auth/password";
import { revokeAllUserSessions } from "@/lib/auth/session";
import type { RoleKey } from "@/lib/permissions/keys";

function assertCanRead(user: AuthUser, employee: { id: string; departmentId: string | null }) {
  if (
    !can(user, "employee:read", {
      ownerEmployeeId: employee.id,
      departmentId: employee.departmentId,
    })
  ) {
    throw notFound();
  }
}

export async function listEmployees(user: AuthUser) {
  if (!can(user, "employee:read")) throw forbidden();

  const rows = await prisma.employee.findMany({
    where: { deletedAt: null },
    include: { department: true, designation: true, user: { include: { role: true } } },
    orderBy: { fullName: "asc" },
  });

  return rows.filter((e) =>
    can(user, "employee:read", {
      ownerEmployeeId: e.id,
      departmentId: e.departmentId,
    }),
  );
}

export async function getEmployee(user: AuthUser, id: string) {
  const employee = await prisma.employee.findFirst({
    where: { id, deletedAt: null },
    include: {
      department: true,
      designation: true,
      positions: { orderBy: { effectiveFrom: "desc" } },
      user: { include: { role: true } },
    },
  });
  if (!employee) throw notFound();
  assertCanRead(user, employee);
  return employee;
}

export async function createEmployee(
  user: AuthUser,
  input: {
    fullName: string;
    email: string;
    mobile?: string;
    departmentId: string;
    designationId: string;
    joiningDate: string;
    roleKey: RoleKey;
    temporaryPassword: string;
  },
) {
  if (!can(user, "employee:create")) throw forbidden();
  if (input.roleKey === "super_admin" && !can(user, "role:manage")) {
    throw forbidden();
  }

  const email = input.email.trim().toLowerCase();
  const existing = await prisma.employee.findUnique({ where: { email } });
  if (existing) throw new AppError("EMAIL_TAKEN", "Email already in use", 409);

  const department = await prisma.department.findFirst({
    where: { id: input.departmentId, deletedAt: null },
  });
  if (!department) throw new AppError("INVALID_DEPARTMENT", "Department not found", 400);

  const designation = await prisma.designation.findFirst({
    where: { id: input.designationId, departmentId: input.departmentId, deletedAt: null },
  });
  if (!designation) throw new AppError("INVALID_DESIGNATION", "Designation not found", 400);

  const role = await prisma.role.findUnique({ where: { key: input.roleKey } });
  if (!role) throw new AppError("INVALID_ROLE", "Role not found", 400);

  const joiningDate = new Date(input.joiningDate);
  if (Number.isNaN(joiningDate.getTime())) {
    throw new AppError("INVALID_DATE", "Joining date is invalid", 400);
  }

  const existingCodes = await prisma.employee.findMany({
    select: { employeeCode: true },
  });
  const code = nextSeqCode(
    "AG",
    existingCodes.map((e) => e.employeeCode),
  );
  const passwordHash = await hashPassword(input.temporaryPassword);
  const employeeId = newId();
  const userId = newId();
  const positionId = newId();

  await withAudit(
    {
      actorUserId: user.id,
      action: "employee.create",
      entityType: "Employee",
      entityId: employeeId,
      after: { email, fullName: input.fullName, roleKey: input.roleKey },
    },
    async (tx) => {
      await tx.employee.create({
        data: {
          id: employeeId,
          employeeCode: code,
          fullName: input.fullName.trim(),
          email,
          mobile: input.mobile?.trim() || null,
          joiningDate,
          departmentId: input.departmentId,
          designationId: input.designationId,
          status: "active",
        },
      });
      await tx.employeePosition.create({
        data: {
          id: positionId,
          employeeId,
          departmentId: input.departmentId,
          designationId: input.designationId,
          status: "active",
          effectiveFrom: joiningDate,
          changeReason: "Hired",
        },
      });
      await tx.user.create({
        data: {
          id: userId,
          email,
          passwordHash,
          roleId: role.id,
          employeeId,
          status: "active",
          mustChangePassword: true,
        },
      });
    },
  );

  return getEmployee(user, employeeId);
}

export async function updateEmployee(
  user: AuthUser,
  id: string,
  input: {
    fullName: string;
    mobile?: string;
    departmentId: string;
    designationId: string;
  },
) {
  if (!can(user, "employee:update")) throw forbidden();
  const employee = await prisma.employee.findFirst({
    where: { id, deletedAt: null },
  });
  if (!employee) throw notFound();

  const department = await prisma.department.findFirst({
    where: { id: input.departmentId, deletedAt: null },
  });
  if (!department) throw new AppError("INVALID_DEPARTMENT", "Department not found", 400);

  const designation = await prisma.designation.findFirst({
    where: { id: input.designationId, departmentId: input.departmentId, deletedAt: null },
  });
  if (!designation) throw new AppError("INVALID_DESIGNATION", "Designation not found", 400);

  const deptChanged =
    employee.departmentId !== input.departmentId ||
    employee.designationId !== input.designationId;

  await withAudit(
    {
      actorUserId: user.id,
      action: "employee.update",
      entityType: "Employee",
      entityId: id,
      before: {
        fullName: employee.fullName,
        mobile: employee.mobile,
        departmentId: employee.departmentId,
        designationId: employee.designationId,
      },
      after: {
        fullName: input.fullName.trim(),
        mobile: input.mobile?.trim() || null,
        departmentId: input.departmentId,
        designationId: input.designationId,
      },
    },
    async (tx) => {
      await tx.employee.update({
        where: { id },
        data: {
          fullName: input.fullName.trim(),
          mobile: input.mobile?.trim() || null,
          departmentId: input.departmentId,
          designationId: input.designationId,
        },
      });
      if (deptChanged) {
        const now = new Date();
        await tx.employeePosition.updateMany({
          where: { employeeId: id, effectiveTo: null },
          data: { effectiveTo: now, status: "ended" },
        });
        await tx.employeePosition.create({
          data: {
            id: newId(),
            employeeId: id,
            departmentId: input.departmentId,
            designationId: input.designationId,
            status: "active",
            effectiveFrom: now,
            changeReason: "Position change",
          },
        });
      }
    },
  );

  return getEmployee(user, id);
}

export async function deactivateEmployee(user: AuthUser, id: string) {
  if (!can(user, "employee:deactivate")) throw forbidden();
  const employee = await prisma.employee.findFirst({
    where: { id, deletedAt: null },
    include: { user: { include: { role: true } } },
  });
  if (!employee) throw notFound();

  if (employee.user?.role.key === "super_admin") {
    const activeAdmins = await prisma.user.count({
      where: {
        status: "active",
        deletedAt: null,
        role: { key: "super_admin" },
      },
    });
    if (activeAdmins <= 1) {
      throw new AppError(
        "LAST_SUPER_ADMIN",
        "Cannot deactivate the last active Super Admin",
        400,
      );
    }
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "employee.deactivate",
      entityType: "Employee",
      entityId: id,
      before: { status: employee.status },
      after: { status: "inactive" },
    },
    async (tx) => {
      await tx.employee.update({
        where: { id },
        data: { status: "inactive" },
      });
      if (employee.user) {
        await tx.user.update({
          where: { id: employee.user.id },
          data: { status: "disabled" },
        });
        await tx.session.updateMany({
          where: { userId: employee.user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    },
  );

  if (employee.user) await revokeAllUserSessions(employee.user.id);
  return getEmployee(user, id);
}
