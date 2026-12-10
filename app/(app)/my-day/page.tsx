import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { listMyDayTasks } from "@/services/task/crud";
import { getActiveTimer } from "@/services/timer/crud";
import { startTimerAction } from "@/app/actions/timers";
import { checkInAction, checkOutAction } from "@/app/actions/attendance";
import { getTodayAttendance } from "@/services/attendance/crud";
import { prisma } from "@/lib/prisma";
import { getExpectedDailyHours } from "@/services/timesheet/actual-hours";
import { isProductiveCategory } from "@/lib/time/categories";
import { COMPANY_TZ } from "@/lib/time/segments";
import { Pill } from "@/components/ui/pill";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { PageSection } from "@/components/layout/form-panel";
import { humanizeStatus, taskStatusTone } from "@/lib/format/status";

function DailyRing({ hours, expected }: { hours: number; expected: number }) {
  const pct = Math.min(100, expected > 0 ? (hours / expected) * 100 : 0);
  const r = 36;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <div className="flex items-center gap-4">
      <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden>
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth="8"
        />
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
          {hours.toFixed(1)}h
        </text>
      </svg>
      <div>
        <div className="text-sm font-medium">Today’s productive time</div>
        <p className="text-xs text-[var(--text-muted)] font-mono">
          {hours.toFixed(2)} / {expected.toFixed(2)} expected
        </p>
      </div>
    </div>
  );
}

