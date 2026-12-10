import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { prisma } from "@/lib/prisma";
import { acknowledgeAppraisalAction } from "@/app/actions/appraisal";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/ui/pill";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus } from "@/lib/format/status";

export default async function MyAppraisalPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.employeeId) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="My appraisal" />
        <EmptyState title="No employee profile" description="Link an employee record first." />
      </div>
    );
  }

  const published = await prisma.monthlyAppraisal.findMany({
    where: {
      employeeId: user.employeeId,
      status: { in: ["published", "acknowledged"] },
    },
    include: {
      feedback: { where: { visibleToEmployee: true } },
      adjustments: false,
      evaluation: false,
    },
    orderBy: { periodMonth: "desc" },
  });

  const latest = published[0];
  const trend = published
    .slice(0, 6)
    .reverse()
    .map((p) => ({
      month: p.periodMonth,
      score: Number(p.finalScore ?? 0),
      grade: p.grade,
    }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="My appraisal"
        description="Published results only — no live scores or rankings."
        actions={
          can(user, "kpi:read_live") || can(user, "appraisal:calculate") ? (
            <Link
              href="/appraisals"
              className="inline-flex h-9 items-center text-sm text-[var(--accent-text)] no-underline hover:underline"
            >
              Team appraisals
            </Link>
          ) : null
        }
      />

      {!latest ? (
        <EmptyState
          title="Nothing published yet"
          description="When Management publishes your appraisal, it appears here."
        />
      ) : (
        <>
          <Card>
            <CardHeader className="flex justify-between">
              <span className="text-sm font-medium">{latest.periodMonth}</span>
              <Pill>{humanizeStatus(latest.status)}</Pill>
            </CardHeader>
            <CardBody>
              <p className="text-3xl font-semibold tracking-tight">
                {String(latest.finalScore)}{" "}
                <span className="text-lg text-[var(--text-muted)]">{latest.grade}</span>
              </p>
              <p className="text-sm text-[var(--text-muted)] mt-2">
                Coverage {String(latest.coveragePct)}%. This is your official published snapshot.
              </p>
              <Link
                href={`/appraisals/${latest.id}`}
                className="text-sm underline mt-2 inline-block"
              >
                Open narrative detail
              </Link>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <span className="text-sm font-medium">Trend</span>
            </CardHeader>
            <CardBody className="flex flex-wrap gap-3 text-sm">
              {trend.map((t) => (
                <div key={t.month} className="text-center">
                  <div className="font-mono font-medium">{t.score.toFixed(1)}</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {t.month} · {t.grade}
                  </div>
                </div>
              ))}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <span className="text-sm font-medium">Strengths &amp; improvement</span>
            </CardHeader>
            <CardBody className="space-y-2 text-sm">
              {latest.feedback.length === 0 ? (
                <p className="text-[var(--text-muted)]">No manager notes yet.</p>
              ) : (
                latest.feedback.map((f) => (
                  <div key={f.id}>
                    <Pill>{humanizeStatus(f.kind)}</Pill> {f.body}
                  </div>
                ))
              )}
            </CardBody>
          </Card>

          {latest.status === "published" ? (
            <Card>
              <CardHeader>
                <span className="text-sm font-medium">Acknowledge</span>
              </CardHeader>
              <CardBody>
                <form action={acknowledgeAppraisalAction} className="grid gap-2">
                  <input type="hidden" name="appraisalId" value={latest.id} />
                  <Input name="comment" placeholder="Optional comment" aria-label="Comment" />
                  <Button type="submit" className="w-fit">
                    Acknowledge
                  </Button>
                </form>
              </CardBody>
            </Card>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">
              Acknowledged{latest.acknowledgedAt ? ` on ${latest.acknowledgedAt.toISOString()}` : ""}.
              {latest.employeeComment ? ` Your note: ${latest.employeeComment}` : ""}
            </p>
          )}
        </>
      )}
    </div>
  );
}
