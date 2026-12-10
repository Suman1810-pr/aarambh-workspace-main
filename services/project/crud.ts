import { prisma } from "@/lib/prisma";
import { newId, nextSeqCode } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { round2 } from "@/lib/decimal";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";
import {
  canTransitionProject,
  isTerminalTaskStatus,
} from "@/lib/work/transitions";
import { computeProjectHealth } from "@/lib/work/project-health";

function projectRef(p: { departmentId: string; members?: { employeeId: string; leftOn: Date | null }[] }) {
  return {
    departmentId: p.departmentId,
    isProjectMember: Boolean(
      p.members?.some((m) => !m.leftOn),
    ),
  };
}

export async function listProjects(user: AuthUser) {
  if (!can(user, "project:read")) throw forbidden();
  const rows = await prisma.project.findMany({
    where: { deletedAt: null },
    include: {
      department: true,
      owner: true,
      members: { where: { leftOn: null } },
      tasks: {
        where: { deletedAt: null },
        select: { status: true, currentDeadline: true, deletedAt: true },
      },
      _count: { select: { tasks: true } },
    },
    orderBy: { name: "asc" },
  });
  return rows
    .filter((p) =>
      can(user, "project:read", {
        departmentId: p.departmentId,
        isProjectMember: p.members.some((m) => m.employeeId === user.employeeId),
      }),
    )
    .map((p) => ({
      ...p,
      health: computeProjectHealth(p.tasks),
    }));
}

export async function getProject(user: AuthUser, id: string) {
  const project = await prisma.project.findFirst({
    where: { id, deletedAt: null },
    include: {
      department: true,
      owner: true,
      members: { where: { leftOn: null }, include: { employee: true } },
      tasks: {
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        include: {
          assignments: { where: { unassignedAt: null }, include: { employee: true } },
          activities: {
            orderBy: { createdAt: "desc" },
            take: 30,
            include: { actor: true },
          },
        },
      },
    },
  });
  if (!project) throw notFound();
  if (
    !can(user, "project:read", {
      departmentId: project.departmentId,
      isProjectMember: project.members.some((m) => m.employeeId === user.employeeId),
    })
  ) {
    throw notFound();
  }
  const health = computeProjectHealth(project.tasks);
  const activity = project.tasks
    .flatMap((t) =>
      t.activities.map((a) => ({
        ...a,
        taskCode: t.code,
        taskTitle: t.title,
        taskId: t.id,
      })),
    )
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 40);
  return { ...project, health, activity };
}

export async function createProject(
  user: AuthUser,
  input: {
    name: string;
    type: "client" | "internal";
    departmentId: string;
    ownerId: string;
    startDate?: string;
    estimatedHours?: string;
  },
) {
  const dept = await prisma.department.findFirst({
    where: { id: input.departmentId, deletedAt: null },
  });
  if (!dept) throw new AppError("INVALID_DEPARTMENT", "Department not found", 400);
  if (!can(user, "project:create", { departmentId: input.departmentId })) throw forbidden();

  const owner = await prisma.employee.findFirst({
    where: { id: input.ownerId, deletedAt: null, status: "active" },
  });
  if (!owner) throw new AppError("INVALID_OWNER", "Owner not found", 400);

  const name = input.name.trim();
  if (!name) throw new AppError("NAME_REQUIRED", "Project name is required", 400);

  let startDate: Date | null = null;
  const rawStartDate = input.startDate?.trim();
  if (rawStartDate) {
    const parsed = new Date(rawStartDate);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError("INVALID_DATE", "Start date is invalid", 400);
    }
    startDate = parsed;
  }

  let estimatedHours: string | null = null;
  const rawHours = input.estimatedHours?.trim();
  if (rawHours) {
    const num = Number(rawHours);
    if (!Number.isFinite(num) || num <= 0 || num > 99999.99) {
      throw new AppError(
        "INVALID_HOURS",
        "Estimated hours must be a positive number (up to 99999.99)",
        400,
      );
    }
    estimatedHours = round2(num);
  }

  const existingCodes = await prisma.project.findMany({
    select: { code: true },
  });
  const code = nextSeqCode(
    "PRJ",
    existingCodes.map((row) => row.code),
  );
  const id = newId();

  await withAudit(
    {
      actorUserId: user.id,
      action: "project.create",
      entityType: "Project",
      entityId: id,
      after: { code, name, status: "planning" },
    },
    async (tx) => {
      await tx.project.create({
        data: {
          id,
          code,
          name,
          type: input.type,
          status: "planning",
          departmentId: input.departmentId,
          ownerId: input.ownerId,
          startDate,
          estimatedHours,
        },
      });
      await tx.projectMember.create({
        data: {
          id: newId(),
          projectId: id,
          employeeId: input.ownerId,
          joinedOn: new Date(),
        },
      });
    },
  );

  return getProject(user, id);
}

