import { prisma } from "@/lib/prisma";
import { can, type AuthUser } from "@/lib/permissions/can";
import { forbidden } from "@/lib/errors";
import { computeProjectHealth } from "@/lib/work/project-health";
import { getExpectedDailyHours } from "@/services/timesheet/actual-hours";
import { COMPANY_TZ, weekStartMonday } from "@/lib/time/segments";

export type CommandCenterFilters = {
  from: Date;
  to: Date;
  departmentId?: string;
  employeeId?: string;
  projectId?: string;
  status?: string;
};

function deptScope(user: AuthUser, departmentId?: string) {
  if (user.roleKey === "team_leader") {
    const allowed = user.ledDepartmentIds;
    if (departmentId && !allowed.includes(departmentId)) {
      return { departmentId: { in: [] as string[] } };
    }
    return {
      departmentId: departmentId
        ? departmentId
        : { in: allowed.length ? allowed : ["__none__"] },
    };
  }
  return departmentId ? { departmentId } : {};
}

function priorWindow(from: Date, to: Date) {
  const ms = to.getTime() - from.getTime();
  const priorTo = new Date(from.getTime() - 1);
  const priorFrom = new Date(priorTo.getTime() - ms);
  return { priorFrom, priorTo };
}

function sparkFromDaily(counts: Map<string, number>, from: Date, to: Date): number[] {
  const out: number[] = [];
  const cur = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
  while (cur <= end) {
    const key = cur.toISOString().slice(0, 10);
    out.push(counts.get(key) ?? 0);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out.slice(-14);
}

export async function getCommandCenter(user: AuthUser, filters: CommandCenterFilters) {
  if (!can(user, "metrics:operational")) throw forbidden();

  const scope = deptScope(user, filters.departmentId);
  const { priorFrom, priorTo } = priorWindow(filters.from, filters.to);
  const now = new Date();
  const approaching = new Date(now.getTime() + 3 * 86_400_000);

  const taskWhereBase = {
    deletedAt: null as null,
    ...scope,
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.employeeId
      ? { assignments: { some: { employeeId: filters.employeeId, unassignedAt: null } } }
      : {}),
  };

  const employeeDeptWhere =
    user.roleKey === "team_leader"
      ? {
          departmentId: {
            in: filters.departmentId
              ? user.ledDepartmentIds.includes(filters.departmentId)
                ? [filters.departmentId]
                : []
              : user.ledDepartmentIds,
          },
        }
      : filters.departmentId
        ? { departmentId: filters.departmentId }
        : {};

  // Batched queries — avoid N+1 over employees
  const [
    completedNow,
    completedPrior,
    overdueTasks,
    inReview,
    pendingTimesheets,
    pendingLeave,
    atRiskDeadlines,
    appraisalsDue,
    departments,
    employees,
    projects,
    openTasks,
    timesheetHours,
    publishedAppraisals,
    liveEvals,
  ] = await Promise.all([
    prisma.task.findMany({
      where: {
        ...taskWhereBase,
        status: "approved",
        updatedAt: { gte: filters.from, lte: filters.to },
      },
      select: { updatedAt: true },
    }),
    prisma.task.count({
      where: {
        ...taskWhereBase,
        status: "approved",
        updatedAt: { gte: priorFrom, lte: priorTo },
      },
    }),
    prisma.task.findMany({
      where: {
        ...taskWhereBase,
        status: { notIn: ["approved", "cancelled"] },
        currentDeadline: { lt: now },
      },
      select: {
        id: true,
        code: true,
        title: true,
        currentDeadline: true,
        departmentId: true,
        status: true,
      },
      take: 25,
      orderBy: { currentDeadline: "asc" },
    }),
    prisma.task.count({
      where: { ...taskWhereBase, status: "submitted_for_review" },
    }),
    prisma.timesheet.count({
      where: {
        status: "submitted",
        ...(user.roleKey === "team_leader"
          ? { employee: { departmentId: { in: user.ledDepartmentIds } } }
          : filters.departmentId
            ? { employee: { departmentId: filters.departmentId } }
            : {}),
      },
    }),
    prisma.leaveApplication.count({
      where: {
        status: "pending",
        ...(user.roleKey === "team_leader"
          ? { employee: { departmentId: { in: user.ledDepartmentIds } } }
          : filters.departmentId
            ? { employee: { departmentId: filters.departmentId } }
            : {}),
      },
    }),
    prisma.task.findMany({
      where: {
        ...taskWhereBase,
        status: { notIn: ["approved", "cancelled"] },
        currentDeadline: { gte: now, lte: approaching },
      },
      select: { id: true, code: true, title: true, currentDeadline: true, status: true },
      take: 25,
      orderBy: { currentDeadline: "asc" },
    }),
    prisma.monthlyAppraisal.count({
      where: {
        status: { in: ["draft", "calculated", "adjusted"] },
        employee: employeeDeptWhere,
      },
    }),
    prisma.department.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(user.roleKey === "team_leader"
          ? { id: { in: user.ledDepartmentIds } }
          : filters.departmentId
            ? { id: filters.departmentId }
            : {}),
      },
      select: { id: true, name: true, code: true },
    }),
    prisma.employee.findMany({
      where: {
        deletedAt: null,
        status: "active",
        ...employeeDeptWhere,
        ...(filters.employeeId ? { id: filters.employeeId } : {}),
      },
      select: {
        id: true,
        fullName: true,
        departmentId: true,
        department: { select: { name: true } },
      },
    }),
    prisma.project.findMany({
      where: {
        deletedAt: null,
        ...scope,
        ...(filters.projectId ? { id: filters.projectId } : {}),
      },
      include: {
        tasks: {
          where: { deletedAt: null },
          select: { status: true, currentDeadline: true, deletedAt: true },
        },
        department: { select: { name: true } },
      },
      take: 40,
    }),
    prisma.task.groupBy({
      by: ["departmentId", "status"],
      where: { deletedAt: null, ...scope, status: { notIn: ["cancelled"] } },
      _count: { _all: true },
    }),
    prisma.timesheetEntry.groupBy({
      by: ["employeeId"],
      where: {
        workDate: { gte: filters.from, lte: filters.to },
        employee: employeeDeptWhere,
      },
      _sum: { durationHours: true },
    }),
    prisma.monthlyAppraisal.findMany({
      where: {
        status: "published",
        periodMonth: filters.to.toISOString().slice(0, 7),
        employee: employeeDeptWhere,
      },
      include: {
        employee: { select: { id: true, fullName: true, departmentId: true } },
      },
      orderBy: { finalScore: "desc" },
      take: 20,
    }),
    can(user, "kpi:read_live")
      ? prisma.kPIEvaluation.findMany({
          where: {
            periodMonth: filters.to.toISOString().slice(0, 7),
            employee: employeeDeptWhere,
          },
          include: {
            employee: { select: { id: true, fullName: true } },
          },
          orderBy: { finalScore: "desc" },
          take: 10,
        })
      : Promise.resolve([]),
  ]);

  const completedDaily = new Map<string, number>();
  for (const t of completedNow) {
    const key = t.updatedAt.toISOString().slice(0, 10);
    completedDaily.set(key, (completedDaily.get(key) ?? 0) + 1);
  }

  const expectedDaily = await getExpectedDailyHours();
  const weekStart = weekStartMonday(now, COMPANY_TZ);
  const hoursByEmployee = new Map(
    timesheetHours.map((r) => [r.employeeId, Number(r._sum.durationHours ?? 0)]),
  );

  const deptCompare = departments.map((d) => {
    const rows = openTasks.filter((g) => g.departmentId === d.id);
    const total = rows.reduce((s, r) => s + r._count._all, 0);
    const done = rows
      .filter((r) => r.status === "approved")
      .reduce((s, r) => s + r._count._all, 0);
    return {
      id: d.id,
      name: d.name,
      code: d.code,
      open: total - done,
      completed: done,
    };
  });

  const workload = employees.map((e) => {
    const hours = hoursByEmployee.get(e.id) ?? 0;
    const days =
      Math.max(
        1,
        Math.round((filters.to.getTime() - filters.from.getTime()) / 86_400_000) + 1,
      );
    const capacity = expectedDaily * Math.min(days, 7);
    return {
      employeeId: e.id,
      name: e.fullName,
      department: e.department?.name ?? "",
      weekStart: weekStart.toISOString().slice(0, 10),
      hours,
      capacity,
      utilization: capacity > 0 ? hours / capacity : 0,
    };
  });

  const projectHealth = projects.map((p) => {
    const h = computeProjectHealth(p.tasks);
    return {
      id: p.id,
      name: p.name,
      code: p.code,
      department: p.department.name,
      ...h,
    };
  });

  const completedCount = completedNow.length;
  const deltaPct =
    completedPrior === 0
      ? completedCount > 0
        ? 100
        : 0
      : ((completedCount - completedPrior) / completedPrior) * 100;

  const performers = publishedAppraisals.slice(0, 5).map((a) => ({
    employeeId: a.employeeId,
    name: a.employee.fullName,
    score: a.finalScore != null ? Number(a.finalScore) : null,
    grade: a.grade,
    source: "published" as const,
  }));
  const needingSupport = [...publishedAppraisals]
    .reverse()
    .slice(0, 5)
    .map((a) => ({
      employeeId: a.employeeId,
      name: a.employee.fullName,
      score: a.finalScore != null ? Number(a.finalScore) : null,
      grade: a.grade,
      source: "published" as const,
    }));

  const liveTop = can(user, "kpi:read_live")
    ? liveEvals.slice(0, 5).map((e) => ({
        employeeId: e.employeeId,
        name: e.employee.fullName,
        score: e.finalScore != null ? Number(e.finalScore) : null,
        source: "live" as const,
      }))
    : [];

  return {
    metrics: {
      completed: {
        value: completedCount,
        prior: completedPrior,
        deltaPct,
        spark: sparkFromDaily(completedDaily, filters.from, filters.to),
      },
      overdue: { value: overdueTasks.length },
      inReview: { value: inReview },
      pendingTimesheets: { value: pendingTimesheets },
      pendingLeave: { value: pendingLeave },
      appraisalsDue: { value: appraisalsDue },
    },
    needsAttention: {
      overdueTasks,
      atRiskDeadlines,
      reviewsWaiting: inReview,
      timesheetsPending: pendingTimesheets,
      leavePending: pendingLeave,
      appraisalsDue,
    },
    departmentComparison: deptCompare,
    workload,
    projectHealth,
    performers,
    needingSupport,
    liveTop,
    queryBudgetNote: "batched parallel queries; no per-employee loop queries",
  };
}
