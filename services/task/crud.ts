import { prisma } from "@/lib/prisma";
import { newId, nextSeqCode } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden, notFound } from "@/lib/errors";
import {
  canTransitionTask,
  isDeferredTaskTransition,
} from "@/lib/work/transitions";
import { sharesTotalOne } from "@/lib/work/shares";
import { wouldCreateCycle } from "@/lib/work/dependencies";
import type { Prisma } from "@/generated/prisma/client";

type TaskWithRels = Prisma.TaskGetPayload<{
  include: {
    assignments: true;
    project: { include: { members: true } };
    checklistItems: true;
    subtasks: true;
    comments: true;
    activities: true;
    dependencies: true;
    deadlineRevisions: true;
    estimateRevisions: true;
    category: true;
    complexityLevel: true;
    creator: true;
    createdByUser: { select: { id: true; email: true } };
    department: true;
  };
}>;

function taskCanRead(user: AuthUser, task: {
  departmentId: string;
  creatorId: string | null;
  assignments: { employeeId: string; unassignedAt: Date | null }[];
  project?: { members: { employeeId: string; leftOn: Date | null }[] } | null;
}) {
  return can(user, "task:read", {
    departmentId: task.departmentId,
    creatorEmployeeId: task.creatorId,
    isAssignee: task.assignments.some(
      (a) => a.employeeId === user.employeeId && !a.unassignedAt,
    ),
    isProjectMember: Boolean(
      task.project?.members.some(
        (m) => m.employeeId === user.employeeId && !m.leftOn,
      ),
    ),
  });
}

async function loadTask(id: string) {
  return prisma.task.findFirst({
    where: { id, deletedAt: null },
    include: {
      assignments: { where: { unassignedAt: null }, include: { employee: true } },
      project: { include: { members: { where: { leftOn: null } } } },
      checklistItems: { orderBy: { sortOrder: "asc" } },
      subtasks: { orderBy: { sortOrder: "asc" } },
      comments: { orderBy: { createdAt: "desc" }, include: { author: true } },
      activities: { orderBy: { createdAt: "desc" }, take: 50, include: { actor: true } },
      dependencies: { include: { dependsOn: true } },
      deadlineRevisions: { orderBy: { createdAt: "desc" } },
      estimateRevisions: { orderBy: { createdAt: "desc" } },
      attachments: { include: { fileAsset: true }, orderBy: { createdAt: "desc" } },
      recurrence: true,
      evidenceItems: { orderBy: { createdAt: "desc" } },
      category: true,
      complexityLevel: true,
      creator: true,
      createdByUser: { select: { id: true, email: true } },
      department: true,
    },
  });
}

async function requireTask(user: AuthUser, id: string) {
  const task = await loadTask(id);
  if (!task) throw notFound();
  if (!taskCanRead(user, task)) throw notFound();
  return task;
}

