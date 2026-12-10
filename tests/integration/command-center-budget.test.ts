import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { getCommandCenter } from "@/services/dashboard/command-center";
import type { AuthUser } from "@/lib/permissions/can";

async function authFor(email: string): Promise<AuthUser> {
  const u = await prisma.user.findFirst({
    where: { email },
    include: { role: true },
  });
  if (!u) throw new Error(`missing ${email}`);
  const leads = u.employeeId
    ? await prisma.departmentLead.findMany({
        where: { employeeId: u.employeeId, effectiveTo: null },
        select: { departmentId: true },
      })
    : [];
  return {
    id: u.id,
    roleKey: u.role.key as AuthUser["roleKey"],
    employeeId: u.employeeId,
    ledDepartmentIds: leads.map((l) => l.departmentId),
  };
}

describe("command center query budget", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("loads with batched queries (no per-employee N+1 loop)", async () => {
    const mgmt = await authFor("anita@aarambhgrow.local");
    const empCount = await prisma.employee.count({
      where: { status: "active", deletedAt: null },
    });
    expect(empCount).toBeGreaterThanOrEqual(10);

    let findMany = 0;
    let groupBy = 0;
    let count = 0;
    const findManyOrig = prisma.employee.findMany.bind(prisma.employee);
    const groupByOrig = prisma.timesheetEntry.groupBy.bind(prisma.timesheetEntry);
    const countOrig = prisma.task.count.bind(prisma.task);

    vi.spyOn(prisma.employee, "findMany").mockImplementation(async (...args) => {
      findMany += 1;
      return findManyOrig(...args);
    });
    vi.spyOn(prisma.timesheetEntry, "groupBy").mockImplementation(async (...args) => {
      groupBy += 1;
      return groupByOrig(...args as never);
    });
    vi.spyOn(prisma.task, "count").mockImplementation(async (...args) => {
      count += 1;
      return countOrig(...args);
    });

    const data = await getCommandCenter(mgmt, {
      from: new Date(Date.UTC(2024, 0, 1)),
      to: new Date(),
    });

    expect(data.workload.length).toBeGreaterThan(0);
    // Employees loaded once (batched), hours via groupBy once — not empCount queries
    expect(findMany).toBeLessThanOrEqual(3);
    expect(groupBy).toBeLessThanOrEqual(2);
    expect(findMany + groupBy + count).toBeLessThan(empCount);
    expect(data.queryBudgetNote).toContain("batched");
  });
});
