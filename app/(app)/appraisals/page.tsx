import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { listAppraisals, monthCloseChecklist } from "@/services/appraisal/workflow";
import { prisma } from "@/lib/prisma";
import {
  calculateAppraisalAction,
  upsertRatingAction,
} from "@/app/actions/appraisal";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus } from "@/lib/format/status";

export default async function AppraisalsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const now = new Date();
  const periodMonth =
    sp.period ??
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const live = can(user, "kpi:read_live") || can(user, "appraisal:calculate");
  if (!live && !can(user, "appraisal:read_published")) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Appraisals" />
        <EmptyState title="No access" description="Appraisal permission required." />
      </div>
    );
  }

  const appraisals = await listAppraisals(user, { periodMonth });
  const checklist = live ? await monthCloseChecklist(user, periodMonth) : [];
  const employees = live
    ? await prisma.employee.findMany({
        where: { status: "active", deletedAt: null },
        orderBy: { fullName: "asc" },
        select: { id: true, fullName: true },
      })
    : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Appraisals"
        description="Month-close, Score Anatomy, and publish workflow."
        actions={
          <>
            <form method="get" className="flex gap-2 items-center">
              <Input
                name="period"
                defaultValue={periodMonth}
                placeholder="YYYY-MM"
                className="w-28"
                aria-label="Period"
              />
              <Button type="submit" size="sm" variant="secondary">
                Go
              </Button>
            </form>
            {user.employeeId ? (
              <Link
                href="/my-appraisal"
                className="inline-flex h-9 items-center text-sm text-[var(--accent-text)] no-underline hover:underline"
              >
                My published
              </Link>
            ) : null}
            {can(user, "kpi:configure") ? (
              <Link
                href="/settings/kpi"
                className="inline-flex h-9 items-center text-sm text-[var(--accent-text)] no-underline hover:underline"
              >
                KPI settings
              </Link>
            ) : null}
            {can(user, "kpi:configure") || can(user, "appraisal:calculate") ? (
              <Link
                href="/appraisals/targets"
                className="inline-flex h-9 items-center text-sm text-[var(--accent-text)] no-underline hover:underline"
              >
                Targets
              </Link>
            ) : null}
          </>
        }
      />

      {live ? (
        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">Calculate</span>
          </CardHeader>
          <CardBody>
            <form action={calculateAppraisalAction} className="flex flex-wrap gap-2 items-end">
              <input type="hidden" name="periodMonth" value={periodMonth} />
              <select
                name="employeeId"
                required
                className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
                aria-label="Employee"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
              <Button type="submit">Calculate evaluation</Button>
            </form>
            <form action={upsertRatingAction} className="flex flex-wrap gap-2 items-end mt-3">
              <input type="hidden" name="periodMonth" value={periodMonth} />
              <select
                name="employeeId"
                required
                className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
                aria-label="Employee rating"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
              <Input name="rating" type="number" min={1} max={5} defaultValue={4} aria-label="Rating" />
              <Button type="submit" variant="secondary" size="sm">
                Save manager rating
              </Button>
            </form>
          </CardBody>
        </Card>
      ) : null}

      {live && checklist.length > 0 ? (
        <Card elevated>
          <CardHeader>
            <span className="text-sm font-semibold tracking-tight">
              Month-close checklist · {periodMonth}
            </span>
          </CardHeader>
          <CardBody className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[var(--text-muted)] border-b border-[var(--border)]">
                  <th className="py-2">Employee</th>
                  <th>Target</th>
                  <th>Rating</th>
                  <th>Calculated</th>
                  <th>Review flag</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {checklist.map((r) => (
                  <tr key={r.employee.id} className="border-b border-[var(--border)]">
                    <td className="py-2 font-medium">{r.employee.fullName}</td>
                    <td>{r.targetLocked ? "✓" : "—"}</td>
                    <td>{r.ratingEntered ? "✓" : "—"}</td>
                    <td>{r.calculated ? "✓" : "—"}</td>
                    <td>{r.needsManualReview ? "flag" : "—"}</td>
                    <td>
                      <Pill>{humanizeStatus(r.status)}</Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      ) : null}

      <Card elevated>
        <CardHeader>
          <span className="text-sm font-semibold tracking-tight">Appraisals</span>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {appraisals.length === 0 ? (
            <p className="text-[var(--text-muted)]">None for this period.</p>
          ) : (
            appraisals.map((a) => (
              <div key={a.id} className="flex flex-wrap justify-between gap-2 items-center">
                <span>
                  <Link href={`/appraisals/${a.id}`} className="font-medium underline">
                    {a.employee.fullName}
                  </Link>
                  {" · "}
                  {a.periodMonth}
                  {a.finalScore != null ? ` · ${String(a.finalScore)} ${a.grade}` : ""}
                </span>
                <Pill>{humanizeStatus(a.status)}</Pill>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}
