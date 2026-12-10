import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { getQualityReport } from "@/services/quality/reports";
import { prisma } from "@/lib/prisma";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { REWORK_REASON_LABELS, type ReworkReasonCode } from "@/lib/quality/rework-reasons";
import { weekStartMonday, COMPANY_TZ } from "@/lib/time/segments";

export default async function QualityReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; departmentId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "metrics:operational") && !can(user, "quality:review")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Quality reports" />
        <EmptyState title="No access" description="Quality reports require permission." />
      </div>
    );
  }

  const sp = await searchParams;
  const defaultFrom = weekStartMonday(new Date(), COMPANY_TZ);
  const defaultTo = new Date();
  const from = sp.from ? new Date(sp.from) : defaultFrom;
  const to = sp.to ? new Date(sp.to) : defaultTo;

  const report = await getQualityReport(user, {
    from,
    to,
    departmentId: sp.departmentId || undefined,
  });

  const departments = await prisma.department.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Quality reports"
        description="First-pass yield, average scores, and rework cause analysis."
      />

      <Card>
        <CardHeader>
          <span className="font-medium text-sm">Filters</span>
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
              Run
            </Button>
          </form>
        </CardBody>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
        <Card>
          <CardBody>
            <div className="text-xs text-[var(--text-muted)]">Reviews</div>
            <div className="font-mono text-lg">{report.reviewCount}</div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="text-xs text-[var(--text-muted)]">First-pass yield</div>
            <div className="font-mono text-lg">
              {report.firstPassYield == null
                ? "—"
                : `${(report.firstPassYield * 100).toFixed(0)}%`}
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="text-xs text-[var(--text-muted)]">Avg score</div>
            <div className="font-mono text-lg">{report.avgScore.toFixed(2)}</div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="text-xs text-[var(--text-muted)]">Cause overrides</div>
            <div className="font-mono text-lg">{report.overrides}</div>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <span className="font-medium text-sm">By department</span>
          </CardHeader>
          <CardBody className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[var(--text-muted)]">
                  <th className="p-1">Department</th>
                  <th className="p-1 text-right">Reviews</th>
                  <th className="p-1 text-right">Avg</th>
                </tr>
              </thead>
              <tbody>
                {report.byDepartment.map((r) => (
                  <tr key={r.departmentId} className="border-t border-[var(--border)]">
                    <td className="p-1">{r.name}</td>
                    <td className="p-1 text-right font-mono">{r.count}</td>
                    <td className="p-1 text-right font-mono">{r.avgScore.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <span className="font-medium text-sm">Rework by reason</span>
          </CardHeader>
          <CardBody className="space-y-2 text-sm">
            <p className="text-xs text-[var(--text-muted)]">
              Employee-caused {report.employeeCaused} · Not employee-caused{" "}
              {report.notEmployeeCaused}
            </p>
            <ul className="space-y-1">
              {report.reworkByReason.map((r) => (
                <li key={r.code} className="flex justify-between">
                  <span>
                    {REWORK_REASON_LABELS[r.code as ReworkReasonCode] ?? r.code}
                  </span>
                  <span className="font-mono">{r.count}</span>
                </li>
              ))}
              {report.reworkByReason.length === 0 ? (
                <li className="text-[var(--text-muted)]">No rework in range.</li>
              ) : null}
            </ul>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
