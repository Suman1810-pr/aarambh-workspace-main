import { prisma } from "@/lib/prisma";
import { can, type AuthUser } from "@/lib/permissions/can";
import { forbidden } from "@/lib/errors";
import { isProductiveCategory } from "@/lib/time/categories";
import { getExpectedDailyHours } from "@/services/timesheet/actual-hours";
import { COMPANY_TZ, weekStartMonday } from "@/lib/time/segments";

export type TimeReportFilters = {
  from: Date;
  to: Date;
  employeeId?: string;
  projectId?: string;
  taskId?: string;
  grain?: "daily" | "weekly" | "monthly";
};

function assertReportAccess(user: AuthUser) {
  if (!can(user, "metrics:operational") && !can(user, "timesheet:read")) {
    throw forbidden();
  }
}

export async function getTimeHoursReport(user: AuthUser, filters: TimeReportFilters) {
  assertReportAccess(user);

  const employeeWhere =
    user.roleKey === "employee"
      ? { employeeId: user.employeeId! }
      : user.roleKey === "team_leader"
        ? filters.employeeId
          ? { employeeId: filters.employeeId, employee: { departmentId: { in: user.ledDepartmentIds } } }
          : { employee: { departmentId: { in: user.ledDepartmentIds } } }
        : filters.employeeId
          ? { employeeId: filters.employeeId }
          : {};

  const entries = await prisma.timesheetEntry.findMany({
    where: {
      ...employeeWhere,
      workDate: { gte: filters.from, lte: filters.to },
      ...(filters.taskId ? { taskId: filters.taskId } : {}),
      ...(filters.projectId
        ? { task: { projectId: filters.projectId } }
        : {}),
    },
    include: {
      timeCategory: true,
      task: { include: { project: true } },
      timesheet: true,
      employee: true,
    },
    orderBy: [{ workDate: "asc" }, { startAt: "asc" }],
  });

  const grain = filters.grain ?? "daily";
  const buckets = new Map<
    string,
    {
      key: string;
      hours: number;
      productive: number;
      nonTask: number;
      manual: number;
      timer: number;
      estimated: number;
      actualOnTasks: number;
    }
  >();

  function bucketKey(d: Date) {
    if (grain === "monthly") return d.toISOString().slice(0, 7);
    if (grain === "weekly") {
      return weekStartMonday(d, COMPANY_TZ).toISOString().slice(0, 10);
    }
    return d.toISOString().slice(0, 10);
  }

  for (const e of entries) {
    const key = bucketKey(e.workDate);
    let b = buckets.get(key);
    if (!b) {
      b = {
        key,
        hours: 0,
        productive: 0,
        nonTask: 0,
        manual: 0,
        timer: 0,
        estimated: 0,
        actualOnTasks: 0,
      };
      buckets.set(key, b);
    }
    const h = Number(e.durationHours);
    b.hours += h;
    if (isProductiveCategory(e.timeCategory)) b.productive += h;
    if (!e.taskId) b.nonTask += h;
    if (e.source === "manual") b.manual += h;
    else b.timer += h;
    if (e.task) {
      b.actualOnTasks += h;
      b.estimated += Number(e.task.currentEstimateHours ?? e.task.originalEstimateHours ?? 0);
    }
  }

  const sheets = await prisma.timesheet.findMany({
    where: {
      ...employeeWhere,
      weekStart: { gte: filters.from, lte: filters.to },
    },
    select: { status: true },
  });
  const compliance = {
    draft: 0,
    submitted: 0,
    approved: 0,
    rejected: 0,
    correction_requested: 0,
  };
  for (const s of sheets) {
    const k = s.status as keyof typeof compliance;
    if (k in compliance) compliance[k] += 1;
  }

  const expectedDaily = await getExpectedDailyHours();
  const dayCount = Math.max(
    1,
    Math.ceil((filters.to.getTime() - filters.from.getTime()) / 86_400_000) + 1,
  );
  const expectedTotal = expectedDaily * dayCount;
  const productiveTotal = [...buckets.values()].reduce((s, b) => s + b.productive, 0);

  return {
    rows: [...buckets.values()],
    compliance,
    unallocated: Math.max(0, expectedTotal - productiveTotal),
    expectedDaily,
    entryCount: entries.length,
  };
}
