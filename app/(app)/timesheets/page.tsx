import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { getWeekTimesheet } from "@/services/timesheet/read";
import {
  ensureDraftWeek,
  listPendingTimesheets,
} from "@/services/timesheet/workflow";
import { getExpectedDailyHours } from "@/services/timesheet/actual-hours";
import { getActiveTimer, listAutoStoppedNeedingConfirm } from "@/services/timer/crud";
import { listMyDayTasks } from "@/services/task/crud";
import { confirmAutoStopAction, grantTimerExceptionAction } from "@/app/actions/timers";
import {
  approveTimesheetAction,
  commentTimesheetAction,
  rejectTimesheetAction,
  requestCorrectionAction,
  submitTimesheetAction,
} from "@/app/actions/timesheets";
import { prisma } from "@/lib/prisma";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus, timesheetStatusTone } from "@/lib/format/status";
import { WeekGrid } from "@/components/time/week-grid";
import { DayTimeline } from "@/components/time/day-timeline";
import { SubmissionSummary } from "@/components/time/submission-summary";
import { ManualEntrySheet } from "@/components/time/manual-entry-sheet";
import { COMPANY_TZ, weekStartMonday } from "@/lib/time/segments";
import {
  buildWeekGridRows,
  dayKeysForWeek,
  submissionStats,
  workDateKey,
} from "@/lib/time/week-grid";

function parseWeekParam(raw: string | undefined): Date {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-").map(Number);
    const dt = new Date(Date.UTC(y!, m! - 1, d!));
    return weekStartMonday(dt, COMPANY_TZ);
  }
  return weekStartMonday(new Date(), COMPANY_TZ);
}

