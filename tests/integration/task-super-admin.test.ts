import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTask, getTask, listTasks } from "@/services/task/crud";
import { hashPassword } from "@/lib/auth/password";
import { newId } from "@/lib/id";
import type { AuthUser } from "@/lib/permissions/can";

describe("super_admin task creation without employee profile", () => {
  const stamp = newId().slice(-8).toLowerCase();
  let superAdminUserId: string;
  let superAdmin: AuthUser;
  let deptId: string;
  let categoryId: string;
  const createdTaskIds: string[] = [];

  beforeAll(async () => {
    const role = await prisma.role.findUniqueOrThrow({ where: { key: "super_admin" } });
    const dept = await prisma.department.findFirstOrThrow({ where: { deletedAt: null } });
    let cat = await prisma.taskCategory.findFirst({ where: { deletedAt: null } });
    if (!cat) {
      cat = await prisma.taskCategory.create({
        data: { id: newId(), departmentId: dept.id, name: `TestCat-${stamp}` },
      });
    }
    deptId = dept.id;
    categoryId = cat.id;

    superAdminUserId = newId();
    await prisma.user.create({
      data: {
        id: superAdminUserId,
        email: `sa.task.${stamp}@aarambhgrow.local`,
        passwordHash: await hashPassword("TempPass!123"),
        roleId: role.id,
        employeeId: null,
        status: "active",
      },
    });

    superAdmin = {
      id: superAdminUserId,
      roleKey: "super_admin",
      employeeId: null,
      ledDepartmentIds: [],
    };
  });

  afterAll(async () => {
    if (createdTaskIds.length) {
      await prisma.taskActivity.deleteMany({ where: { taskId: { in: createdTaskIds } } });
      await prisma.auditLog.deleteMany({ where: { entityId: { in: createdTaskIds } } });
      await prisma.task.deleteMany({ where: { id: { in: createdTaskIds } } });
    }
    await prisma.user.deleteMany({ where: { id: superAdminUserId } });
    await prisma.$disconnect();
  });

  it("creates, lists (including mine=true), and retrieves a task for super_admin with employeeId=null", async () => {
    const task = await createTask(superAdmin, {
      title: `Super Admin Task ${stamp}`,
      description: "Created without employee profile",
      departmentId: deptId,
      categoryId,
      priority: "high",
    });
    createdTaskIds.push(task.id);

    expect(task.creatorId).toBeNull();
    expect(task.createdByUserId).toBe(superAdminUserId);
    expect(task.status).toBe("new");

    const allTasks = await listTasks(superAdmin);
    expect(allTasks.some((t) => t.id === task.id)).toBe(true);

    const mineTasks = await listTasks(superAdmin, { mine: true });
    expect(mineTasks.some((t) => t.id === task.id)).toBe(true);

    const fetched = await getTask(superAdmin, task.id);
    expect(fetched.id).toBe(task.id);
    expect(fetched.createdByUser?.id).toBe(superAdminUserId);
  });
});