async function logActivity(
  tx: Prisma.TransactionClient,
  taskId: string,
  actorEmployeeId: string | null,
  type: string,
  data?: unknown,
) {
  if (!actorEmployeeId) return;
  await tx.taskActivity.create({
    data: {
      id: newId(),
      taskId,
      actorId: actorEmployeeId,
      type,
      data: (data ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

export async function listTasks(
  user: AuthUser,
  filters?: {
    mine?: boolean;
    projectId?: string;
    departmentId?: string;
    status?: string;
  },
) {
  if (!can(user, "task:read")) throw forbidden();
  const rows = await prisma.task.findMany({
    where: {
      deletedAt: null,
      ...(filters?.projectId ? { projectId: filters.projectId } : {}),
      ...(filters?.departmentId ? { departmentId: filters.departmentId } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
    },
    include: {
      assignments: { where: { unassignedAt: null }, include: { employee: true } },
      project: { include: { members: { where: { leftOn: null } } } },
      category: true,
      creator: true,
      department: true,
    },
    orderBy: { updatedAt: "desc" },
  });
  let filtered = rows.filter((t) => taskCanRead(user, t));
  if (filters?.mine) {
    filtered = filtered.filter(
      (t) =>
        t.createdByUserId === user.id ||
        Boolean(
          user.employeeId &&
            (t.creatorId === user.employeeId ||
              t.assignments.some((a) => a.employeeId === user.employeeId)),
        ),
    );
  }
  return filtered;
}

export async function getTask(user: AuthUser, id: string) {
  return requireTask(user, id);
}

export async function listCategories(user: AuthUser, departmentId?: string) {
  if (!can(user, "task:read") && !can(user, "task:create") && !can(user, "task:propose")) {
    throw forbidden();
  }
  return prisma.taskCategory.findMany({
    where: {
      deletedAt: null,
      ...(departmentId
        ? { OR: [{ departmentId: null }, { departmentId }] }
        : {}),
    },
    orderBy: { name: "asc" },
  });
}

export async function listComplexityLevels() {
  return prisma.complexityLevel.findMany({
    where: { isActive: true },
    orderBy: { key: "asc" },
  });
}

export async function createTask(
  user: AuthUser,
  input: {
    title: string;
    description?: string;
    departmentId: string;
    projectId?: string;
    categoryId: string;
    priority?: string;
  },
) {
  if (!can(user, "task:create", { departmentId: input.departmentId })) throw forbidden();

  const category = await prisma.taskCategory.findFirst({
    where: { id: input.categoryId, deletedAt: null },
  });
  if (!category) throw new AppError("INVALID_CATEGORY", "Category not found", 400);

  if (input.projectId) {
    const project = await prisma.project.findFirst({
      where: { id: input.projectId, deletedAt: null },
    });
    if (!project || ["completed", "cancelled"].includes(project.status)) {
      throw new AppError("INVALID_PROJECT", "Project not found or closed", 400);
    }
  }

  const existingCodes = await prisma.task.findMany({ select: { code: true } });
  const code = nextSeqCode(
    "TSK",
    existingCodes.map((t) => t.code),
  );
  const id = newId();

  await withAudit(
    {
      actorUserId: user.id,
      action: "task.create",
      entityType: "Task",
      entityId: id,
      after: { code, title: input.title, status: "new" },
    },
    async (tx) => {
      await tx.task.create({
        data: {
          id,
          code,
          title: input.title.trim(),
          description: input.description?.trim() || null,
          departmentId: input.departmentId,
          projectId: input.projectId || null,
          categoryId: input.categoryId,
          status: "new",
          priority: input.priority ?? "medium",
          creatorId: user.employeeId ?? null,
          createdByUserId: user.id,
          isProposal: false,
        },
      });
      await logActivity(tx, id, user.employeeId, "created");
    },
  );
  return requireTask(user, id);
}

export async function proposeTask(
  user: AuthUser,
  input: {
    title: string;
    description?: string;
    departmentId: string;
    projectId?: string;
    categoryId: string;
    proposedEstimateHours: string;
    proposedDeadline: string;
    priority?: string;
  },
) {
  if (!can(user, "task:propose")) throw forbidden();
  if (!user.employeeId) {
    throw new AppError("NO_EMPLOYEE", "An employee profile is required", 400);
  }

  const category = await prisma.taskCategory.findFirst({
    where: { id: input.categoryId, deletedAt: null },
  });
  if (!category) throw new AppError("INVALID_CATEGORY", "Category not found", 400);

  const existingCodes = await prisma.task.findMany({ select: { code: true } });
  const code = nextSeqCode(
    "TSK",
    existingCodes.map((t) => t.code),
  );
  const id = newId();
  const deadline = new Date(input.proposedDeadline);
  if (Number.isNaN(deadline.getTime())) {
    throw new AppError("INVALID_DATE", "Proposed deadline is invalid", 400);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "task.propose",
      entityType: "Task",
      entityId: id,
      after: { code, title: input.title, status: "pending_approval" },
    },
    async (tx) => {
      await tx.task.create({
        data: {
          id,
          code,
          title: input.title.trim(),
          description: input.description?.trim() || null,
          departmentId: input.departmentId,
          projectId: input.projectId || null,
          categoryId: input.categoryId,
          status: "pending_approval",
          priority: input.priority ?? "medium",
          creatorId: user.employeeId!,
          isProposal: true,
          currentEstimateHours: input.proposedEstimateHours,
          currentDeadline: deadline,
        },
      });
      await logActivity(tx, id, user.employeeId, "proposed", {
        estimate: input.proposedEstimateHours,
        deadline: input.proposedDeadline,
      });
    },
  );
  return requireTask(user, id);
}

export async function approveProposal(
  user: AuthUser,
  taskId: string,
  input: {
    complexityLevelId: string;
    estimateHours: string;
    deadline: string;
    startDate?: string;
    assignees: { employeeId: string; share: number; allocatedHours?: string }[];
    expectedVersion: number;
  },
) {
  const task = await requireTask(user, taskId);
  if (task.status !== "pending_approval") {
    throw new AppError("INVALID_STATUS", "Task is not pending approval", 400);
  }
  if (!can(user, "task:approve_proposal", { departmentId: task.departmentId })) {
    throw forbidden();
  }
  if (user.employeeId && task.creatorId === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "You cannot approve your own proposal", 403);
  }
  if (task.version !== input.expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Task was updated by someone else", 409);
  }
  if (!sharesTotalOne(input.assignees.map((a) => a.share))) {
    throw new AppError("INVALID_SHARES", "Assignee shares must total 1.00", 400);
  }

  const complexity = await prisma.complexityLevel.findFirst({
    where: { id: input.complexityLevelId, isActive: true },
  });
  if (!complexity) throw new AppError("INVALID_COMPLEXITY", "Complexity not found", 400);

  const deadline = new Date(input.deadline);
  await withAudit(
    {
      actorUserId: user.id,
      action: "task.approve_proposal",
      entityType: "Task",
      entityId: taskId,
      before: { status: task.status },
      after: { status: "assigned" },
    },
    async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          status: "assigned",
          isProposal: false,
          approvedById: user.employeeId,
          complexityLevelId: input.complexityLevelId,
          originalEstimateHours: input.estimateHours,
          currentEstimateHours: input.estimateHours,
          originalDeadline: deadline,
          currentDeadline: deadline,
          startDate: input.startDate ? new Date(input.startDate) : new Date(),
          version: { increment: 1 },
        },
      });
      for (const a of input.assignees) {
        await tx.taskAssignment.create({
          data: {
            id: newId(),
            taskId,
            employeeId: a.employeeId,
            contributionShare: a.share.toFixed(4),
            allocatedHours: a.allocatedHours ?? null,
          },
        });
      }
      await logActivity(tx, taskId, user.employeeId, "proposal_approved");
    },
  );
  return requireTask(user, taskId);
}

