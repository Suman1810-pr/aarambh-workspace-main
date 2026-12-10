import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { getAttendanceReport } from "@/services/attendance/crud";
import { prisma } from "@/lib/prisma";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";

export default async function AttendanceReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string; departmentId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!can(user, "metrics:operational") && !can(user, "attendance:read")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Attendance reports" />
        <EmptyState title="No access" description="Attendance reports require permission." />
      </div>
    );
  }

  const sp = await searchParams;
  const now = new Date();
  const year = Number(sp.year) || now.getFullYear();
  const month = Number(sp.month) || now.getMonth() + 1;
  const report = await getAttendanceReport(user, {
    year,
    month,
    departmentId: sp.departmentId || undefined,
  });
  const departments = await prisma.department.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Attendance reports"
        description="Monthly Present / Late / Half / Absent / Leave / Off / Holiday by employee."
      />

      <Card>
        <CardHeader>
          <span className="text-sm font-medium">Filters</span>
        </CardHeader>
        <CardBody>
          <form method="get" className="flex flex-wrap gap-2 items-end">
            <label className="text-xs text-[var(--text-muted)]">
              Year
              <Input name="year" type="number" defaultValue={year} />
            </label>
            <label className="text-xs text-[var(--text-muted)]">
              Month
              <Input name="month" type="number" min={1} max={12} defaultValue={month} />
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
        <CardBody className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[var(--text-muted)] border-b border-[var(--border)]">
                <th className="py-2 pr-2">Employee</th>
                <th>Present</th>
                <th>Late</th>
                <th>Half</th>
                <th>Absent</th>
                <th>Leave</th>
                <th>Off</th>
                <th>Holiday</th>
              </tr>
            </thead>
            <tbody>
              {report.map((r) => (
                <tr key={r.employee.id} className="border-b border-[var(--border)]">
                  <td className="py-2 pr-2 font-medium">{r.employee.fullName}</td>
                  <td>{r.counts.present}</td>
                  <td>{r.counts.late}</td>
                  <td>{r.counts.half_day}</td>
                  <td>{r.counts.absent}</td>
                  <td>{r.counts.on_leave}</td>
                  <td>{r.counts.weekly_off}</td>
                  <td>{r.counts.holiday}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
