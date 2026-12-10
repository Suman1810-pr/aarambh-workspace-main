import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import {
  listLeaveTypes,
  listMyLeave,
  listPendingLeave,
  getBalancesForEmployee,
} from "@/services/leave/crud";
import {
  applyLeaveAction,
  decideLeaveAction,
  cancelLeaveAction,
} from "@/app/actions/leave";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus } from "@/lib/format/status";
import { ApplyLeaveSheet } from "@/components/leave/apply-leave-sheet";

function BalanceRing({
  label,
  balance,
  max,
}: {
  label: string;
  balance: number;
  max: number;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((balance / max) * 100)) : 0;
  const r = 28;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <div className="flex flex-col items-center gap-1" data-testid={`balance-ring-${label}`}>
      <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden>
        <circle cx="36" cy="36" r={r} fill="none" stroke="var(--border)" strokeWidth="6" />
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="6"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 36 36)"
        />
        <text
          x="36"
          y="40"
          textAnchor="middle"
          className="fill-[var(--text)]"
          style={{ fontSize: 12, fontWeight: 600 }}
        >
          {balance}
        </text>
      </svg>
      <span className="text-xs text-[var(--text-muted)] capitalize">{label}</span>
    </div>
  );
}

export default async function LeavePage({
  searchParams,
}: {
  searchParams: Promise<{ warn?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.employeeId) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Leave" />
        <EmptyState title="No employee profile" description="Link an employee record first." />
      </div>
    );
  }

  const sp = await searchParams;
  const types = await listLeaveTypes();
  const plainTypes = types.map((t) => ({
    id: t.id,
    key: t.key,
    documentRequired: t.documentRequired,
  }));
  const balances = await getBalancesForEmployee(user.employeeId);
  const mine = await listMyLeave(user);
  const pending = can(user, "leave:approve") ? await listPendingLeave(user) : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Leave"
        description="Balances, applications, and approvals."
        actions={
          <>
            <Link
              href="/leave/team"
              className="inline-flex h-9 items-center text-sm text-[var(--accent-text)] no-underline hover:underline"
            >
              Team calendar
            </Link>
            <ApplyLeaveSheet types={plainTypes} />
          </>
        }
      />

      {sp.warn ? (
        <p className="text-sm text-[var(--warning-fg)] bg-[var(--warning-bg)] border border-[var(--warning-border)] rounded-[var(--radius-control)] px-3 py-2">
          Team conflict warning: overlapping leave with {sp.warn}. Application was still submitted.
        </p>
      ) : null}

      <Card elevated>
        <CardHeader>
          <span className="text-sm font-semibold tracking-tight">Balances</span>
        </CardHeader>
        <CardBody className="flex flex-wrap gap-4">
          {balances.map((b) => (
            <BalanceRing
              key={b.leaveType.id}
              label={b.leaveType.key}
              balance={b.balance}
              max={Number(b.leaveType.accrualDaysPerYear ?? 12) || 12}
            />
          ))}
        </CardBody>
      </Card>

      {pending.length > 0 ? (
        <Card elevated>
          <CardHeader>
            <span className="text-sm font-medium">Approver inbox</span>
          </CardHeader>
          <CardBody className="space-y-3">
            {pending.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-2 text-sm border-b border-[var(--border)] pb-2">
                <span className="font-medium">{p.employee.fullName}</span>
                <span className="text-[var(--text-muted)]">
                  {p.leaveType.key} · {String(p.dayCount)} d ·{" "}
                  {p.startDate.toISOString().slice(0, 10)} → {p.endDate.toISOString().slice(0, 10)} ·{" "}
                  {humanizeStatus(p.status)}
                </span>
                {p.status === "pending" ? (
                  <form action={decideLeaveAction} className="flex flex-wrap gap-1.5 sm:ml-auto items-center w-full sm:w-auto">
                    <input type="hidden" name="id" value={p.id} />
                    <Input name="note" placeholder="Note" className="w-full sm:w-36" />
                    <Button type="submit" name="decision" value="approved" size="sm">
                      Approve
                    </Button>
                    <Button type="submit" name="decision" value="rejected" size="sm" variant="danger">
                      Reject
                    </Button>
                    <Button
                      type="submit"
                      name="decision"
                      value="clarification_requested"
                      size="sm"
                      variant="secondary"
                    >
                      Clarify
                    </Button>
                  </form>
                ) : (
                  <Pill>{humanizeStatus(p.status)}</Pill>
                )}
              </div>
            ))}
          </CardBody>
        </Card>
      ) : null}

      <Card elevated>
        <CardHeader>
          <span className="text-sm font-semibold tracking-tight">My applications</span>
        </CardHeader>
        <CardBody className="space-y-2 text-sm">
          {mine.length === 0 ? (
            <p className="text-[var(--text-muted)]">None yet.</p>
          ) : (
            mine.map((m) => (
              <div key={m.id} className="flex flex-wrap justify-between gap-2 items-center">
                <span>
                  {m.leaveType.key} · {m.startDate.toISOString().slice(0, 10)} →{" "}
                  {m.endDate.toISOString().slice(0, 10)} · {String(m.dayCount)} d
                  {m.documentFileId ? (
                    <>
                      {" · "}
                      <a className="underline" href={`/api/leave/${m.id}/document`}>
                        doc
                      </a>
                    </>
                  ) : null}
                </span>
                <span className="flex items-center gap-2">
                  <Pill>{humanizeStatus(m.status)}</Pill>
                  {m.status === "pending" ||
                  m.status === "clarification_requested" ||
                  m.status === "approved" ? (
                    <form action={cancelLeaveAction}>
                      <input type="hidden" name="id" value={m.id} />
                      <Button type="submit" size="sm" variant="secondary">
                        Cancel
                      </Button>
                    </form>
                  ) : null}
                  {m.status === "clarification_requested" ? (
                    <form action={applyLeaveAction} className="flex gap-1">
                      <input type="hidden" name="resubmitOfId" value={m.id} />
                      <input type="hidden" name="leaveTypeId" value={m.leaveTypeId} />
                      <input
                        type="hidden"
                        name="startDate"
                        value={m.startDate.toISOString().slice(0, 10)}
                      />
                      <input
                        type="hidden"
                        name="endDate"
                        value={m.endDate.toISOString().slice(0, 10)}
                      />
                      <Button type="submit" size="sm">
                        Resubmit
                      </Button>
                    </form>
                  ) : null}
                </span>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}