export async function assignTask(
  user: AuthUser,
  taskId: string,
  input: {
    complexityLevelId: string;
    estimateHours: string;
    deadline: string;
    startDate?: string;
    assignees: { employeeId: string; share: number; allocatedHours?: string }[];
    expectedVersion: number;
  },
) {
  const task = await requireTask(user, taskId);
  if (task.status !== "new" && task.status !== "assigned") {
    throw new AppError("INVALID_STATUS", "Task cannot be assigned in this status", 400);
  }
  if (!can(user, "task:assign", { departmentId: task.departmentId })) throw forbidden();
  if (task.version !== input.expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Task was updated by someone else", 409);
  }
  if (!sharesTotalOne(input.assignees.map((a) => a.share))) {
    throw new AppError("INVALID_SHARES", "Assignee shares must total 1.00", 400);
  }

  const deadline = new Date(input.deadline);
  await withAudit(
    {
      actorUserId: user.id,
      action: "task.assign",
      entityType: "Task",
      entityId: taskId,
      after: { status: "assigned", assignees: input.assignees },
    },
    async (tx) => {
      await tx.taskAssignment.updateMany({
        where: { taskId, unassignedAt: null },
        data: { unassignedAt: new Date() },
      });
      await tx.task.update({
        where: { id: taskId },
        data: {
          status: "assigned",
          complexityLevelId: input.complexityLevelId,
          originalEstimateHours: task.originalEstimateHours ?? input.estimateHours,
          currentEstimateHours: input.estimateHours,
          originalDeadline: task.originalDeadline ?? deadline,
          currentDeadline: deadline,
          startDate: input.startDate ? new Date(input.startDate) : new Date(),
          version: { increment: 1 },
        },
      });
      for (const a of input.assignees) {
        await tx.taskAssignment.create({
          data: {
            id: newId(),
            taskId,
            employeeId: a.employeeId,
            contributionShare: a.share.toFixed(4),
            allocatedHours: a.allocatedHours ?? null,
          },
        });
      }
      await logActivity(tx, taskId, user.employeeId, "assigned");
    },
  );
  try {
    const { emitToEmployeeUser } = await import("@/services/notification/emit");
    for (const a of input.assignees) {
      await emitToEmployeeUser(a.employeeId, {
        type: "task.assigned",
        title: `Assigned: ${task.title}`,
        link: `/tasks/${taskId}`,
        dedupeKey: `task.assigned:${taskId}:${a.employeeId}`,
      });
    }
  } catch {
    /* non-fatal */
  }
  return requireTask(user, taskId);
}

