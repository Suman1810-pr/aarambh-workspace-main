import Link from "next/link";
import { CalendarClock, CheckSquare, Palmtree, Sun } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus } from "@/lib/format/status";
import type { getEmployeeHome } from "@/services/dashboard/home";

type Home = NonNullable<Awaited<ReturnType<typeof getEmployeeHome>>>;

export function HomeEmployee({
  data,
  displayName,
  hello,
}: {
  data: Home;
  displayName: string;
  hello: string;
}) {
  const pct = Math.min(
    100,
    data.expected > 0 ? (data.productiveToday / data.expected) * 100 : 0,
  );
  const r = 36;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;

  const shortcuts = [
    { href: "/my-day", title: "My Day", desc: "Check in, timers, and today’s tasks.", icon: Sun },
    { href: "/tasks", title: "Tasks", desc: "Browse and update your assignments.", icon: CheckSquare },
    { href: "/timesheets", title: "Timesheets", desc: "Log hours and submit the week.", icon: CalendarClock },
    { href: "/leave", title: "Leave", desc: "Balances and applications.", icon: Palmtree },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Welcome back, ${displayName.split(" ")[0] ?? displayName}`}
        description={hello}
        actions={<ButtonLink href="/my-day">Open My Day</ButtonLink>}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card elevated>
          <CardBody className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-4">
              <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden>
                <circle cx="48" cy="48" r={r} fill="none" stroke="var(--border)" strokeWidth="8" />
                <circle
                  cx="48"
                  cy="48"
                  r={r}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="8"
                  strokeDasharray={c}
                  strokeDashoffset={offset}
                  strokeLinecap="round"
                  transform="rotate(-90 48 48)"
                />
                <text
                  x="48"
                  y="52"
                  textAnchor="middle"
                  className="fill-[var(--text)]"
                  style={{ fontSize: "14px", fontFamily: "ui-monospace, monospace" }}
                >
                  {data.productiveToday.toFixed(1)}h
                </text>
              </svg>
              <div>
                <div className="text-sm font-semibold tracking-tight">Today’s productive time</div>
                <p className="text-xs text-[var(--text-muted)] font-mono mt-1">
                  {data.productiveToday.toFixed(2)} / {data.expected.toFixed(2)} expected
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-2">
                  {data.attendance?.checkInAt
                    ? `Checked in · ${humanizeStatus(data.attendance.status)}`
                    : "Not checked in yet"}
                </p>
              </div>
            </div>
            <div className="text-sm rounded-[var(--radius-control)] bg-[var(--surface-2)] px-3.5 py-2.5">
              <span className="text-[var(--text-muted)]">Open tasks</span>
              <div className="font-semibold text-[length:var(--text-20)] tabular-nums">
                {data.taskCount}
              </div>
            </div>
          </CardBody>
        </Card>

        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">Pending requests</span>
          </CardHeader>
          <CardBody className="grid gap-1">
            {(
              [
                ["Leave pending", data.pendingLeave, "/leave"],
                ["Attendance corrections", data.pendingCorrections, "/attendance"],
                ["Timesheets in flight", data.pendingTimesheet, "/timesheets"],
              ] as const
            ).map(([label, count, href]) => (
              <Link
                key={href}
                href={href}
                className="flex justify-between rounded-[var(--radius-control)] px-2 py-2.5 no-underline text-sm text-[var(--text)] hover:bg-[var(--surface-2)]"
              >
                {label}
                <span className="font-mono tabular-nums text-[var(--text-muted)]">{count}</span>
              </Link>
            ))}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">Upcoming deadlines</span>
          </CardHeader>
          <CardBody className="grid gap-1">
            {data.upcoming.length === 0 ? (
              <span className="text-sm text-[var(--text-muted)] px-2 py-2">No upcoming deadlines</span>
            ) : (
              data.upcoming.map((t) => (
                <Link
                  key={t.id}
                  href={`/tasks/${t.id}`}
                  className="flex justify-between gap-2 rounded-[var(--radius-control)] px-2 py-2 no-underline text-sm text-[var(--text)] hover:bg-[var(--surface-2)]"
                >
                  <span className="truncate font-medium">{t.title}</span>
                  <span className="font-mono text-xs text-[var(--text-muted)] shrink-0">
                    {t.currentDeadline?.toISOString().slice(0, 10)}
                  </span>
                </Link>
              ))
            )}
          </CardBody>
        </Card>

        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">Shortcuts</span>
          </CardHeader>
          <CardBody className="grid gap-2 sm:grid-cols-2">
            {shortcuts.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] p-3.5 no-underline hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)] transition-colors"
              >
                <div className="flex items-center gap-2 text-sm font-semibold tracking-tight text-[var(--text)]">
                  <s.icon className="size-4 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden />
                  {s.title}
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed">{s.desc}</p>
              </Link>
            ))}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
