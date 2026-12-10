import { prisma } from "@/lib/prisma";
import { can, type AuthUser } from "@/lib/permissions/can";
import { forbidden } from "@/lib/errors";
import { computeProjectHealth } from "@/lib/work/project-health";
import { getExpectedDailyHours } from "@/services/timesheet/actual-hours";
import { getTimeHoursReport } from "@/services/timesheet/reports";
import { getQualityReport } from "@/services/quality/reports";
import { getAttendanceReport } from "@/services/attendance/crud";
import { getLeaveReport } from "@/services/leave/crud";
import { canAccessReport, type ReportKey } from "@/services/reports/catalog";
import type { ExportColumn, ExportRow } from "@/lib/export/excel";

export type ReportFilters = {
  from: Date;
  to: Date;
  month?: string;
  departmentId?: string;
  employeeId?: string;
  projectId?: string;
};

export type BuiltReport = {
  key: ReportKey;
  title: string;
  columns: ExportColumn[];
  rows: ExportRow[];
  totals: Record<string, number>;
};

function deptEmployeeFilter(user: AuthUser, departmentId?: string) {
  if (user.roleKey === "team_leader") {
    return {
      departmentId: departmentId
        ? user.ledDepartmentIds.includes(departmentId)
          ? departmentId
          : "__none__"
        : { in: user.ledDepartmentIds },
    };
  }
  if (user.roleKey === "employee") {
    return { id: user.employeeId ?? "__none__" };
  }
  return departmentId ? { departmentId } : {};
}