export default async function TimesheetsPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; day?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.employeeId) {
    return (
      <>
        <PageHeader title="Timesheets" description="Track and submit weekly hours." />
        <EmptyState
          title="No employee profile"
          description="Timesheets require a linked employee record."
        />
      </>
    );
  }

  const sp = await searchParams;
  const weekStart = parseWeekParam(sp.week);
  const weekParam = weekStart.toISOString().slice(0, 10);
  const prevWeek = new Date(weekStart.getTime() - 7 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const nextWeek = new Date(weekStart.getTime() + 7 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  await ensureDraftWeek(user, weekStart);
  const { timesheet } = await getWeekTimesheet(user, { weekStart });
  const autoStopped = await listAutoStoppedNeedingConfirm(user);
  const categories = await prisma.timeCategory.findMany({ orderBy: { name: "asc" } });
  const myTasks = await listMyDayTasks(user);
  const expectedDaily = await getExpectedDailyHours();
  const openTimer = await getActiveTimer(user);
  const canApprove = can(user, "timesheet:approve");
  const canComment = can(user, "timesheet:comment");
  const pending =
    canApprove || canComment ? await listPendingTimesheets(user) : [];

  const weekLabel = weekStart.toLocaleDateString("en-IN", {
    timeZone: COMPANY_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const editable =
    timesheet &&
    ["draft", "rejected", "correction_requested"].includes(timesheet.status);

  const entries = (timesheet?.entries ?? []).map((e) => ({
    ...e,
    durationHours: Number(e.durationHours),
  }));
  const dayKeys = dayKeysForWeek(weekStart);
  const rows = buildWeekGridRows(entries);
  const stats = submissionStats(entries, dayKeys, expectedDaily);

  const focusDay =
    sp.day && dayKeys.includes(sp.day) ? sp.day : dayKeys[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1] ?? dayKeys[0]!;
  const dayEntries = entries.filter((e) => workDateKey(e.workDate) === focusDay);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Timesheets"
        description={`Week starting ${weekLabel}. Hours come from timers; manual entries need a reason and are marked.`}
        actions={
          <>
            <Link
              href={`/timesheets?week=${prevWeek}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)] no-underline shadow-[var(--shadow-1)]"
              aria-label="Previous week"
            >
              ‹
            </Link>
            <Link
              href={`/timesheets?week=${nextWeek}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)] no-underline shadow-[var(--shadow-1)]"
              aria-label="Next week"
            >
              ›
            </Link>
            {timesheet ? (
              <Pill tone={timesheetStatusTone(timesheet.status)}>
                {humanizeStatus(timesheet.status)}
              </Pill>
            ) : null}
            {editable && timesheet ? (
              <ManualEntrySheet
                timesheetVersion={timesheet.version}
                weekParam={weekParam}
                focusDay={focusDay}
                categories={categories.map((c) => ({
                  id: c.id,
                  name: c.name,
                  key: c.key,
                  requiresTask: c.requiresTask,
                }))}
                tasks={myTasks.map((t) => ({ id: t.id, title: t.title }))}
              />
            ) : null}
          </>
        }
      />

      {autoStopped.length > 0 ? (
        <Card>
          <CardHeader>
            <span className="font-medium text-sm">Confirm auto-stopped timers</span>
          </CardHeader>
          <CardBody className="space-y-4">
            {autoStopped.map((s) => (
              <form key={s.id} action={confirmAutoStopAction} className="grid gap-2">
                <input type="hidden" name="sessionId" value={s.id} />
                <div className="text-sm">{s.task?.title ?? "Task"}</div>
                <Input
                  name="confirmedEndAt"
                  type="datetime-local"
                  required
                  defaultValue={
                    s.endedAt
                      ? new Date(s.endedAt.getTime() - s.endedAt.getTimezoneOffset() * 60000)
                          .toISOString()
                          .slice(0, 16)
                      : undefined
                  }
                />
                <Input name="description" required placeholder="Work description" />
                <Button type="submit" size="sm">
                  Confirm end
                </Button>
              </form>
            ))}
          </CardBody>
        </Card>
      ) : null}

      <WeekGrid
        dayKeys={dayKeys}
        rows={rows}
        dayTotals={stats.dayTotals}
        expectedDailyHours={expectedDaily}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)] lg:items-start">
        <Card elevated>
          <CardHeader className="flex flex-wrap gap-2 items-center justify-between">
            <span className="font-semibold text-sm tracking-tight">Day timeline</span>
            <div className="flex gap-1 flex-wrap">
              {dayKeys.map((k) => (
                <Link
                  key={k}
                  href={`/timesheets?week=${weekParam}&day=${k}`}
                  className={`text-xs px-2 py-1 rounded-[var(--radius-control)] border no-underline ${
                    k === focusDay
                      ? "border-[var(--accent)] text-[var(--accent-text)] bg-[var(--accent-soft)]"
                      : "border-[var(--border)] text-[var(--text-muted)]"
                  }`}
                >
                  {k.slice(5)}
                </Link>
              ))}
            </div>
          </CardHeader>
          <CardBody>
            <DayTimeline
              dayLabel={focusDay}
              expectedVersion={timesheet?.version ?? 1}
              weekParam={weekParam}
              entries={dayEntries.map((e) => ({
                id: e.id,
                startAt: e.startAt.toISOString(),
                endAt: e.endAt.toISOString(),
                source: e.source,
                label: e.task?.title ?? e.timeCategory.name,
                durationHours: Number(e.durationHours),
                editable: Boolean(editable),
              }))}
            />
          </CardBody>
        </Card>

        <div className="grid gap-3">
          <SubmissionSummary
            status={timesheet?.status ?? "draft"}
            allocated={stats.allocated}
            productive={stats.productive}
            manualCount={stats.manualCount}
            unallocated={stats.unallocated}
            openTimerBlocked={Boolean(openTimer)}
          />
          {editable && timesheet && !openTimer ? (
            <form action={submitTimesheetAction}>
              <input type="hidden" name="timesheetId" value={timesheet.id} />
              <input type="hidden" name="version" value={timesheet.version} />
              <Button type="submit" className="w-full">
                {timesheet.status === "draft" ? "Submit week" : "Resubmit week"}
              </Button>
            </form>
          ) : null}
        </div>
      </div>

      {canApprove && openTimer ? (
        <Card>
          <CardHeader>
            <span className="font-medium text-sm">Timer exception (slot 2)</span>
          </CardHeader>
          <CardBody className="text-sm space-y-2">
            <p className="text-[var(--text-muted)]">
              Grant a second concurrent timer for an employee who already has a
              running primary timer.
            </p>
            <form action={grantTimerExceptionAction} className="flex flex-wrap gap-2 items-end">
              <label className="text-xs flex-1 min-w-[12rem]">
                Employee id
                <Input name="employeeId" required placeholder="Employee ULID" />
              </label>
              <Button type="submit" size="sm" variant="secondary">
                Grant exception
              </Button>
            </form>
          </CardBody>
        </Card>
      ) : null}

      {(canApprove || canComment) && pending.length > 0 ? (
        <Card>
          <CardHeader>
            <span className="font-medium text-sm">Pending approvals</span>
          </CardHeader>
          <CardBody className="space-y-4">
            {pending.map((p) => (
              <div key={p.id} className="border border-[var(--border)] rounded-[var(--radius-control)] p-3 space-y-2">
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <span>{p.employee.fullName}</span>
                  <span className="font-mono text-xs">
                    {p.weekStart.toISOString().slice(0, 10)} · v{p.version}
                  </span>
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  {p.entries.length} entries ·{" "}
                  {p.entries
                    .reduce((s, e) => s + Number(e.durationHours), 0)
                    .toFixed(2)}
                  h
                </div>
                {canApprove ? (
                  <div className="flex flex-wrap gap-2">
                    <form action={approveTimesheetAction}>
                      <input type="hidden" name="timesheetId" value={p.id} />
                      <input type="hidden" name="version" value={p.version} />
                      <Button type="submit" size="sm">
                        Approve
                      </Button>
                    </form>
                    <form action={rejectTimesheetAction} className="flex flex-wrap gap-1.5 items-center w-full sm:w-auto">
                      <input type="hidden" name="timesheetId" value={p.id} />
                      <input type="hidden" name="version" value={p.version} />
                      <Input name="comment" required placeholder="Reject reason" className="flex-1 min-w-[9rem]" />
                      <Button type="submit" size="sm" variant="danger">
                        Reject
                      </Button>
                    </form>
                    <form action={requestCorrectionAction} className="flex flex-wrap gap-1.5 items-center w-full sm:w-auto">
                      <input type="hidden" name="timesheetId" value={p.id} />
                      <input type="hidden" name="version" value={p.version} />
                      <Input name="comment" required placeholder="Correction note" className="flex-1 min-w-[9rem]" />
                      <Button type="submit" size="sm" variant="secondary">
                        Request correction
                      </Button>
                    </form>
                  </div>
                ) : null}
                {canComment ? (
                  <form action={commentTimesheetAction} className="flex flex-wrap gap-1.5 items-center">
                    <input type="hidden" name="timesheetId" value={p.id} />
                    <Input name="comment" required placeholder="Comment" className="flex-1 min-w-[9rem]" />
                    <Button type="submit" size="sm" variant="secondary">
                      Comment
                    </Button>
                  </form>
                ) : null}
              </div>
            ))}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
