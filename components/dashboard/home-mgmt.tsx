import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  ClipboardCheck,
  ClipboardList,
  FileClock,
  Gauge,
  Palmtree,
} from "lucide-react";
import { MetricCard } from "@/components/ui/metric-card";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { Sparkline } from "@/components/dashboard/sparkline";
import type { getMgmtHome } from "@/services/dashboard/home";

type Home = Awaited<ReturnType<typeof getMgmtHome>>;

export function HomeMgmt({
  data,
  displayName,
  hello,
}: {
  data: Home;
  displayName: string;
  hello: string;
}) {
  const queues = [
    { href: "/tasks?status=overdue", label: "Overdue tasks", count: data.needsAttention.overdue },
    { href: "/reviews", label: "Reviews waiting", count: data.needsAttention.reviews },
    { href: "/timesheets", label: "Timesheets pending", count: data.needsAttention.timesheets },
    { href: "/leave", label: "Leave pending", count: data.needsAttention.leave },
    { href: "/appraisals", label: "Appraisals due", count: data.needsAttention.appraisals },
  ];

  const shortcuts = [
    { href: "/command-center", title: "Command Center", desc: "Full ops filters, workload, and health." },
    { href: "/reviews", title: "Approvals", desc: "Quality reviews waiting on you." },
    { href: "/reports", title: "Reports", desc: "Export operational and performance reports." },
    { href: "/appraisals", title: "Appraisals", desc: "Month-close and scoring." },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Welcome back, ${displayName.split(" ")[0] ?? displayName}`}
        description={hello}
        actions={<ButtonLink href="/command-center">Open Command Center</ButtonLink>}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <MetricCard
          icon={ClipboardCheck}
          label="Completed tasks"
          value={data.metrics.completed.value}
          delta={
            <span
              style={{
                color:
                  data.metrics.completed.deltaPct >= 0
                    ? "var(--success-fg)"
                    : "var(--danger-fg)",
              }}
            >
              {data.metrics.completed.deltaPct >= 0 ? "+" : ""}
              {data.metrics.completed.deltaPct.toFixed(1)}% vs prior
            </span>
          }
          spark={<Sparkline values={data.metrics.completed.spark} />}
        />
        <MetricCard
          icon={AlertTriangle}
          label="Overdue"
          value={data.metrics.overdue.value}
          href="/tasks?status=overdue"
        />
        <MetricCard
          icon={ClipboardList}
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
          icon={BarChart3}
          label="Appraisals due"
          value={data.metrics.appraisalsDue.value}
          href="/appraisals"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">Needs attention</span>
          </CardHeader>
          <CardBody className="grid gap-2">
            {queues.map((q) => (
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
            <p className="text-xs text-[var(--text-muted)] px-1 pt-1">
              At-risk deadlines (≤3d): {data.needsAttention.atRisk}
            </p>
          </CardBody>
        </Card>

        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight flex items-center gap-2">
              <Gauge className="size-4" strokeWidth={1.5} aria-hidden />
              Shortcuts
            </span>
          </CardHeader>
          <CardBody className="grid gap-2 sm:grid-cols-2">
            {shortcuts.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] p-3.5 no-underline hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)] transition-colors"
              >
                <div className="text-sm font-semibold tracking-tight text-[var(--text)]">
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
