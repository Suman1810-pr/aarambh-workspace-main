"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  employees: "Employees",
  departments: "Departments",
  "design-system": "Design system",
  projects: "Projects",
  tasks: "Tasks",
  "my-day": "My Day",
  timesheets: "Timesheets",
  reviews: "Reviews",
  attendance: "Attendance",
  leave: "Leave",
  team: "Team",
  "command-center": "Command Center",
  propose: "Propose",
  new: "New",
  import: "Import",
  reports: "Reports",
  performance: "Performance",
  kpi: "KPI",
  department: "Department",
  deadlines: "Deadlines",
  quality: "Quality",
  time: "Time",
  workload: "Workload",
  estimation: "Estimation",
  appraisals: "Appraisals",
  targets: "Targets",
  "my-appraisal": "My appraisal",
  notifications: "Notifications",
  preferences: "Preferences",
  settings: "Settings",
  users: "Users & passwords",
  password: "Password",
  "leave-types": "Leave types",
  "time-categories": "Time categories",
  print: "Print",
};

export function Breadcrumbs() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return null;

  const crumbs = parts.map((part, index) => {
    const href = "/" + parts.slice(0, index + 1).join("/");
    const label =
      LABELS[part] ??
      (part.length === 26 ? "Detail" : part.replace(/-/g, " "));
    return { href, label };
  });

  return (
    <nav aria-label="Breadcrumb" className="text-sm text-[var(--text-muted)]">
      <ol className="flex flex-wrap items-center gap-1.5">
        <li>
          <Link
            href="/dashboard"
            className="no-underline hover:text-[var(--text)] transition-colors duration-[var(--dur-fast)]"
          >
            Home
          </Link>
        </li>
        {crumbs.map((c, i) => (
          <li key={c.href} className="flex items-center gap-1.5">
            <span className="text-[var(--text-subtle)]" aria-hidden>
              /
            </span>
            <Link
              href={c.href}
              className={cnCrumb(i === crumbs.length - 1)}
              aria-current={i === crumbs.length - 1 ? "page" : undefined}
            >
              {c.label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function cnCrumb(current: boolean) {
  return current
    ? "no-underline text-[var(--text)] font-medium capitalize pointer-events-none"
    : "no-underline capitalize hover:text-[var(--text)] transition-colors duration-[var(--dur-fast)]";
}