export async function startWork(user: AuthUser, taskId: string, expectedVersion: number) {
  const task = await requireTask(user, taskId);
  if (task.status !== "assigned") {
    throw new AppError("INVALID_STATUS", "Only assigned tasks can be started", 400);
  }
  const isAssignee = task.assignments.some((a) => a.employeeId === user.employeeId);
  if (!isAssignee) throw forbidden();
  if (task.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Task was updated by someone else", 409);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "task.start_work",
      entityType: "Task",
      entityId: taskId,
      before: { status: "assigned" },
      after: { status: "in_progress", bridge: true },
    },
    async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: { status: "in_progress", version: { increment: 1 } },
      });
      await logActivity(tx, taskId, user.employeeId, "started_work", {
        bridge: "phase2_manual",
      });
    },
  );
  return requireTask(user, taskId);
}

export async function holdTask(
  user: AuthUser,
  taskId: string,
  reason: string,
  expectedVersion: number,
) {
  const task = await requireTask(user, taskId);
  if (!canTransitionTask(task.status, "on_hold")) {
    throw new AppError("INVALID_TRANSITION", `Cannot hold from ${task.status}`, 400);
  }
  const isAssignee = task.assignments.some((a) => a.employeeId === user.employeeId);
  if (
    !isAssignee &&
    !can(user, "task:update", { departmentId: task.departmentId })
  ) {
    throw forbidden();
  }
  if (task.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Task was updated by someone else", 409);
  }

  const openTimer = await prisma.timerSession.findFirst({
    where: {
      taskId,
      status: { in: ["running", "paused"] },
      activeSlot: 1,
    },
  });
  if (openTimer) {
    throw new AppError(
      "TIMER_RUNNING",
      "Stop the running timer on this task before placing it on hold",
      409,
    );
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "task.hold",
      entityType: "Task",
      entityId: taskId,
      before: { status: task.status },
      after: { status: "on_hold", reason },
    },
    async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          status: "on_hold",
          holdReason: reason.trim(),
          statusBeforeHold: task.status,
          version: { increment: 1 },
        },
      });
      await logActivity(tx, taskId, user.employeeId, "held", { reason });
    },
  );
  return requireTask(user, taskId);
}

export async function resumeTask(user: AuthUser, taskId: string, expectedVersion: number) {
  const task = await requireTask(user, taskId);
  if (task.status !== "on_hold") {
    throw new AppError("INVALID_STATUS", "Task is not on hold", 400);
  }
  const resumeTo = task.statusBeforeHold === "in_progress" ? "in_progress" : "assigned";
  if (!canTransitionTask("on_hold", resumeTo)) {
    throw new AppError("INVALID_TRANSITION", "Cannot resume", 400);
  }
  const isAssignee = task.assignments.some((a) => a.employeeId === user.employeeId);
  if (
    !isAssignee &&
    !can(user, "task:update", { departmentId: task.departmentId })
  ) {
    throw forbidden();
  }
  if (task.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Task was updated by someone else", 409);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "task.resume",
      entityType: "Task",
      entityId: taskId,
      before: { status: "on_hold" },
      after: { status: resumeTo },
    },
    async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          status: resumeTo,
          holdReason: null,
          statusBeforeHold: null,
          version: { increment: 1 },
        },
      });
      await logActivity(tx, taskId, user.employeeId, "resumed");
    },
  );
  return requireTask(user, taskId);
}

