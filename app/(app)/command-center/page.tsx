import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileClock,
  Palmtree,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { prisma } from "@/lib/prisma";
import { getCommandCenter } from "@/services/dashboard/command-center";
import { CommandCenterFilters } from "@/components/dashboard/cc-filters";
import { Sparkline } from "@/components/dashboard/sparkline";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { MetricCard } from "@/components/ui/metric-card";
import { EmptyState } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { healthTone, healthLabel } from "@/lib/work/project-health";
import { weekStartMonday, COMPANY_TZ } from "@/lib/time/segments";
import { PageHeader } from "@/components/layout/page-header";
import { PageSection } from "@/components/layout/form-panel";

export default async function CommandCenterPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    departmentId?: string;
    employeeId?: string;
    projectId?: string;
    status?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "metrics:operational")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Command Center" />
        <EmptyState
          title="Not available"
          description="Operational metrics are for leads and management."
        />
      </div>
    );
  }

  const sp = await searchParams;
  const now = new Date();
  const defaultFrom = weekStartMonday(now, COMPANY_TZ);
  const defaultTo = new Date(defaultFrom.getTime() + 27 * 86_400_000);
  const from = sp.from ? new Date(sp.from) : defaultFrom;
  const to = sp.to ? new Date(sp.to) : defaultTo;

  const data = await getCommandCenter(user, {
    from,
    to,
    departmentId: sp.departmentId || undefined,
    employeeId: sp.employeeId || undefined,
    projectId: sp.projectId || undefined,
    status: sp.status || undefined,
  });

  const deptWhere =
    user.roleKey === "team_leader"
      ? { id: { in: user.ledDepartmentIds } }
      : {};
  const [departments, employees, projects] = await Promise.all([
    prisma.department.findMany({
      where: { deletedAt: null, isActive: true, ...deptWhere },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.employee.findMany({
      where: {
        deletedAt: null,
        status: "active",
        ...(user.roleKey === "team_leader"
          ? { departmentId: { in: user.ledDepartmentIds } }
          : {}),
      },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
      take: 200,
    }),
    prisma.project.findMany({
      where: {
        deletedAt: null,
        ...(user.roleKey === "team_leader"
          ? { departmentId: { in: user.ledDepartmentIds } }
          : {}),
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
      take: 100,
    }),
  ]);

  const queueItems = [
    {
      href: "/reviews",
      label: "Reviews waiting",
      count: data.needsAttention.reviewsWaiting,
    },
    {
      href: "/timesheets",
      label: "Timesheets pending",
      count: data.needsAttention.timesheetsPending,
    },
    {
      href: "/leave",
      label: "Leave pending",
      count: data.needsAttention.leavePending,
    },
    {
      href: "/appraisals",
      label: "Appraisals due",
      count: data.needsAttention.appraisalsDue,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Command Center"
        description={
          user.roleKey === "team_leader"
            ? "Scoped to departments you lead."
            : "Management operational overview with sticky URL filters."
        }
        actions={
          <ButtonLink href="/reviews">Open approvals</ButtonLink>
        }
      />

      <CommandCenterFilters
        from={from.toISOString().slice(0, 10)}
        to={to.toISOString().slice(0, 10)}
        departmentId={sp.departmentId}
        employeeId={sp.employeeId}
        projectId={sp.projectId}
        status={sp.status}
        departments={departments}
        employees={employees}
        projects={projects}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <MetricCard
          icon={CheckCircle2}
          label="Completed tasks"
          value={data.metrics.completed.value}
          delta={
            data.metrics.completed.deltaPct != null ? (
              <span
                style={{
                  color:
                    data.metrics.completed.deltaPct >= 0
                      ? "var(--success-fg)"
                      : "var(--danger-fg)",
                }}
              >
                {data.metrics.completed.deltaPct >= 0 ? "+" : ""}
                {data.metrics.completed.deltaPct.toFixed(1)}% vs prior period
              </span>
            ) : undefined
          }
          spark={<Sparkline values={data.metrics.completed.spark} />}
        />
        <MetricCard
          icon={AlertTriangle}
          label="Overdue"
          value={data.metrics.overdue.value}
          href="/tasks?status=overdue"
          supporting="Open past deadline"
        />
        <MetricCard
          icon={ClipboardCheck}
          label="In review"
          value={data.metrics.inReview.value}
          href="/reviews"
        />
        <MetricCard
          icon={FileClock}
          label="Timesheets pending"
          value={data.metrics.pendingTimesheets.value}
          href="/timesheets"
        />
        <MetricCard
          icon={Palmtree}
          label="Leave pending"
          value={data.metrics.pendingLeave.value}
          href="/leave"
        />
        <MetricCard
          icon={ClipboardList}
          label="Appraisals due"
          value={data.metrics.appraisalsDue.value}
          href="/appraisals"
        />
      </div>

      <PageSection title="Needs attention" description="Queues that need a decision today.">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card elevated>
            <CardHeader>
              <Link
                href="/tasks?status=overdue"
                className="text-sm font-semibold tracking-tight no-underline hover:underline"
              >
                Overdue tasks ({data.needsAttention.overdueTasks.length})
              </Link>
            </CardHeader>
            <CardBody className="grid gap-1.5">
              {data.needsAttention.overdueTasks.slice(0, 8).map((t) => (
                <Link
                  key={t.id}
                  href={`/tasks/${t.id}`}
                  className="flex justify-between gap-3 rounded-[var(--radius-control)] px-2 py-2 text-sm no-underline hover:bg-[var(--surface-2)] transition-colors"
                >
                  <span className="font-medium truncate">{t.code}</span>
                  <span className="font-mono text-xs text-[var(--text-muted)] shrink-0">
                    {t.currentDeadline?.toISOString().slice(0, 10)}
                  </span>
                </Link>
              ))}
              {data.needsAttention.overdueTasks.length === 0 ? (
                <div className="px-2 py-3 text-sm text-[var(--text-muted)]">
                  Nothing overdue.{" "}
                  <Link href="/tasks" className="text-[var(--accent-text)]">
                    Browse tasks
                  </Link>
                </div>
              ) : null}
            </CardBody>
          </Card>

          <Card elevated>
            <CardHeader>
              <span className="text-sm font-semibold tracking-tight">Approval queues</span>
            </CardHeader>
            <CardBody className="grid gap-2">
              {queueItems.map((q) => (
                <Link
                  key={q.href}
                  href={q.href}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] px-3.5 py-3 no-underline hover:border-[var(--border-strong)] transition-colors"
                >
                  <span className="text-sm font-medium text-[var(--text)]">{q.label}</span>
                  <span className="inline-flex min-w-7 h-7 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xs font-semibold tabular-nums text-[var(--accent-text)]">
                    {q.count}
                  </span>
                </Link>
              ))}
              <p className="pt-1 text-xs text-[var(--text-muted)] px-1">
                At-risk deadlines (≤3d): {data.needsAttention.atRiskDeadlines.length}
              </p>
            </CardBody>
          </Card>
        </div>
      </PageSection>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">Department comparison</span>
          </CardHeader>
          <CardBody className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--text-muted)]">
                  <th className="pb-2 font-medium">Dept</th>
                  <th className="pb-2 font-medium">Open</th>
                  <th className="pb-2 font-medium">Done</th>
                  <th className="pb-2 font-medium w-[40%]">Mix</th>
                </tr>
              </thead>
              <tbody>
                {data.departmentComparison.map((d) => {
                  const total = d.open + d.completed || 1;
                  const donePct = Math.round((d.completed / total) * 100);
                  return (
                    <tr key={d.id} className="border-t border-[var(--border)]">
                      <td className="py-2.5 pr-2">{d.name}</td>
                      <td className="py-2.5 font-mono tabular-nums text-[var(--text-muted)]">
                        {d.open}
                      </td>
                      <td className="py-2.5 font-mono tabular-nums">{d.completed}</td>
                      <td className="py-2.5">
                        <div
                          className="h-2 rounded-full bg-[var(--surface-3)] overflow-hidden"
                          title={`${donePct}% completed`}
                        >
                          <div
                            className="h-full rounded-full bg-[var(--accent)]"
                            style={{ width: `${donePct}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardBody>
        </Card>

        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">Workload heatmap</span>
          </CardHeader>
          <CardBody className="grid gap-2">
            {data.workload.slice(0, 18).map((w) => {
              const util = Math.min(1, Math.max(0, w.utilization));
              const heat =
                util < 0.25
                  ? "var(--heat-0)"
                  : util < 0.5
                    ? "var(--heat-1)"
                    : util < 0.75
                      ? "var(--heat-2)"
                      : util < 1
                        ? "var(--heat-3)"
                        : "var(--heat-4)";
              return (
                <div
                  key={w.employeeId}
                  className="grid grid-cols-[1fr_auto] gap-3 text-sm items-center"
                >
                  <div className="truncate">{w.name}</div>
                  <div
                    className="h-2.5 w-28 rounded-full"
                    style={{
                      background: `linear-gradient(90deg, ${heat} ${util * 100}%, var(--surface-3) 0)`,
                    }}
                    title={`${w.hours.toFixed(1)}h / ${w.capacity.toFixed(1)}h`}
                  />
                </div>
              );
            })}
            {data.workload.length === 0 ? (
              <div className="text-sm text-[var(--text-muted)]">
                No workload in this window.{" "}
                <Link href="/reports/workload" className="text-[var(--accent-text)]">
                  Open workload report
                </Link>
              </div>
            ) : null}
          </CardBody>
        </Card>
      </div>

      <PageSection title="Project health" description="Open vs overdue by project.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.projectHealth.slice(0, 9).map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`} className="no-underline group">
              <Card
                elevated
                className="transition-shadow duration-[var(--dur-fast)] group-hover:shadow-[var(--shadow-2)] h-full"
              >
                <CardHeader className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold truncate tracking-tight">{p.name}</span>
                  <Pill tone={healthTone(p.health)}>{healthLabel(p.health)}</Pill>
                </CardHeader>
                <CardBody className="text-xs text-[var(--text-muted)] font-mono pt-0">
                  open {p.open} · overdue {p.overdue}
                </CardBody>
              </Card>
            </Link>
          ))}
          {data.projectHealth.length === 0 ? (
            <EmptyState
              title="No projects in scope"
              description="Adjust filters or create a project to track health here."
              action={{ href: "/projects", label: "Go to projects" }}
            />
          ) : null}
        </div>
      </PageSection>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">Top performers (published)</span>
          </CardHeader>
          <CardBody className="grid gap-1">
            {data.performers.length === 0 ? (
              <span className="text-sm text-[var(--text-muted)]">No published appraisals</span>
            ) : (
              data.performers.map((p) => (
                <div
                  key={p.employeeId}
                  className="flex justify-between gap-3 rounded-[var(--radius-control)] px-2 py-2 hover:bg-[var(--surface-2)]"
                >
                  <span className="text-sm">{p.name}</span>
                  <span className="font-mono text-sm tabular-nums text-[var(--text-muted)]">
                    {p.score?.toFixed(1) ?? "—"} {p.grade ?? ""}
                  </span>
                </div>
              ))
            )}
          </CardBody>
        </Card>
        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">Needing support (published)</span>
          </CardHeader>
          <CardBody className="grid gap-1">
            {data.needingSupport.length === 0 ? (
              <span className="text-sm text-[var(--text-muted)]">No published appraisals</span>
            ) : (
              data.needingSupport.map((p) => (
                <div
                  key={p.employeeId}
                  className="flex justify-between gap-3 rounded-[var(--radius-control)] px-2 py-2 hover:bg-[var(--surface-2)]"
                >
                  <span className="text-sm">{p.name}</span>
                  <span className="font-mono text-sm tabular-nums text-[var(--text-muted)]">
                    {p.score?.toFixed(1) ?? "—"} {p.grade ?? ""}
                  </span>
                </div>
              ))
            )}
            {data.liveTop.length > 0 ? (
              <div className="pt-3 border-t border-[var(--border)] mt-2">
                <div className="text-xs font-medium text-[var(--text-muted)] mb-1.5 px-2">
                  Live KPI (mgmt)
                </div>
                {data.liveTop.map((p, i) => (
                  <div
                    key={`live-${p.employeeId}-${i}`}
                    className="flex justify-between gap-3 px-2 py-1.5 text-sm"
                  >
                    <span>{p.name}</span>
                    <span className="font-mono tabular-nums text-[var(--text-muted)]">
                      {p.score?.toFixed(1) ?? "—"}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
