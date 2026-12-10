import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { getTimeHoursReport } from "@/services/timesheet/reports";
import { prisma } from "@/lib/prisma";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { weekStartMonday, COMPANY_TZ } from "@/lib/time/segments";

export default async function TimeReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    grain?: string;
    employeeId?: string;
    projectId?: string;
    taskId?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "metrics:operational") && user.roleKey === "employee") {
    // Employees may view own via timesheet:read path inside service when scoped
  }
  if (!can(user, "metrics:operational") && !can(user, "timesheet:read")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Time reports" />
        <EmptyState title="No access" description="Operational reports require permission." />
      </div>
    );
  }

  const sp = await searchParams;
  const now = new Date();
  const defaultFrom = weekStartMonday(now, COMPANY_TZ);
  const defaultTo = new Date(defaultFrom.getTime() + 6 * 86_400_000);
  const from = sp.from ? new Date(sp.from) : defaultFrom;
  const to = sp.to ? new Date(sp.to) : defaultTo;
  const grain =
    sp.grain === "weekly" || sp.grain === "monthly" ? sp.grain : "daily";

  const report = await getTimeHoursReport(user, {
    from,
    to,
    grain,
    employeeId: sp.employeeId || undefined,
    projectId: sp.projectId || undefined,
    taskId: sp.taskId || undefined,
  });

  const employees =
    can(user, "metrics:operational")
      ? await prisma.employee.findMany({
          where: { status: "active" },
          orderBy: { fullName: "asc" },
          take: 200,
        })
      : [];
  const projects = can(user, "project:read")
    ? await prisma.project.findMany({
        where: { deletedAt: null },
        orderBy: { name: "asc" },
        take: 100,
      })
    : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Time reports"
        description="Daily, weekly, and monthly hours by employee, project, and task —
          estimated versus actual, productive versus non-task, manual versus timer."
      />

      <Card>
        <CardHeader>
          <span className="font-medium text-sm">Filters</span>
        </CardHeader>
        <CardBody>
          <form className="grid gap-2 md:grid-cols-3" method="get">
            <label className="text-xs text-[var(--text-muted)]">
              From
              <Input
                name="from"
                type="date"
                defaultValue={from.toISOString().slice(0, 10)}
              />
            </label>
            <label className="text-xs text-[var(--text-muted)]">
              To
              <Input name="to" type="date" defaultValue={to.toISOString().slice(0, 10)} />
            </label>
            <label className="text-xs text-[var(--text-muted)]">
              Grain
              <select
                name="grain"
                defaultValue={grain}
                className="mt-1 w-full h-9 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] px-2 text-sm"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
            {employees.length > 0 ? (
              <label className="text-xs text-[var(--text-muted)]">
                Employee
                <select
                  name="employeeId"
                  defaultValue={sp.employeeId ?? ""}
                  className="mt-1 w-full h-9 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] px-2 text-sm"
                >
                  <option value="">All</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {projects.length > 0 ? (
              <label className="text-xs text-[var(--text-muted)]">
                Project
                <select
                  name="projectId"
                  defaultValue={sp.projectId ?? ""}
                  className="mt-1 w-full h-9 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] px-2 text-sm"
                >
                  <option value="">All</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="text-xs text-[var(--text-muted)]">
              Task id
              <Input name="taskId" defaultValue={sp.taskId ?? ""} placeholder="Optional" />
            </label>
            <div className="md:col-span-3">
              <Button type="submit" size="sm">
                Run report
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
        <Card>
          <CardBody>
            <div className="text-[var(--text-muted)] text-xs">Entries</div>
            <div className="font-mono text-lg">{report.entryCount}</div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="text-[var(--text-muted)] text-xs">Unallocated (vs expected)</div>
            <div className="font-mono text-lg">{report.unallocated.toFixed(2)}h</div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="text-[var(--text-muted)] text-xs">Submission compliance</div>
            <div className="font-mono text-sm">
              A {report.compliance.approved} · S {report.compliance.submitted} · D{" "}
              {report.compliance.draft}
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="text-[var(--text-muted)] text-xs">Rejected / correction</div>
            <div className="font-mono text-sm">
              R {report.compliance.rejected} · C {report.compliance.correction_requested}
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
        <table className="w-full text-sm">
          <thead className="bg-[var(--surface-1)] text-left">
            <tr>
              <th className="p-2">Period</th>
              <th className="p-2 text-right">Hours</th>
              <th className="p-2 text-right">Productive</th>
              <th className="p-2 text-right">Non-task</th>
              <th className="p-2 text-right">Manual</th>
              <th className="p-2 text-right">Timer</th>
              <th className="p-2 text-right">Task actual</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-center text-[var(--text-muted)]">
                  No rows for this range.
                </td>
              </tr>
            ) : (
              report.rows.map((r) => (
                <tr key={r.key} className="border-t border-[var(--border)]">
                  <td className="p-2 font-mono">{r.key}</td>
                  <td className="p-2 text-right font-mono">{r.hours.toFixed(2)}</td>
                  <td className="p-2 text-right font-mono">{r.productive.toFixed(2)}</td>
                  <td className="p-2 text-right font-mono">{r.nonTask.toFixed(2)}</td>
                  <td className="p-2 text-right font-mono">{r.manual.toFixed(2)}</td>
                  <td className="p-2 text-right font-mono">{r.timer.toFixed(2)}</td>
                  <td className="p-2 text-right font-mono">{r.actualOnTasks.toFixed(2)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