export async function cancelTask(
  user: AuthUser,
  taskId: string,
  reason: string,
  expectedVersion: number,
) {
  const task = await requireTask(user, taskId);
  if (!canTransitionTask(task.status, "cancelled")) {
    throw new AppError("INVALID_TRANSITION", `Cannot cancel from ${task.status}`, 400);
  }
  if (!can(user, "task:cancel", { departmentId: task.departmentId })) throw forbidden();
  if (task.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Task was updated by someone else", 409);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "task.cancel",
      entityType: "Task",
      entityId: taskId,
      before: { status: task.status },
      after: { status: "cancelled", reason },
    },
    async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          status: "cancelled",
          holdReason: reason.trim(),
          version: { increment: 1 },
        },
      });
      await logActivity(tx, taskId, user.employeeId, "cancelled", { reason });
    },
  );
  return requireTask(user, taskId);
}

export async function rejectDeferredTransition(to: string): Promise<never> {
  if (isDeferredTaskTransition(to)) {
    throw new AppError(
      "PHASE_DEFERRED",
      `Transition to ${to} requires evidence/review (Phase 3+)`,
      400,
    );
  }
  throw new AppError("INVALID_TRANSITION", `Unknown transition ${to}`, 400);
}

export async function addChecklistItem(
  user: AuthUser,
  taskId: string,
  label: string,
  isMandatory = false,
) {
  const task = await requireTask(user, taskId);
  if (!can(user, "task:update", {
    departmentId: task.departmentId,
    isAssignee: task.assignments.some((a) => a.employeeId === user.employeeId),
    creatorEmployeeId: task.creatorId,
  })) {
    throw forbidden();
  }
  await prisma.taskChecklistItem.create({
    data: {
      id: newId(),
      taskId,
      label: label.trim(),
      isMandatory,
      sortOrder: task.checklistItems.length,
    },
  });
  return requireTask(user, taskId);
}

export async function toggleChecklistItem(user: AuthUser, taskId: string, itemId: string) {
  const task = await requireTask(user, taskId);
  if (!can(user, "task:update", {
    departmentId: task.departmentId,
    isAssignee: task.assignments.some((a) => a.employeeId === user.employeeId),
    creatorEmployeeId: task.creatorId,
  })) {
    throw forbidden();
  }
  const item = task.checklistItems.find((i) => i.id === itemId);
  if (!item) throw notFound();
  await prisma.taskChecklistItem.update({
    where: { id: itemId },
    data: { isDone: !item.isDone },
  });
  return requireTask(user, taskId);
}

export async function addSubtask(user: AuthUser, taskId: string, title: string) {
  const task = await requireTask(user, taskId);
  if (!can(user, "task:update", {
    departmentId: task.departmentId,
    isAssignee: task.assignments.some((a) => a.employeeId === user.employeeId),
    creatorEmployeeId: task.creatorId,
  })) {
    throw forbidden();
  }
  await prisma.subtask.create({
    data: {
      id: newId(),
      taskId,
      title: title.trim(),
      sortOrder: task.subtasks.length,
    },
  });
  return requireTask(user, taskId);
}

export async function toggleSubtask(user: AuthUser, taskId: string, subtaskId: string) {
  const task = await requireTask(user, taskId);
  if (!can(user, "task:update", {
    departmentId: task.departmentId,
    isAssignee: task.assignments.some((a) => a.employeeId === user.employeeId),
    creatorEmployeeId: task.creatorId,
  })) {
    throw forbidden();
  }
  const item = task.subtasks.find((i) => i.id === subtaskId);
  if (!item) throw notFound();
  await prisma.subtask.update({
    where: { id: subtaskId },
    data: { isDone: !item.isDone },
  });
  return requireTask(user, taskId);
}

export async function addComment(user: AuthUser, taskId: string, body: string) {
  const task = await requireTask(user, taskId);
  if (!can(user, "task:comment", {
    departmentId: task.departmentId,
    isAssignee: task.assignments.some((a) => a.employeeId === user.employeeId),
    creatorEmployeeId: task.creatorId,
  })) {
    throw forbidden();
  }
  if (!user.employeeId) {
    throw new AppError("NO_EMPLOYEE", "Employee profile required", 400);
  }
  await prisma.taskComment.create({
    data: {
      id: newId(),
      taskId,
      authorId: user.employeeId,
      body: body.trim(),
    },
  });
  return requireTask(user, taskId);
}