export async function transitionProject(
  user: AuthUser,
  id: string,
  toStatus: string,
  expectedVersion: number,
) {
  const project = await prisma.project.findFirst({
    where: { id, deletedAt: null },
    include: { members: { where: { leftOn: null } }, tasks: { where: { deletedAt: null } } },
  });
  if (!project) throw notFound();
  if (!can(user, "project:update", projectRef(project))) throw forbidden();
  if (project.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Project was updated by someone else", 409);
  }
  if (!canTransitionProject(project.status, toStatus)) {
    throw new AppError("INVALID_TRANSITION", `Cannot move project from ${project.status} to ${toStatus}`, 400);
  }
  if (toStatus === "completed") {
    const open = project.tasks.filter((t) => !isTerminalTaskStatus(t.status));
    if (open.length > 0) {
      throw new AppError(
        "PROJECT_TASKS_OPEN",
        "Complete or cancel all tasks before completing the project",
        400,
      );
    }
  }
  if (toStatus === "cancelled" || toStatus === "completed") {
    if (!can(user, "project:archive", projectRef(project))) {
      throw forbidden();
    }
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "project.transition",
      entityType: "Project",
      entityId: id,
      before: { status: project.status, version: project.version },
      after: { status: toStatus, version: project.version + 1 },
    },
    async (tx) => {
      await tx.project.update({
        where: { id },
        data: { status: toStatus, version: { increment: 1 } },
      });
    },
  );
  return getProject(user, id);
}

export async function addProjectMember(
  user: AuthUser,
  projectId: string,
  employeeId: string,
) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
    include: { members: { where: { leftOn: null } } },
  });
  if (!project) throw notFound();
  if (!can(user, "project:update", projectRef(project))) throw forbidden();
  if (["completed", "cancelled"].includes(project.status)) {
    throw new AppError("PROJECT_CLOSED", "Cannot change members on a closed project", 400);
  }

  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, deletedAt: null, status: "active" },
  });
  if (!employee) throw new AppError("INVALID_EMPLOYEE", "Employee not found", 400);

  await withAudit(
    {
      actorUserId: user.id,
      action: "project.member_add",
      entityType: "Project",
      entityId: projectId,
      after: { employeeId },
    },
    async (tx) => {
      const existing = await tx.projectMember.findUnique({
        where: { projectId_employeeId: { projectId, employeeId } },
      });
      if (existing && !existing.leftOn) return;
      if (existing) {
        await tx.projectMember.update({
          where: { id: existing.id },
          data: { leftOn: null, joinedOn: new Date() },
        });
      } else {
        await tx.projectMember.create({
          data: {
            id: newId(),
            projectId,
            employeeId,
            joinedOn: new Date(),
          },
        });
      }
    },
  );
  return getProject(user, projectId);
}

export async function removeProjectMember(
  user: AuthUser,
  projectId: string,
  employeeId: string,
) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
    include: { members: { where: { leftOn: null } } },
  });
  if (!project) throw notFound();
  if (!can(user, "project:update", projectRef(project))) throw forbidden();

  await withAudit(
    {
      actorUserId: user.id,
      action: "project.member_remove",
      entityType: "Project",
      entityId: projectId,
      after: { employeeId },
    },
    async (tx) => {
      await tx.projectMember.updateMany({
        where: { projectId, employeeId, leftOn: null },
        data: { leftOn: new Date() },
      });
    },
  );
  return getProject(user, projectId);
}
