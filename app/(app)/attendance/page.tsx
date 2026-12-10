import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import {
  getTodayAttendance,
  getMonthAttendance,
  listPendingCorrections,
  listMyCorrections,
} from "@/services/attendance/crud";
import {
  checkInAction,
  checkOutAction,
  decideCorrectionAction,
} from "@/app/actions/attendance";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Pill } from "@/components/ui/pill";
import { Input } from "@/components/ui/input";
import { workDateYmd } from "@/lib/attendance/status";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus } from "@/lib/format/status";
import { CorrectionRequestSheet } from "@/components/attendance/correction-sheet";

const STATUS_COLOR: Record<string, string> = {
  present: "bg-emerald-500",
  late: "bg-amber-500",
  half_day: "bg-orange-400",
  absent: "bg-rose-500",
  on_leave: "bg-sky-500",
  weekly_off: "bg-zinc-300",
  holiday: "bg-[var(--accent)]",
};

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.employeeId) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Attendance" />
        <EmptyState title="No employee profile" description="Link an employee record first." />
      </div>
    );
  }

  const sp = await searchParams;
  const now = new Date();
  const year = Number(sp.year) || now.getFullYear();
  const month = Number(sp.month) || now.getMonth() + 1;

  const [today, monthRows, pendingCorr, myCorr] = await Promise.all([
    getTodayAttendance(user),
    getMonthAttendance(user, year, month),
    can(user, "attendance_correction:approve")
      ? listPendingCorrections(user)
      : Promise.resolve([]),
    listMyCorrections(user),
  ]);

  const byYmd = new Map(monthRows.map((r) => [r.workDate.toISOString().slice(0, 10), r]));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const cells: ({ ymd: string; status?: string } | null)[] = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const ymd = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push({ ymd, status: byYmd.get(ymd)?.status });
  }

  const prev =
    month === 1
      ? { year: year - 1, month: 12 }
      : { year, month: month - 1 };
  const next =
    month === 12
      ? { year: year + 1, month: 1 }
      : { year, month: month + 1 };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Attendance"
        description={`Check in/out, month heatmap, corrections (IST ${workDateYmd()}).`}
        actions={
          <>
            <Link href={`/attendance?year=${prev.year}&month=${prev.month}`} className="underline text-sm">
              Prev
            </Link>
            <span className="font-medium text-sm">
              {year}-{String(month).padStart(2, "0")}
            </span>
            <Link href={`/attendance?year=${next.year}&month=${next.month}`} className="underline text-sm">
              Next
            </Link>
            {can(user, "leave:read") ? (
              <Link href="/leave/team" className="underline text-sm">
                Team calendar
              </Link>
            ) : null}
            <CorrectionRequestSheet />
          </>
        }
      />

      <Card elevated>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold tracking-tight">Today</span>
          {today ? <Pill>{humanizeStatus(today.status)}</Pill> : <Pill>Not checked in</Pill>}
        </CardHeader>
        <CardBody className="flex flex-wrap gap-2">
          {!today?.checkInAt ? (
            <form action={checkInAction}>
              <Button type="submit">Check in</Button>
            </form>
          ) : null}
          {today?.checkInAt && !today.checkOutAt ? (
            <form action={checkOutAction}>
              <Button type="submit" variant="secondary">
                Check out
              </Button>
            </form>
          ) : null}
          {today?.checkInAt ? (
            <div className="text-sm text-[var(--text-muted)] w-full">
              In {today.checkInAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
              {today.checkOutAt
                ? ` · Out ${today.checkOutAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`
                : ""}
              {today.workedHours != null ? ` · ${String(today.workedHours)} h` : ""}
              {today.lateMinutes ? ` · late ${today.lateMinutes}m` : ""}
              {today.missingCheckout ? " · checkout missing" : ""}
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card elevated>
        <CardHeader>
          <span className="text-sm font-semibold tracking-tight">Month heatmap</span>
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[var(--text-muted)] mb-1">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1" data-testid="attendance-heatmap">
            {cells.map((c, i) =>
              c ? (
                <div
                  key={c.ymd}
                  title={`${c.ymd}${c.status ? `: ${c.status}` : ""}`}
                  className={`aspect-square rounded-sm border border-[var(--border)] ${
                    c.status ? STATUS_COLOR[c.status] ?? "bg-[var(--surface-2)]" : "bg-[var(--surface-1)]"
                  }`}
                  data-status={c.status ?? "empty"}
                />
              ) : (
                <div key={`e-${i}`} />
              ),
            )}
          </div>
          <div className="flex flex-wrap gap-3 mt-3 text-xs text-[var(--text-muted)]">
            {Object.entries(STATUS_COLOR).map(([k, cls]) => (
              <span key={k} className="inline-flex items-center gap-1">
                <span className={`inline-block h-2.5 w-2.5 rounded-sm ${cls}`} />
                {humanizeStatus(k)}
              </span>
            ))}
          </div>
        </CardBody>
      </Card>

      {pendingCorr.length > 0 ? (
        <Card elevated>
          <CardHeader>
            <span className="text-sm font-medium">Pending corrections</span>
          </CardHeader>
          <CardBody className="space-y-3">
            {pendingCorr.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{c.employee.fullName}</span>
                <span className="text-[var(--text-muted)]">
                  {c.attendance.workDate.toISOString().slice(0, 10)} · {c.reason}
                </span>
                <form action={decideCorrectionAction} className="flex flex-wrap gap-1.5 sm:ml-auto items-center w-full sm:w-auto">
                  <input type="hidden" name="id" value={c.id} />
                  <Button type="submit" name="decision" value="approved" size="sm">
                    Approve
                  </Button>
                  <Input name="decisionNote" placeholder="Reject note" className="flex-1 min-w-[8rem] sm:w-32 sm:flex-none" />
                  <Button type="submit" name="decision" value="rejected" size="sm" variant="danger">
                    Reject
                  </Button>
                </form>
              </div>
            ))}
          </CardBody>
        </Card>
      ) : null}

      {myCorr.length > 0 ? (
        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">My correction history</span>
          </CardHeader>
          <CardBody className="space-y-2 text-sm">
            {myCorr.map((c) => (
              <div key={c.id} className="flex justify-between gap-2">
                <span>
                  {c.attendance.workDate.toISOString().slice(0, 10)} · {c.reason}
                </span>
                <Pill>{humanizeStatus(c.status)}</Pill>
              </div>
            ))}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