export async function addDependency(
  user: AuthUser,
  taskId: string,
  dependsOnTaskId: string,
) {
  const task = await requireTask(user, taskId);
  if (!can(user, "task:update", { departmentId: task.departmentId })) throw forbidden();
  if (taskId === dependsOnTaskId) {
    throw new AppError("DEPENDENCY_CYCLE", "A task cannot depend on itself", 400);
  }
  const other = await prisma.task.findFirst({ where: { id: dependsOnTaskId, deletedAt: null } });
  if (!other) throw new AppError("INVALID_DEPENDENCY", "Dependency task not found", 400);

  const edges = await prisma.taskDependency.findMany();
  const map = new Map<string, string[]>();
  for (const e of edges) {
    const list = map.get(e.taskId) ?? [];
    list.push(e.dependsOnTaskId);
    map.set(e.taskId, list);
  }
  if (wouldCreateCycle(map, taskId, dependsOnTaskId)) {
    throw new AppError("DEPENDENCY_CYCLE", "That dependency would create a cycle", 400);
  }

  await prisma.taskDependency.create({
    data: { taskId, dependsOnTaskId },
  });
  return requireTask(user, taskId);
}

export async function requestDeadlineRevision(
  user: AuthUser,
  taskId: string,
  input: {
    newDeadline: string;
    reasonCategory: string;
    reason: string;
    employeeCaused?: boolean;
    autoApprove?: boolean;
  },
) {
  const task = await requireTask(user, taskId);
  if (!task.currentDeadline || !task.originalDeadline) {
    throw new AppError("NO_DEADLINE", "Task has no deadline to revise", 400);
  }
  const isAssignee = task.assignments.some((a) => a.employeeId === user.employeeId);
  if (
    !can(user, "deadline_revision:request", {
      departmentId: task.departmentId,
      isAssignee,
      creatorEmployeeId: task.creatorId,
    })
  ) {
    throw forbidden();
  }
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee profile required", 400);

  const auto =
    Boolean(input.autoApprove) &&
    can(user, "deadline_revision:approve", { departmentId: task.departmentId });

  const id = newId();
  const newValue = new Date(input.newDeadline);

  await withAudit(
    {
      actorUserId: user.id,
      action: auto ? "task.deadline_revision_direct" : "task.deadline_revision_request",
      entityType: "Task",
      entityId: taskId,
      after: { newValue: input.newDeadline, auto },
    },
    async (tx) => {
      await tx.taskDeadlineRevision.create({
        data: {
          id,
          taskId,
          originalValue: task.originalDeadline!,
          previousValue: task.currentDeadline!,
          newValue,
          reasonCategory: input.reasonCategory,
          employeeCaused: input.employeeCaused ?? false,
          reason: input.reason.trim(),
          requestedById: user.employeeId!,
          approvedById: auto ? user.employeeId : null,
          status: auto ? "approved" : "requested",
        },
      });
      if (auto) {
        await tx.task.update({
          where: { id: taskId },
          data: { currentDeadline: newValue, version: { increment: 1 } },
        });
      }
      await logActivity(tx, taskId, user.employeeId, auto ? "deadline_changed" : "deadline_requested");
    },
  );
  return requireTask(user, taskId);
}

export async function approveDeadlineRevision(
  user: AuthUser,
  taskId: string,
  revisionId: string,
) {
  const task = await requireTask(user, taskId);
  if (!can(user, "deadline_revision:approve", { departmentId: task.departmentId })) {
    throw forbidden();
  }
  const rev = await prisma.taskDeadlineRevision.findFirst({
    where: { id: revisionId, taskId, status: "requested" },
  });
  if (!rev) throw notFound();
  if (user.employeeId && rev.requestedById === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "You cannot approve your own revision", 403);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "task.deadline_revision_approve",
      entityType: "Task",
      entityId: taskId,
      after: { revisionId },
    },
    async (tx) => {
      await tx.taskDeadlineRevision.update({
        where: { id: revisionId },
        data: { status: "approved", approvedById: user.employeeId },
      });
      await tx.task.update({
        where: { id: taskId },
        data: { currentDeadline: rev.newValue, version: { increment: 1 } },
      });
      await logActivity(tx, taskId, user.employeeId, "deadline_approved");
    },
  );
  return requireTask(user, taskId);
}

