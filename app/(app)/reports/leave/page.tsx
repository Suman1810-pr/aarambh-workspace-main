import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { getLeaveReport } from "@/services/leave/crud";
import { prisma } from "@/lib/prisma";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { weekStartMonday, COMPANY_TZ } from "@/lib/time/segments";

export default async function LeaveReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; departmentId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "metrics:operational") && !can(user, "leave:read")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Leave reports" />
        <EmptyState title="No access" description="Leave reports require permission." />
      </div>
    );
  }

  const sp = await searchParams;
  const defaultFrom = weekStartMonday(new Date(), COMPANY_TZ);
  const defaultTo = new Date();
  const from = sp.from ? new Date(sp.from) : defaultFrom;
  const to = sp.to ? new Date(sp.to) : defaultTo;
  const report = await getLeaveReport(user, {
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
        title="Leave reports"
        description="Usage by type, balances, and approval lag."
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
          <span className="text-sm font-medium">Usage by type</span>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {report.usageByType.length === 0 ? (
            <p className="text-[var(--text-muted)]">No approved leave in range.</p>
          ) : (
            report.usageByType.map((u) => (
              <div key={u.key} className="flex justify-between">
                <span className="capitalize font-medium">{u.key}</span>
                <span>
                  {u.count} apps · {u.days} days
                </span>
              </div>
            ))
          )}
          <p className="text-xs text-[var(--text-muted)] pt-2">
            Avg approval lag:{" "}
            {report.avgApprovalLagHours != null ? `${report.avgApprovalLagHours} h` : "n/a"}
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <span className="text-sm font-medium">Balances</span>
        </CardHeader>
        <CardBody className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[var(--text-muted)] border-b border-[var(--border)]">
                <th className="py-2">Employee</th>
                <th>Balances</th>
              </tr>
            </thead>
            <tbody>
              {report.balances.map((b) => (
                <tr key={b.employee.id} className="border-b border-[var(--border)]">
                  <td className="py-2 font-medium">{b.employee.fullName}</td>
                  <td>
                    {b.balances
                      .map((x) => `${x.leaveType.key}: ${x.balance}`)
                      .join(" · ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
