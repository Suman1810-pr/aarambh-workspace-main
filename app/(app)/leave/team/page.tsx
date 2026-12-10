import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { getTeamLeaveCalendar } from "@/services/leave/crud";
import { prisma } from "@/lib/prisma";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { workDateToday } from "@/lib/attendance/status";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus } from "@/lib/format/status";

export default async function TeamLeaveCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; departmentId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "leave:read") && !can(user, "attendance:read")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Team calendar" />
        <EmptyState title="No access" description="Leave calendar requires permission." />
      </div>
    );
  }

  const sp = await searchParams;
  const today = workDateToday();
  const from = sp.from
    ? new Date(`${sp.from}T00:00:00.000Z`)
    : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const to = sp.to
    ? new Date(`${sp.to}T00:00:00.000Z`)
    : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));

  const rows = await getTeamLeaveCalendar(user, {
    from,
    to,
    departmentId: sp.departmentId || undefined,
  });
  const departments = await prisma.department.findMany({
    where: { isActive: true, deletedAt: null },
    orderBy: { name: "asc" },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Team leave calendar"
        description="Department availability for the selected range."
      />

      <Card>
        <CardHeader>
          <span className="text-sm font-medium">Filters</span>
        </CardHeader>
        <CardBody>
          <form method="get" className="flex flex-wrap gap-2 items-end">
            <label className="text-xs text-[var(--text-muted)]">
              From
              <Input name="from" type="date" defaultValue={from.toISOString().slice(0, 10)} />
            </label>
            <label className="text-xs text-[var(--text-muted)]">
              To
              <Input name="to" type="date" defaultValue={to.toISOString().slice(0, 10)} />
            </label>
            <label className="text-xs text-[var(--text-muted)]">
              Department
              <select
                name="departmentId"
                defaultValue={sp.departmentId ?? ""}
                className="mt-1 block h-9 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] px-2 text-sm"
              >
                <option value="">All</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" size="sm">
              Apply
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <span className="text-sm font-medium">Leave in range</span>
        </CardHeader>
        <CardBody className="space-y-2 text-sm" data-testid="team-leave-calendar">
          {rows.length === 0 ? (
            <p className="text-[var(--text-muted)]">No leave in this range.</p>
          ) : (
            rows.map((r) => (
              <div key={r.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  <span className="font-medium">{r.employee.fullName}</span>
                  {" · "}
                  {r.leaveType.key} · {r.startDate.toISOString().slice(0, 10)} →{" "}
                  {r.endDate.toISOString().slice(0, 10)}
                </span>
                <Pill>{humanizeStatus(r.status)}</Pill>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}