export async function rejectProposal(
  user: AuthUser,
  taskId: string,
  reason: string,
  expectedVersion: number,
) {
  const task = await requireTask(user, taskId);
  if (task.status !== "pending_approval") {
    throw new AppError("INVALID_STATUS", "Task is not pending approval", 400);
  }
  if (!can(user, "task:approve_proposal", { departmentId: task.departmentId })) {
    throw forbidden();
  }
  if (user.employeeId && task.creatorId === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "You cannot reject your own proposal", 403);
  }
  if (task.version !== expectedVersion) {
    throw new AppError("VERSION_CONFLICT", "Task was updated by someone else", 409);
  }
  const trimmed = reason.trim();
  if (trimmed.length < 3) {
    throw new AppError("INVALID_REASON", "Rejection reason is required", 400);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "task.reject_proposal",
      entityType: "Task",
      entityId: taskId,
      before: { status: task.status },
      after: { status: "cancelled", reason: trimmed },
    },
    async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          status: "cancelled",
          isProposal: false,
          holdReason: trimmed,
          version: { increment: 1 },
        },
      });
      await logActivity(tx, taskId, user.employeeId, "proposal_rejected", { reason: trimmed });
    },
  );
  return requireTask(user, taskId);
}

export async function requestEstimateRevision(
  user: AuthUser,
  taskId: string,
  input: {
    newEstimateHours: string;
    reasonCategory: string;
    reason: string;
    employeeCaused?: boolean;
    autoApprove?: boolean;
  },
) {
  const task = await requireTask(user, taskId);
  if (!task.currentEstimateHours || !task.originalEstimateHours) {
    throw new AppError("NO_ESTIMATE", "Task has no estimate to revise", 400);
  }
  const isAssignee = task.assignments.some((a) => a.employeeId === user.employeeId);
  if (
    !can(user, "estimate_revision:request", {
      departmentId: task.departmentId,
      isAssignee,
      creatorEmployeeId: task.creatorId,
    })
  ) {
    throw forbidden();
  }
  if (!user.employeeId) throw new AppError("NO_EMPLOYEE", "Employee profile required", 400);

  const auto =
    Boolean(input.autoApprove) &&
    can(user, "estimate_revision:approve", { departmentId: task.departmentId });

  const id = newId();
  const newValue = input.newEstimateHours;

  await withAudit(
    {
      actorUserId: user.id,
      action: auto ? "task.estimate_revision_direct" : "task.estimate_revision_request",
      entityType: "Task",
      entityId: taskId,
      after: { newValue, auto },
    },
    async (tx) => {
      await tx.taskEstimateRevision.create({
        data: {
          id,
          taskId,
          originalValue: task.originalEstimateHours!,
          previousValue: task.currentEstimateHours!,
          newValue,
          reasonCategory: input.reasonCategory,
          employeeCaused: input.employeeCaused ?? false,
          reason: input.reason.trim(),
          requestedById: user.employeeId!,
          approvedById: auto ? user.employeeId : null,
          status: auto ? "approved" : "requested",
        },
      });
      if (auto) {
        await tx.task.update({
          where: { id: taskId },
          data: { currentEstimateHours: newValue, version: { increment: 1 } },
        });
      }
      await logActivity(tx, taskId, user.employeeId, auto ? "estimate_changed" : "estimate_requested");
    },
  );
  return requireTask(user, taskId);
}

