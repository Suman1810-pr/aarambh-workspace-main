import type { AuthUser } from "@/lib/permissions/can";
import { can } from "@/lib/permissions/can";

export type NavBadgeKey = "timesheets" | "reviews" | "leave" | "notifications";

export type NavItem = {
  id: string;
  label: string;
  href?: string;
  icon: string;
  soon?: boolean;
  badgeKey?: NavBadgeKey;
  show: (user: AuthUser) => boolean;
};

export type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

/** Lucide icon names used by the shell (string keys keep this module server-safe). */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        href: "/dashboard",
        icon: "LayoutDashboard",
        show: () => true,
      },
    ],
  },
  {
    id: "work",
    label: "Work",
    items: [
      {
        id: "my-day",
        label: "My Day",
        href: "/my-day",
        icon: "Sun",
        show: (u) => Boolean(u.employeeId),
      },
      {
        id: "projects",
        label: "Projects",
        href: "/projects",
        icon: "FolderKanban",
        show: (u) => can(u, "project:read"),
      },
      {
        id: "tasks",
        label: "Tasks",
        href: "/tasks",
        icon: "CheckSquare",
        show: (u) => can(u, "task:read"),
      },
      {
        id: "timesheets",
        label: "Timesheets",
        href: "/timesheets",
        icon: "CalendarClock",
        badgeKey: "timesheets",
        show: (u) => Boolean(u.employeeId) && can(u, "timesheet:read"),
      },
      {
        id: "reviews",
        label: "Reviews",
        href: "/reviews",
        icon: "ClipboardCheck",
        badgeKey: "reviews",
        show: (u) => can(u, "quality:review"),
      },
    ],
  },
  {
    id: "people",
    label: "People",
    items: [
      {
        id: "employees",
        label: "Employees",
        href: "/employees",
        icon: "Users",
        show: (u) => can(u, "employee:read"),
      },
      {
        id: "departments",
        label: "Departments",
        href: "/departments",
        icon: "Building2",
        show: (u) => can(u, "department:manage") || can(u, "employee:create"),
      },
      {
        id: "attendance",
        label: "Attendance",
        href: "/attendance",
        icon: "Clock",
        show: (u) => Boolean(u.employeeId) && can(u, "attendance:check"),
      },
      {
        id: "leave",
        label: "Leave",
        href: "/leave",
        icon: "Palmtree",
        badgeKey: "leave",
        show: (u) =>
          Boolean(u.employeeId) && (can(u, "leave:apply") || can(u, "leave:approve")),
      },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    items: [
      {
        id: "command",
        label: "Command Center",
        href: "/command-center",
        icon: "Gauge",
        show: (u) => can(u, "metrics:operational"),
      },
      {
        id: "reports",
        label: "Reports",
        href: "/reports",
        icon: "BarChart3",
        show: (u) =>
          can(u, "metrics:operational") ||
          can(u, "report:performance") ||
          can(u, "timesheet:read") ||
          can(u, "quality:review") ||
          can(u, "attendance:read") ||
          can(u, "leave:read"),
      },
      {
        id: "appraisals",
        label: "Appraisals",
        href: "/appraisals",
        icon: "Award",
        show: (u) =>
          can(u, "kpi:read_live") ||
          can(u, "appraisal:calculate") ||
          can(u, "appraisal:read_published"),
      },
      {
        id: "my-appraisal",
        label: "My appraisal",
        href: "/my-appraisal",
        icon: "Award",
        show: (u) => Boolean(u.employeeId) && can(u, "appraisal:read_published"),
      },
    ],
  },
  {
    id: "system",
    label: "System",
    items: [
      {
        id: "design-system",
        label: "Design system",
        href: "/design-system",
        icon: "SwatchBook",
        show: (u) => u.roleKey === "super_admin" || u.roleKey === "management",
      },
      {
        id: "settings",
        label: "Settings",
        href: "/settings",
        icon: "Settings",
        show: (u) =>
          can(u, "policy:manage") ||
          can(u, "kpi:configure") ||
          can(u, "time_category:manage") ||
          can(u, "notification:manage_self") ||
          can(u, "user:password_reset") ||
          can(u, "profile:update"),
      },
      {
        id: "notifications",
        label: "Notifications",
        href: "/notifications",
        icon: "Bell",
        badgeKey: "notifications",
        show: (u) => can(u, "notification:read"),
      },
    ],
  },
];

export function visibleNav(user: AuthUser): NavGroup[] {
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => i.show(user)),
  })).filter((g) => g.items.length > 0);
}

export function existingRoutesForPalette(user: AuthUser): { href: string; label: string; group: string }[] {
  const out: { href: string; label: string; group: string }[] = [];
  for (const g of visibleNav(user)) {
    for (const item of g.items) {
      if (item.href && !item.soon) {
        out.push({ href: item.href, label: item.label, group: "Navigation" });
      }
    }
  }
  if (can(user, "employee:create")) {
    out.push({ href: "/employees/new", label: "New employee", group: "Actions" });
    out.push({ href: "/employees/import", label: "Import employees", group: "Actions" });
  }
  if (can(user, "leave:read") || can(user, "attendance:read")) {
    out.push({ href: "/leave/team", label: "Team leave calendar", group: "Navigation" });
  }
  if (can(user, "kpi:configure") || can(user, "appraisal:calculate")) {
    out.push({ href: "/appraisals/targets", label: "KPI targets", group: "Navigation" });
  }
  if (can(user, "task:create")) {
    out.push({ href: "/tasks/new", label: "New task", group: "Actions" });
  }
  if (can(user, "task:propose")) {
    out.push({ href: "/tasks/propose", label: "Propose task", group: "Actions" });
  }
  if (can(user, "policy:manage")) {
    out.push({ href: "/settings/attendance", label: "Attendance policy", group: "Settings" });
    out.push({ href: "/settings/leave-types", label: "Leave types", group: "Settings" });
  }
  if (can(user, "time_category:manage")) {
    out.push({ href: "/settings/time-categories", label: "Time categories", group: "Settings" });
  }
  if (can(user, "kpi:configure")) {
    out.push({ href: "/settings/kpi", label: "KPI settings", group: "Settings" });
  }
  if (can(user, "notification:manage_self")) {
    out.push({ href: "/notifications/preferences", label: "Notification preferences", group: "Settings" });
  }
  if (can(user, "user:password_reset")) {
    out.push({
      href: "/settings/users",
      label: "User accounts & passwords",
      group: "Settings",
    });
  }
  if (can(user, "profile:update", { isSelf: true })) {
    out.push({
      href: "/settings/password",
      label: "Change password",
      group: "Settings",
    });
  }
  return out;
}

export const SIDEBAR_COOKIE = "agpm_sidebar_collapsed";
