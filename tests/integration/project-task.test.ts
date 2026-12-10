import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/permissions/can";
import {
  createProject,
  transitionProject,
} from "@/services/project/crud";
import {
  assignTask,
  createTask,
  holdTask,
  requestDeadlineRevision,
  startWork,
} from "@/services/task/crud";
import { newId } from "@/lib/id";

describe("project + task flows", () => {
  let management: AuthUser;
  let assignee: AuthUser;
  let departmentId: string;
  let categoryId: string;
  let complexityId: string;
  let employeeId: string;
  let createdProjectId: string | null = null;
  let createdTaskId: string | null = null;

  beforeAll(async () => {
    const anita = await prisma.user.findUniqueOrThrow({
      where: { email: "anita@aarambhgrow.local" },
    });
    management = {
      id: anita.id,
      roleKey: "management",
      employeeId: anita.employeeId,
      ledDepartmentIds: [],
    };
    const rohan = await prisma.user.findUniqueOrThrow({
      where: { email: "rohan@aarambhgrow.local" },
    });
    assignee = {
      id: rohan.id,
      roleKey: "employee",
      employeeId: rohan.employeeId,
      ledDepartmentIds: [],
    };
    employeeId = rohan.employeeId!;
    const dept = await prisma.department.findFirstOrThrow({ where: { code: "WEB" } });
    departmentId = dept.id;
    const cat = await prisma.taskCategory.findFirstOrThrow({
      where: { departmentId, deletedAt: null },
    });
    categoryId = cat.id;
    const cx = await prisma.complexityLevel.findFirstOrThrow({ where: { key: "M" } });
    complexityId = cx.id;
  });

  afterAll(async () => {
    if (createdTaskId) {
      await prisma.taskActivity.deleteMany({ where: { taskId: createdTaskId } });
      await prisma.taskAssignment.deleteMany({ where: { taskId: createdTaskId } });
      await prisma.taskChecklistItem.deleteMany({ where: { taskId: createdTaskId } });
      await prisma.taskDeadlineRevision.deleteMany({ where: { taskId: createdTaskId } });
      await prisma.task.delete({ where: { id: createdTaskId } }).catch(() => undefined);
    }
    if (createdProjectId) {
      await prisma.projectMember.deleteMany({ where: { projectId: createdProjectId } });
      await prisma.project.delete({ where: { id: createdProjectId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("creates a project and transitions to active", async () => {
    const project = await createProject(management, {
      name: `Phase2 Test ${newId().slice(-6)}`,
      type: "internal",
      departmentId,
      ownerId: management.employeeId!,
    });
    createdProjectId = project.id;
    expect(project.status).toBe("planning");
    const active = await transitionProject(management, project.id, "active", project.version);
    expect(active.status).toBe("active");
  });

  it("creates, assigns, starts, holds a task and audits", async () => {
    const task = await createTask(management, {
      title: `Integration task ${newId().slice(-6)}`,
      departmentId,
      categoryId,
      projectId: createdProjectId ?? undefined,
    });
    createdTaskId = task.id;
    expect(task.status).toBe("new");

    const assigned = await assignTask(management, task.id, {
      complexityLevelId: complexityId,
      estimateHours: "4.00",
      deadline: "2026-12-20T18:00:00.000Z",
      expectedVersion: task.version,
      assignees: [{ employeeId, share: 1 }],
    });
    expect(assigned.status).toBe("assigned");

    const started = await startWork(assignee, assigned.id, assigned.version);
    expect(started.status).toBe("in_progress");

    const held = await holdTask(assignee, started.id, "Waiting on design", started.version);
    expect(held.status).toBe("on_hold");

    const audit = await prisma.auditLog.findFirst({
      where: { entityId: task.id, action: "task.start_work" },
    });
    expect(audit).not.toBeNull();
  });

  it("rejects stale version on assign", async () => {
    const task = await createTask(management, {
      title: `Conflict ${newId().slice(-6)}`,
      departmentId,
      categoryId,
    });
    createdTaskId = task.id;
    await expect(
      assignTask(management, task.id, {
        complexityLevelId: complexityId,
        estimateHours: "2.00",
        deadline: "2026-12-21T18:00:00.000Z",
        expectedVersion: task.version - 1,
        assignees: [{ employeeId, share: 1 }],
      }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("requests a deadline revision with auto-approve", async () => {
    const task = await createTask(management, {
      title: `Deadline ${newId().slice(-6)}`,
      departmentId,
      categoryId,
    });
    createdTaskId = task.id;
    const assigned = await assignTask(management, task.id, {
      complexityLevelId: complexityId,
      estimateHours: "3.00",
      deadline: "2026-12-10T18:00:00.000Z",
      expectedVersion: task.version,
      assignees: [{ employeeId, share: 1 }],
    });
    const revised = await requestDeadlineRevision(management, assigned.id, {
      newDeadline: "2026-12-25T18:00:00.000Z",
      reasonCategory: "management",
      reason: "Scope change",
      autoApprove: true,
    });
    expect(revised.currentDeadline?.toISOString()).toContain("2026-12-25");
    const rev = await prisma.taskDeadlineRevision.findFirst({
      where: { taskId: assigned.id, status: "approved" },
    });
    expect(rev).not.toBeNull();
  });
});