export async function approveEstimateRevision(
  user: AuthUser,
  taskId: string,
  revisionId: string,
) {
  const task = await requireTask(user, taskId);
  if (!can(user, "estimate_revision:approve", { departmentId: task.departmentId })) {
    throw forbidden();
  }
  const rev = await prisma.taskEstimateRevision.findFirst({
    where: { id: revisionId, taskId, status: "requested" },
  });
  if (!rev) throw notFound();
  if (user.employeeId && rev.requestedById === user.employeeId) {
    throw new AppError("SELF_APPROVAL", "You cannot approve your own revision", 403);
  }

  await withAudit(
    {
      actorUserId: user.id,
      action: "task.estimate_revision_approve",
      entityType: "Task",
      entityId: taskId,
      after: { revisionId },
    },
    async (tx) => {
      await tx.taskEstimateRevision.update({
        where: { id: revisionId },
        data: { status: "approved", approvedById: user.employeeId },
      });
      await tx.task.update({
        where: { id: taskId },
        data: { currentEstimateHours: rev.newValue, version: { increment: 1 } },
      });
      await logActivity(tx, taskId, user.employeeId, "estimate_approved");
    },
  );
  return requireTask(user, taskId);
}

export async function attachFileToTask(
  user: AuthUser,
  taskId: string,
  input: {
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    sha256: string;
    storageKey: string;
  },
) {
  const task = await requireTask(user, taskId);
  if (
    !can(user, "task:update", {
      departmentId: task.departmentId,
      isAssignee: task.assignments.some((a) => a.employeeId === user.employeeId),
      creatorEmployeeId: task.creatorId,
    }) &&
    !can(user, "task:comment", {
      departmentId: task.departmentId,
      isAssignee: task.assignments.some((a) => a.employeeId === user.employeeId),
    })
  ) {
    throw forbidden();
  }

  const fileId = newId();
  const attachmentId = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "task.attach",
      entityType: "Task",
      entityId: taskId,
      after: { originalName: input.originalName },
    },
    async (tx) => {
      await tx.fileAsset.create({
        data: {
          id: fileId,
          storageKey: input.storageKey,
          originalName: input.originalName,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          sha256: input.sha256,
          ownerType: "Task",
          ownerId: taskId,
          uploadedById: user.id,
        },
      });
      await tx.taskAttachment.create({
        data: { id: attachmentId, taskId, fileAssetId: fileId },
      });
      await logActivity(tx, taskId, user.employeeId, "attachment_added", {
        name: input.originalName,
      });
    },
  );
  return requireTask(user, taskId);
}

export async function setTaskRecurrence(
  user: AuthUser,
  taskId: string,
  input: { frequency: "weekly" | "monthly"; intervalCount?: number; nextRunAt: string },
) {
  const task = await requireTask(user, taskId);
  if (
    !can(user, "task:update", {
      departmentId: task.departmentId,
      creatorEmployeeId: task.creatorId,
      isAssignee: task.assignments.some((a) => a.employeeId === user.employeeId),
    })
  ) {
    throw forbidden();
  }

  const id = newId();
  await withAudit(
    {
      actorUserId: user.id,
      action: "task.recurrence_set",
      entityType: "Task",
      entityId: taskId,
      after: input,
    },
    async (tx) => {
      await tx.taskRecurrence.upsert({
        where: { taskId },
        create: {
          id,
          taskId,
          frequency: input.frequency,
          intervalCount: input.intervalCount ?? 1,
          nextRunAt: new Date(input.nextRunAt),
          isActive: true,
        },
        update: {
          frequency: input.frequency,
          intervalCount: input.intervalCount ?? 1,
          nextRunAt: new Date(input.nextRunAt),
          isActive: true,
        },
      });
      const day = new Date(input.nextRunAt).toISOString().slice(0, 10);
      try {
        await tx.job.create({
          data: {
            id: newId(),
            type: "task_recurrence_spawn",
            payload: { taskId },
            status: "pending",
            runAt: new Date(input.nextRunAt),
            dedupeKey: `task_recurrence:${taskId}:${day}`,
          },
        });
      } catch {
        /* dedupe */
      }
      await logActivity(tx, taskId, user.employeeId, "recurrence_set", input);
    },
  );
  return requireTask(user, taskId);
}

export async function listMyDayTasks(user: AuthUser) {
  if (!user.employeeId) return [];
  const rows = await listTasks(user, { mine: true });
  return rows.filter((t) => t.status === "assigned" || t.status === "in_progress");
}

export type { TaskWithRels };