export async function buildReport(
  user: AuthUser,
  key: ReportKey,
  filters: ReportFilters,
): Promise<BuiltReport> {
  if (!canAccessReport(user, key)) throw forbidden();

  const month =
    filters.month ||
    filters.to.toISOString().slice(0, 7) ||
    new Date().toISOString().slice(0, 7);
  const empFilter = deptEmployeeFilter(user, filters.departmentId);

  if (key === "time") {
    const report = await getTimeHoursReport(user, {
      from: filters.from,
      to: filters.to,
      employeeId: filters.employeeId,
      projectId: filters.projectId,
    });
    const rows = report.rows.map((b) => ({
      period: b.key,
      hours: Number(b.hours.toFixed(2)),
      productive: Number(b.productive.toFixed(2)),
      nonTask: Number(b.nonTask.toFixed(2)),
    }));
    return {
      key,
      title: "Timesheets",
      columns: [
        { key: "period", header: "Period" },
        { key: "hours", header: "Hours" },
        { key: "productive", header: "Productive" },
        { key: "nonTask", header: "Non-task" },
      ],
      rows,
      totals: {
        hours: rows.reduce((s, r) => s + Number(r.hours), 0),
        productive: rows.reduce((s, r) => s + Number(r.productive), 0),
      },
    };
  }

  if (key === "quality") {
    const report = await getQualityReport(user, {
      from: filters.from,
      to: filters.to,
      departmentId: filters.departmentId,
    });
    const rows = [
      ...report.byDepartment.map((d) => ({
        dimension: "department",
        label: d.name,
        count: d.count,
        avgScore: Number(d.avgScore.toFixed(2)),
      })),
      ...report.reworkByReason.map((r) => ({
        dimension: "rework_reason",
        label: r.code,
        count: r.count,
        avgScore: null as number | null,
      })),
    ];
    return {
      key,
      title: "Quality & rework",
      columns: [
        { key: "dimension", header: "Dimension" },
        { key: "label", header: "Label" },
        { key: "count", header: "Count" },
        { key: "avgScore", header: "Avg score" },
      ],
      rows,
      totals: {
        reviewCount: report.reviewCount,
        avgScore: Number(report.avgScore.toFixed(2)),
        employeeCaused: report.employeeCaused,
        notEmployeeCaused: report.notEmployeeCaused,
      },
    };
  }

  if (key === "attendance") {
    const y = filters.from.getUTCFullYear();
    const m = filters.from.getUTCMonth() + 1;
    const report = await getAttendanceReport(user, {
      year: y,
      month: m,
      departmentId: filters.departmentId,
    });
    const rows = report.map((r) => ({
      employee: r.employee.fullName,
      present: r.counts.present,
      late: r.counts.late,
      absent: r.counts.absent,
      onLeave: r.counts.on_leave,
      halfDay: r.counts.half_day,
    }));
    return {
      key,
      title: "Attendance",
      columns: [
        { key: "employee", header: "Employee" },
        { key: "present", header: "Present" },
        { key: "late", header: "Late" },
        { key: "absent", header: "Absent" },
        { key: "onLeave", header: "On leave" },
        { key: "halfDay", header: "Half day" },
      ],
      rows,
      totals: {
        present: rows.reduce((s, r) => s + Number(r.present), 0),
        late: rows.reduce((s, r) => s + Number(r.late), 0),
      },
    };
  }

  if (key === "leave") {
    const report = await getLeaveReport(user, {
      from: filters.from,
      to: filters.to,
      departmentId: filters.departmentId,
    });
    const rows = report.usageByType.map((r) => ({
      type: r.key,
      days: Number(r.days),
      count: r.count,
    }));
    return {
      key,
      title: "Leave",
      columns: [
        { key: "type", header: "Type" },
        { key: "days", header: "Days" },
        { key: "count", header: "Count" },
      ],
      rows,
      totals: {
        days: rows.reduce((s, r) => s + Number(r.days), 0),
        count: rows.reduce((s, r) => s + Number(r.count), 0),
        avgApprovalLagHours: report.avgApprovalLagHours ?? 0,
      },
    };
  }

  if (key === "performance") {
    const apps = await prisma.monthlyAppraisal.findMany({
      where: {
        periodMonth: month,
        status: can(user, "kpi:read_live")
          ? { in: ["published", "calculated", "adjusted", "approved"] }
          : "published",
        employee: empFilter,
        ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
      },
      include: { employee: { select: { fullName: true, department: true } } },
      orderBy: { finalScore: "desc" },
    });
    const rows = apps.map((a) => ({
      employee: a.employee.fullName,
      department: a.employee.department?.name ?? "",
      score: a.finalScore != null ? Number(a.finalScore) : null,
      grade: a.grade,
      status: a.status,
    }));
    return {
      key,
      title: "Employee performance",
      columns: [
        { key: "employee", header: "Employee" },
        { key: "department", header: "Department" },
        { key: "score", header: "Score" },
        { key: "grade", header: "Grade" },
        { key: "status", header: "Status" },
      ],
      rows,
      totals: {
        count: rows.length,
        avgScore:
          rows.filter((r) => r.score != null).length === 0
            ? 0
            : rows
                .filter((r) => r.score != null)
                .reduce((s, r) => s + Number(r.score), 0) /
              rows.filter((r) => r.score != null).length,
      },
    };
  }

  if (key === "kpi") {
    const evals = await prisma.kPIEvaluation.findMany({
      where: {
        periodMonth: month,
        employee: empFilter,
        ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
      },
      include: {
        employee: { select: { fullName: true } },
        components: { include: { kpiDefinition: true } },
      },
      orderBy: { finalScore: "desc" },
    });
    if (!can(user, "kpi:read_live") && !can(user, "metrics:operational")) {
      // employees: only via published appraisals path — empty if no live
      const published = await prisma.monthlyAppraisal.findMany({
        where: { periodMonth: month, status: "published", employee: empFilter },
        include: { evaluation: { include: { components: { include: { kpiDefinition: true } } } }, employee: true },
      });
      const rows = published.flatMap((a) =>
        (a.evaluation?.components ?? []).map((c) => ({
          employee: a.employee.fullName,
          kpi: c.kpiDefinition.name,
          score: c.normalisedScore != null ? Number(c.normalisedScore) : null,
          weight: Number(c.weight),
        })),
      );
      return {
        key,
        title: "Monthly KPI",
        columns: [
          { key: "employee", header: "Employee" },
          { key: "kpi", header: "KPI" },
          { key: "score", header: "Score" },
          { key: "weight", header: "Weight" },
        ],
        rows,
        totals: { rows: rows.length },
      };
    }
    const rows = evals.flatMap((e) =>
      e.components.map((c) => ({
        employee: e.employee.fullName,
        kpi: c.kpiDefinition.name,
        score: c.normalisedScore != null ? Number(c.normalisedScore) : null,
        weight: Number(c.weight),
        final: Number(e.finalScore),
      })),
    );
    return {
      key,
      title: "Monthly KPI",
      columns: [
        { key: "employee", header: "Employee" },
        { key: "kpi", header: "KPI" },
        { key: "score", header: "Score" },
        { key: "weight", header: "Weight" },
        { key: "final", header: "Final" },
      ],
      rows,
      totals: { evaluations: evals.length, rows: rows.length },
    };
  }

  if (key === "department" || key === "tasks") {
    const depts = await prisma.department.findMany({
      where: {
        deletedAt: null,
        ...(user.roleKey === "team_leader"
          ? { id: { in: user.ledDepartmentIds } }
          : filters.departmentId
            ? { id: filters.departmentId }
            : {}),
      },
      include: {
        tasks: {
          where: {
            deletedAt: null,
            updatedAt: { gte: filters.from, lte: filters.to },
          },
          select: { status: true, currentDeadline: true },
        },
      },
    });
    const rows = depts.map((d) => {
      const completed = d.tasks.filter((t) => t.status === "approved").length;
      const open = d.tasks.filter((t) => !["approved", "cancelled"].includes(t.status)).length;
      const overdue = d.tasks.filter(
        (t) =>
          !["approved", "cancelled"].includes(t.status) &&
          t.currentDeadline &&
          t.currentDeadline < new Date(),
      ).length;
      return {
        department: d.name,
        completed,
        open,
        overdue,
      };
    });
    return {
      key,
      title: key === "department" ? "Department performance" : "Task completion",
      columns: [
        { key: "department", header: "Department" },
        { key: "completed", header: "Completed" },
        { key: "open", header: "Open" },
        { key: "overdue", header: "Overdue" },
      ],
      rows,
      totals: {
        completed: rows.reduce((s, r) => s + r.completed, 0),
        open: rows.reduce((s, r) => s + r.open, 0),
        overdue: rows.reduce((s, r) => s + r.overdue, 0),
      },
    };
  }

  if (key === "deadlines") {
    const tasks = await prisma.task.findMany({
      where: {
        deletedAt: null,
        status: "approved",
        updatedAt: { gte: filters.from, lte: filters.to },
        ...(user.roleKey === "team_leader"
          ? { departmentId: { in: user.ledDepartmentIds } }
          : filters.departmentId
            ? { departmentId: filters.departmentId }
            : {}),
      },
      select: {
        code: true,
        title: true,
        currentDeadline: true,
        originalDeadline: true,
        updatedAt: true,
      },
    });
    const rows = tasks.map((t) => {
      const deadline = t.currentDeadline ?? t.originalDeadline;
      const onTime = !deadline || t.updatedAt.getTime() <= deadline.getTime();
      return {
        task: t.code,
        title: t.title,
        deadline: deadline?.toISOString().slice(0, 10) ?? "",
        completed: t.updatedAt.toISOString().slice(0, 10),
        onTime: onTime ? "yes" : "no",
      };
    });
    const onTime = rows.filter((r) => r.onTime === "yes").length;
    return {
      key,
      title: "Deadline adherence",
      columns: [
        { key: "task", header: "Task" },
        { key: "title", header: "Title", width: 28 },
        { key: "deadline", header: "Deadline" },
        { key: "completed", header: "Completed" },
        { key: "onTime", header: "On time" },
      ],
      rows,
      totals: {
        count: rows.length,
        onTime,
        late: rows.length - onTime,
        adherencePct: rows.length ? (onTime / rows.length) * 100 : 0,
      },
    };
  }

  if (key === "projects") {
    const projects = await prisma.project.findMany({
      where: {
        deletedAt: null,
        ...(user.roleKey === "team_leader"
          ? { departmentId: { in: user.ledDepartmentIds } }
          : filters.departmentId
            ? { departmentId: filters.departmentId }
            : {}),
        ...(filters.projectId ? { id: filters.projectId } : {}),
      },
      include: {
        department: true,
        tasks: {
          where: { deletedAt: null },
          select: { status: true, currentDeadline: true, deletedAt: true },
        },
      },
    });
    const rows = projects.map((p) => {
      const h = computeProjectHealth(p.tasks);
      return {
        project: p.name,
        code: p.code,
        department: p.department.name,
        health: h.health,
        open: h.open,
        overdue: h.overdue,
      };
    });
    return {
      key,
      title: "Project performance",
      columns: [
        { key: "code", header: "Code" },
        { key: "project", header: "Project", width: 24 },
        { key: "department", header: "Department" },
        { key: "health", header: "Health" },
        { key: "open", header: "Open" },
        { key: "overdue", header: "Overdue" },
      ],
      rows,
      totals: {
        projects: rows.length,
        overdue: rows.reduce((s, r) => s + r.overdue, 0),
      },
    };
  }

  if (key === "workload") {
    const expected = await getExpectedDailyHours();
    const employees = await prisma.employee.findMany({
      where: { deletedAt: null, status: "active", ...empFilter },
      select: { id: true, fullName: true, department: { select: { name: true } } },
    });
    const hours = await prisma.timesheetEntry.groupBy({
      by: ["employeeId"],
      where: {
        workDate: { gte: filters.from, lte: filters.to },
        employeeId: { in: employees.map((e) => e.id) },
      },
      _sum: { durationHours: true },
    });
    const map = new Map(hours.map((h) => [h.employeeId, Number(h._sum.durationHours ?? 0)]));
    const days = Math.max(
      1,
      Math.round((filters.to.getTime() - filters.from.getTime()) / 86_400_000) + 1,
    );
    const capacity = expected * days;
    const rows = employees.map((e) => {
      const logged = map.get(e.id) ?? 0;
      return {
        employee: e.fullName,
        department: e.department?.name ?? "",
        hours: Number(logged.toFixed(2)),
        capacity: Number(capacity.toFixed(2)),
        utilization: capacity > 0 ? Number(((logged / capacity) * 100).toFixed(1)) : 0,
      };
    });
    return {
      key,
      title: "Employee workload",
      columns: [
        { key: "employee", header: "Employee" },
        { key: "department", header: "Department" },
        { key: "hours", header: "Hours" },
        { key: "capacity", header: "Capacity" },
        { key: "utilization", header: "Util %" },
      ],
      rows,
      totals: {
        hours: rows.reduce((s, r) => s + Number(r.hours), 0),
        avgUtil:
          rows.length === 0
            ? 0
            : rows.reduce((s, r) => s + Number(r.utilization), 0) / rows.length,
      },
    };
  }

  // estimation
  const tasks = await prisma.task.findMany({
    where: {
      deletedAt: null,
      status: "approved",
      updatedAt: { gte: filters.from, lte: filters.to },
      ...(user.roleKey === "team_leader"
        ? { departmentId: { in: user.ledDepartmentIds } }
        : filters.departmentId
          ? { departmentId: filters.departmentId }
          : {}),
    },
    select: {
      code: true,
      title: true,
      currentEstimateHours: true,
      originalEstimateHours: true,
      actualHours: true,
    },
  });
  const rows = tasks.map((t) => {
    const est = Number(t.currentEstimateHours ?? t.originalEstimateHours ?? 0);
    const act = Number(t.actualHours ?? 0);
    return {
      task: t.code,
      title: t.title,
      estimate: Number(est.toFixed(2)),
      actual: Number(act.toFixed(2)),
      variance: Number((act - est).toFixed(2)),
      accuracyPct: est > 0 ? Number((Math.min(est, act) / Math.max(est, act) * 100).toFixed(1)) : null,
    };
  });
  return {
    key,
    title: "Estimation accuracy",
    columns: [
      { key: "task", header: "Task" },
      { key: "title", header: "Title", width: 24 },
      { key: "estimate", header: "Estimate" },
      { key: "actual", header: "Actual" },
      { key: "variance", header: "Variance" },
      { key: "accuracyPct", header: "Accuracy %" },
    ],
    rows,
    totals: {
      count: rows.length,
      avgVariance:
        rows.length === 0
          ? 0
          : rows.reduce((s, r) => s + Number(r.variance), 0) / rows.length,
    },
  };
}
