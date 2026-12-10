import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { forbidden, AppError, notFound } from "@/lib/errors";

export async function listDepartments(user: AuthUser) {
  if (!can(user, "employee:read") && !can(user, "department:manage")) {
    throw forbidden();
  }
  return prisma.department.findMany({
    where: { deletedAt: null },
    include: {
      designations: { where: { deletedAt: null } },
      leads: {
        where: {
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }],
        },
        include: { employee: true },
      },
    },
    orderBy: { name: "asc" },
  });
}

export async function createDepartment(
  user: AuthUser,
  input: { code: string; name: string },
) {
  if (!can(user, "department:manage")) throw forbidden();
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  const existing = await prisma.department.findUnique({ where: { code } });
  if (existing && !existing.deletedAt) {
    throw new AppError("CODE_TAKEN", "Department code already exists", 409);
  }
  if (existing && existing.deletedAt) {
    await withAudit(
      {
        actorUserId: user.id,
        action: "department.restore",
        entityType: "Department",
        entityId: existing.id,
        before: { deletedAt: existing.deletedAt, isActive: existing.isActive, name: existing.name },
        after: { deletedAt: null, isActive: true, name },
      },
      async (tx) => {
        await tx.department.update({
          where: { id: existing.id },
          data: { deletedAt: null, isActive: true, name },
        });
      },
    );
    return prisma.department.findUniqueOrThrow({ where: { id: existing.id } });
  }
  const id = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "department.create",
      entityType: "Department",
      entityId: id,
      after: { code, name },
    },
    async (tx) => {
      await tx.department.create({
        data: { id, code, name, isActive: true },
      });
    },
  );
  return prisma.department.findUniqueOrThrow({ where: { id } });
}

export async function createDesignation(
  user: AuthUser,
  input: { departmentId: string; name: string },
) {
  if (!can(user, "designation:manage")) throw forbidden();
  const dept = await prisma.department.findFirst({
    where: { id: input.departmentId, deletedAt: null },
  });
  if (!dept) throw notFound();
  const name = input.name.trim();
  const existing = await prisma.designation.findUnique({
    where: { departmentId_name: { departmentId: input.departmentId, name } },
  });
  if (existing && !existing.deletedAt) {
    throw new AppError("DESIGNATION_EXISTS", "Designation already exists", 409);
  }
  if (existing && existing.deletedAt) {
    await withAudit(
      {
        actorUserId: user.id,
        action: "designation.restore",
        entityType: "Designation",
        entityId: existing.id,
        before: { deletedAt: existing.deletedAt },
        after: { deletedAt: null },
      },
      async (tx) => {
        await tx.designation.update({
          where: { id: existing.id },
          data: { deletedAt: null },
        });
      },
    );
    return prisma.designation.findUniqueOrThrow({ where: { id: existing.id } });
  }
  const id = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "designation.create",
      entityType: "Designation",
      entityId: id,
      after: { departmentId: input.departmentId, name },
    },
    async (tx) => {
      await tx.designation.create({
        data: {
          id,
          departmentId: input.departmentId,
          name,
        },
      });
    },
  );
  return prisma.designation.findUniqueOrThrow({ where: { id } });
}

export async function softDeleteDepartment(user: AuthUser, id: string) {
  if (!can(user, "department:manage")) throw forbidden();
  const dept = await prisma.department.findFirst({
    where: { id, deletedAt: null },
  });
  if (!dept) throw notFound();

  const activeEmployees = await prisma.employee.count({
    where: { departmentId: id, deletedAt: null, status: "active" },
  });
  if (activeEmployees > 0) {
    throw new AppError(
      "DEPARTMENT_IN_USE",
      "Deactivate or move active employees before removing this department",
      400,
    );
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "department.soft_delete",
      entityType: "Department",
      entityId: id,
      before: { deletedAt: null, isActive: dept.isActive },
      after: { deletedAt: "now", isActive: false },
    },
    async (tx) => {
      await tx.department.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      });
      await tx.designation.updateMany({
        where: { departmentId: id, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    },
  );
}

export async function softDeleteDesignation(user: AuthUser, id: string) {
  if (!can(user, "designation:manage")) throw forbidden();
  const des = await prisma.designation.findFirst({
    where: { id, deletedAt: null },
  });
  if (!des) throw notFound();

  const activeEmployees = await prisma.employee.count({
    where: { designationId: id, deletedAt: null, status: "active" },
  });
  if (activeEmployees > 0) {
    throw new AppError(
      "DESIGNATION_IN_USE",
      "Move active employees off this designation before removing it",
      400,
    );
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "designation.soft_delete",
      entityType: "Designation",
      entityId: id,
      before: { deletedAt: null },
      after: { deletedAt: "now" },
    },
    async (tx) => {
      await tx.designation.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    },
  );
}

export async function assignDepartmentLead(
  user: AuthUser,
  input: { departmentId: string; employeeId: string; effectiveFrom: string },
) {
  if (!can(user, "department:manage")) throw forbidden();
  const dept = await prisma.department.findFirst({
    where: { id: input.departmentId, deletedAt: null },
  });
  if (!dept) throw notFound();

  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, deletedAt: null, status: "active" },
  });
  if (!employee) throw new AppError("INVALID_EMPLOYEE", "Employee not found", 400);

  const id = newId();
  const effectiveFrom = new Date(input.effectiveFrom);
  await withAudit(
    {
      actorUserId: user.id,
      action: "department_lead.assign",
      entityType: "DepartmentLead",
      entityId: id,
      after: input,
    },
    async (tx) => {
      await tx.departmentLead.updateMany({
        where: {
          departmentId: input.departmentId,
          effectiveTo: null,
        },
        data: { effectiveTo: effectiveFrom },
      });
      await tx.departmentLead.create({
        data: {
          id,
          departmentId: input.departmentId,
          employeeId: input.employeeId,
          effectiveFrom,
        },
      });
    },
  );
  return prisma.departmentLead.findUniqueOrThrow({
    where: { id },
    include: { employee: true },
  });
}

export async function endDepartmentLead(user: AuthUser, leadId: string) {
  if (!can(user, "department:manage")) throw forbidden();
  const lead = await prisma.departmentLead.findUnique({ where: { id: leadId } });
  if (!lead || lead.effectiveTo) throw notFound();

  await withAudit(
    {
      actorUserId: user.id,
      action: "department_lead.end",
      entityType: "DepartmentLead",
      entityId: leadId,
      before: { effectiveTo: null },
      after: { effectiveTo: "now" },
    },
    async (tx) => {
      await tx.departmentLead.update({
        where: { id: leadId },
        data: { effectiveTo: new Date() },
      });
    },
  );
}
