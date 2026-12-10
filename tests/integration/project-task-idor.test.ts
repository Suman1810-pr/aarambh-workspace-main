import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/permissions/can";
import { getProject, createProject } from "@/services/project/crud";
import { createTask, getTask } from "@/services/task/crud";
import { AppError } from "@/lib/errors";
import { newId } from "@/lib/id";

describe("project/task IDOR", () => {
  let management: AuthUser;
  let outsider: AuthUser;
  let departmentId: string;
  let mktDepartmentId: string;
  let categoryId: string;
  let projectId: string | null = null;
  let taskId: string | null = null;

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

    // Marketing employee with no WEB project membership
    const sahil = await prisma.employee.findFirst({
      where: { email: "sahil@aarambhgrow.local", deletedAt: null },
      include: { user: true },
    });
    if (!sahil?.user) {
      // Fallback: create a disposable outsider user in MKT without project access
      const mkt = await prisma.department.findFirstOrThrow({ where: { code: "MKT" } });
      const role = await prisma.role.findUniqueOrThrow({ where: { key: "employee" } });
      const empId = newId();
      const userId = newId();
      const des =
        (await prisma.designation.findFirst({ where: { departmentId: mkt.id } })) ??
        (await prisma.designation.create({
          data: { id: newId(), departmentId: mkt.id, name: "IDOR Temp" },
        }));
      await prisma.employee.create({
        data: {
          id: empId,
          employeeCode: `IDOR-${newId().slice(-4)}`,
          fullName: "IDOR Outsider",
          email: `idor-${newId().slice(-6)}@aarambhgrow.local`,
          joiningDate: new Date("2024-01-01"),
          departmentId: mkt.id,
          designationId: des.id,
          status: "active",
        },
      });
      await prisma.user.create({
        data: {
          id: userId,
          email: `idor-user-${newId().slice(-6)}@aarambhgrow.local`,
          passwordHash: "x",
          roleId: role.id,
          employeeId: empId,
          status: "active",
        },
      });
      outsider = {
        id: userId,
        roleKey: "employee",
        employeeId: empId,
        ledDepartmentIds: [],
      };
      mktDepartmentId = mkt.id;
    } else {
      outsider = {
        id: sahil.user.id,
        roleKey: "employee",
        employeeId: sahil.id,
        ledDepartmentIds: [],
      };
      mktDepartmentId = sahil.departmentId;
    }

    const dept = await prisma.department.findFirstOrThrow({ where: { code: "WEB" } });
    departmentId = dept.id;
    const cat = await prisma.taskCategory.findFirstOrThrow({
      where: { departmentId, deletedAt: null },
    });
    categoryId = cat.id;

    const project = await createProject(management, {
      name: `IDOR Project ${newId().slice(-6)}`,
      type: "internal",
      departmentId,
      ownerId: management.employeeId!,
    });
    projectId = project.id;
    const task = await createTask(management, {
      title: `IDOR Task ${newId().slice(-6)}`,
      departmentId,
      categoryId,
      projectId: project.id,
    });
    taskId = task.id;
  });

  afterAll(async () => {
    if (taskId) {
      await prisma.taskActivity.deleteMany({ where: { taskId } });
      await prisma.task.delete({ where: { id: taskId } }).catch(() => undefined);
    }
    if (projectId) {
      await prisma.projectMember.deleteMany({ where: { projectId } });
      await prisma.project.delete({ where: { id: projectId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("outsider cannot get WEB project (NOT_FOUND)", async () => {
    expect(projectId).toBeTruthy();
    await expect(getProject(outsider, projectId!)).rejects.toMatchObject({
      code: "NOT_FOUND",
    } satisfies Partial<AppError>);
  });

  it("outsider cannot get WEB task (NOT_FOUND)", async () => {
    expect(taskId).toBeTruthy();
    await expect(getTask(outsider, taskId!)).rejects.toMatchObject({
      code: "NOT_FOUND",
    } satisfies Partial<AppError>);
  });

  it("management can still get own project and task", async () => {
    const p = await getProject(management, projectId!);
    expect(p.id).toBe(projectId);
    const t = await getTask(management, taskId!);
    expect(t.id).toBe(taskId);
  });

  it("outsider department is marketing (scope isolation sanity)", () => {
    expect(mktDepartmentId).not.toBe(departmentId);
  });
});