export default async function MyDayPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.employeeId) {
    return (
      <>
        <PageHeader title="My Day" description="Your work for today." />
        <EmptyState
          title="No employee profile"
          description="My Day is for users linked to an employee record."
        />
      </>
    );
  }

  const tasks = await listMyDayTasks(user);
  const sorted = [...tasks].sort((a, b) => {
    const prio = { urgent: 0, high: 1, medium: 2, low: 3 } as Record<string, number>;
    const pa = prio[a.priority] ?? 9;
    const pb = prio[b.priority] ?? 9;
    if (pa !== pb) return pa - pb;
    const da = a.currentDeadline?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const db = b.currentDeadline?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return da - db;
  });
  const active = await getActiveTimer(user);
  const expected = await getExpectedDailyHours();
  const attendance = await getTodayAttendance(user);

  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: COMPANY_TZ });
  const [y, m, d] = todayKey.split("-").map(Number);
  const dayStart = new Date(Date.UTC(y!, m! - 1, d!));
  const dayEnd = new Date(dayStart.getTime() + 86_400_000 - 1);
  const todayEntries = await prisma.timesheetEntry.findMany({
    where: {
      employeeId: user.employeeId,
      workDate: { gte: dayStart, lte: dayEnd },
    },
    include: { timeCategory: true },
  });
  const productiveToday = todayEntries
    .filter((e) => isProductiveCategory(e.timeCategory))
    .reduce((s, e) => s + Number(e.durationHours), 0);

  const hello = new Date().toLocaleDateString("en-IN", {
    timeZone: COMPANY_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const upcoming = sorted
    .filter((t) => t.currentDeadline)
    .slice()
    .sort(
      (a, b) =>
        (a.currentDeadline?.getTime() ?? 0) - (b.currentDeadline?.getTime() ?? 0),
    )
    .slice(0, 5);

  const [pendingLeave, pendingCorrections, pendingTimesheet] = await Promise.all([
    prisma.leaveApplication.count({
      where: { employeeId: user.employeeId, status: "pending" },
    }),
    prisma.attendanceCorrection.count({
      where: { employeeId: user.employeeId, status: "pending" },
    }),
    prisma.timesheet.count({
      where: {
        employeeId: user.employeeId,
        status: { in: ["submitted", "correction_requested"] },
      },
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="My Day"
        description={hello}
        actions={
          !attendance?.checkInAt ? (
            <form action={checkInAction}>
              <Button type="submit">Check in</Button>
            </form>
          ) : attendance.checkInAt && !attendance.checkOutAt ? (
            <form action={checkOutAction}>
              <Button type="submit" variant="secondary">
                Check out
              </Button>
            </form>
          ) : null
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-1)] p-5 flex flex-wrap items-center justify-between gap-4 shadow-[var(--shadow-1)]">
          <DailyRing hours={productiveToday} expected={expected} />
          <div className="text-sm min-w-[10rem]">
            <div className="font-semibold tracking-tight">Attendance</div>
            <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
              {attendance?.checkInAt
                ? `Checked in · ${humanizeStatus(attendance.status)}${attendance.missingCheckout ? " · checkout missing" : ""}`
                : "Not checked in yet (Asia/Kolkata)."}
            </p>
            <Link
              href="/attendance"
              className="inline-flex mt-3 h-8 items-center rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] px-3 text-xs font-medium no-underline text-[var(--text)] hover:bg-[var(--surface-2)] shadow-[var(--shadow-1)]"
            >
              Open heatmap
            </Link>
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <PageSection
            title="Upcoming deadlines"
            bordered={false}
            className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-1)] p-5 shadow-[var(--shadow-1)]"
          >
            {upcoming.length === 0 ? (
              <span className="text-sm text-[var(--text-muted)]">No upcoming deadlines</span>
            ) : (
              <ul className="grid gap-1 text-sm">
                {upcoming.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={`/tasks/${t.id}`}
                      className="flex justify-between gap-2 rounded-[var(--radius-control)] px-2 py-2 no-underline text-[var(--text)] hover:bg-[var(--surface-2)]"
                    >
                      <span className="truncate font-medium">{t.title}</span>
                      <span className="font-mono text-xs text-[var(--text-muted)] shrink-0">
                        {t.currentDeadline?.toISOString().slice(0, 10)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </PageSection>
          <PageSection
            title="Pending requests"
            bordered={false}
            className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-1)] p-5 shadow-[var(--shadow-1)]"
          >
            <ul className="grid gap-1 text-sm">
              <li>
                <Link
                  href="/leave"
                  className="flex justify-between rounded-[var(--radius-control)] px-2 py-2 no-underline text-[var(--text)] hover:bg-[var(--surface-2)]"
                >
                  Leave pending
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {pendingLeave}
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  href="/attendance"
                  className="flex justify-between rounded-[var(--radius-control)] px-2 py-2 no-underline text-[var(--text)] hover:bg-[var(--surface-2)]"
                >
                  Attendance corrections
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {pendingCorrections}
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  href="/timesheets"
                  className="flex justify-between rounded-[var(--radius-control)] px-2 py-2 no-underline text-[var(--text)] hover:bg-[var(--surface-2)]"
                >
                  Timesheets in flight
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {pendingTimesheet}
                  </span>
                </Link>
              </li>
            </ul>
          </PageSection>
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          title="Nothing on your plate"
          description="When tasks are assigned to you, they show up here."
          action={{ href: "/tasks", label: "Browse tasks" }}
        />
      ) : (
        <PageSection title="Today’s tasks" description="Prioritised by urgency and deadline.">
          <div className="grid gap-2">
            {sorted.map((t) => {
              const runningHere = active?.taskId === t.id;
              const canStart =
                !active &&
                (t.status === "assigned" || t.status === "in_progress");
              return (
                <div
                  key={t.id}
                  className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3.5 flex flex-wrap items-center gap-3 shadow-[var(--shadow-1)] transition-shadow duration-[var(--dur-fast)] hover:shadow-[var(--shadow-2)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/tasks/${t.id}`}
                        className="text-sm font-medium no-underline text-[var(--text)] hover:text-[var(--accent-text)]"
                      >
                        {t.title}
                      </Link>
                      <Pill tone={runningHere ? "accent" : taskStatusTone(t.status)}>
                        {runningHere ? "Timing" : humanizeStatus(t.status)}
                      </Pill>
                    </div>
                    <div className="mt-1 text-xs text-[var(--text-muted)] flex gap-3 flex-wrap">
                      <span className="font-mono">{t.code}</span>
                      <span className="capitalize">{t.priority}</span>
                      {t.currentDeadline ? (
                        <span className="font-mono">
                          Due {t.currentDeadline.toISOString().slice(0, 10)}
                        </span>
                      ) : null}
                      {t.currentEstimateHours != null ? (
                        <span className="font-mono">
                          Est {Number(t.currentEstimateHours).toFixed(2)}h · Act{" "}
                          {Number(t.actualHours ?? 0).toFixed(2)}h
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {canStart ? (
                    <form action={startTimerAction}>
                      <input type="hidden" name="taskId" value={t.id} />
                      <Button type="submit" size="sm">
                        Start timer
                      </Button>
                    </form>
                  ) : null}
                  {runningHere ? (
                    <span className="text-xs font-medium text-[var(--accent-text)]">
                      Timer running
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </PageSection>
      )}
    </div>
  );
}
