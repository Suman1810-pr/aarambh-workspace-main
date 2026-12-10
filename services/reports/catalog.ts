import { can, type AuthUser } from "@/lib/permissions/can";

export const REPORT_KEYS = [
  "performance",
  "kpi",
  "department",
  "tasks",
  "deadlines",
  "quality",
  "time",
  "attendance",
  "leave",
  "projects",
  "workload",
  "estimation",
] as const;

export type ReportKey = (typeof REPORT_KEYS)[number];

export type ReportMeta = {
  key: ReportKey;
  title: string;
  description: string;
  href: string;
};

export const REPORT_META: ReportMeta[] = [
  {
    key: "performance",
    title: "Employee performance",
    description: "Published appraisal scores and grades by employee.",
    href: "/reports/performance",
  },
  {
    key: "kpi",
    title: "Monthly KPI",
    description: "KPI component scores for the selected month.",
    href: "/reports/kpi",
  },
  {
    key: "department",
    title: "Department performance",
    description: "Task throughput and overdue load by department.",
    href: "/reports/department",
  },
  {
    key: "tasks",
    title: "Task completion",
    description: "Completed versus open tasks in range.",
    href: "/reports/tasks",
  },
  {
    key: "deadlines",
    title: "Deadline adherence",
    description: "On-time versus late completions.",
    href: "/reports/deadlines",
  },
  {
    key: "quality",
    title: "Quality & rework",
    description: "Ratings, rework cycles, and cause codes.",
    href: "/reports/quality",
  },
  {
    key: "time",
    title: "Timesheets",
    description: "Hours by day/week/month with productive split.",
    href: "/reports/time",
  },
  {
    key: "attendance",
    title: "Attendance",
    description: "Presence, late, and missing checkout counts.",
    href: "/reports/attendance",
  },
  {
    key: "leave",
    title: "Leave",
    description: "Leave applications and days by type/status.",
    href: "/reports/leave",
  },
  {
    key: "projects",
    title: "Project performance",
    description: "Health bands and open/overdue task counts.",
    href: "/reports/projects",
  },
  {
    key: "workload",
    title: "Employee workload",
    description: "Logged hours versus expected capacity.",
    href: "/reports/workload",
  },
  {
    key: "estimation",
    title: "Estimation accuracy",
    description: "Estimate versus actual hours on completed tasks.",
    href: "/reports/estimation",
  },
];

export function canAccessReport(user: AuthUser, key: ReportKey): boolean {
  if (key === "performance" || key === "kpi") {
    return (
      can(user, "report:performance") ||
      can(user, "metrics:operational") ||
      can(user, "appraisal:read_published") ||
      can(user, "kpi:read_live")
    );
  }
  if (key === "quality") {
    return can(user, "metrics:operational") || can(user, "quality:review");
  }
  if (key === "time") {
    return can(user, "metrics:operational") || can(user, "timesheet:read");
  }
  if (key === "attendance") {
    return can(user, "metrics:operational") || can(user, "attendance:read");
  }
  if (key === "leave") {
    return can(user, "metrics:operational") || can(user, "leave:read");
  }
  return can(user, "metrics:operational") || can(user, "report:performance");
}

export function parseReportDateParam(raw: string | null | undefined, fallback: Date): Date {
  if (!raw) return fallback;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}
