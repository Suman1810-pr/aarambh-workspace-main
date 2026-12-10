import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/permissions/can";
import { getAppraisal } from "@/services/appraisal/workflow";
import {
  openReviewAction,
  adjustAppraisalAction,
  approveAppraisalAction,
  publishAppraisalAction,
  addFeedbackAction,
} from "@/app/actions/appraisal";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/ui/pill";
import { AppError } from "@/lib/errors";
import { PageHeader } from "@/components/layout/page-header";
import { humanizeStatus } from "@/lib/format/status";

function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const pct = Math.min(100, Math.max(0, score));
  const r = 42;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <div className="flex items-center gap-4" data-testid="score-anatomy-ring">
      <svg width="112" height="112" viewBox="0 0 112 112" aria-hidden>
        <circle cx="56" cy="56" r={r} fill="none" stroke="var(--border)" strokeWidth="8" />
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="8"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 56 56)"
        />
        <text
          x="56"
          y="52"
          textAnchor="middle"
          fill="var(--text)"
          style={{ fontSize: 18, fontWeight: 600 }}
        >
          {score.toFixed(2)}
        </text>
        <text x="56" y="70" textAnchor="middle" style={{ fontSize: 12 }} fill="var(--text-muted)">
          {grade}
        </text>
      </svg>
    </div>
  );
}

export default async function AppraisalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  let appraisal;
  try {
    appraisal = await getAppraisal(user, id);
  } catch (e) {
    if (e instanceof AppError && (e.status === 403 || e.status === 404)) notFound();
    throw e;
  }

  const score = Number(appraisal.finalScore ?? 0);
  const grade = appraisal.grade ?? "—";
  const components = appraisal.evaluation?.components ?? [];
  const live = can(user, "kpi:read_live") || can(user, "appraisal:calculate");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Score Anatomy · ${appraisal.employee.fullName}`}
        description={appraisal.periodMonth}
        actions={
          <>
            <Pill>{humanizeStatus(appraisal.status)}</Pill>
            {appraisal.evaluation?.needsManualReview ? <Pill>provisional</Pill> : null}
            {appraisal.coveragePct != null ? (
              <span className="text-xs text-[var(--text-muted)]">
                coverage {String(appraisal.coveragePct)}%
              </span>
            ) : null}
          </>
        }
      />

      <Card>
        <CardBody className="flex flex-wrap gap-6 items-center">
          <ScoreRing score={score} grade={grade} />
          <div className="text-sm text-[var(--text-muted)]">
            Evaluation v{appraisal.evaluation?.version ?? "—"} · formula{" "}
            {appraisal.evaluation?.formulaVersion ?? "v1"}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <span className="text-sm font-medium">KPI rows</span>
        </CardHeader>
        <CardBody className="space-y-3" data-testid="score-anatomy-rows">
          {components.map((c) => (
            <details key={c.id} className="border border-[var(--border)] rounded-[var(--radius-control)] p-3">
              <summary className="cursor-pointer text-sm font-medium flex flex-wrap gap-2">
                <span>{c.kpiDefinition.name}</span>
                <Pill>{humanizeStatus(c.state)}</Pill>
                {c.normalisedScore != null ? (
                  <span className="text-[var(--text-muted)]">
                    {String(c.normalisedScore)} · w {String(c.weight)}
                    {c.contribution != null ? ` · contrib ${String(c.contribution)}` : ""}
                  </span>
                ) : null}
              </summary>
              <div className="mt-2 text-xs space-y-1 text-[var(--text-muted)]">
                <p>
                  <span className="font-medium text-[var(--text)]">Formula:</span>{" "}
                  {c.formulaText}
                </p>
                <p>
                  Raw: {c.rawValue != null ? String(c.rawValue) : "—"}
                </p>
                <pre className="overflow-x-auto bg-[var(--surface-1)] p-2 rounded">
                  {JSON.stringify(c.sources ?? {}, null, 2)}
                </pre>
              </div>
            </details>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <span className="text-sm font-medium">Adjustment timeline</span>
        </CardHeader>
        <CardBody className="space-y-2 text-sm" data-testid="adjustment-timeline">
          {appraisal.adjustments.length === 0 ? (
            <p className="text-[var(--text-muted)]">No adjustments.</p>
          ) : (
            appraisal.adjustments.map((a) => (
              <div key={a.id}>
                {String(a.previousScore)} → {String(a.revisedScore)} · {a.reason}
                <span className="text-[var(--text-muted)]">
                  {" "}
                  · {a.author.fullName} · {a.createdAt.toISOString()}
                </span>
              </div>
            ))
          )}
        </CardBody>
      </Card>

      {live ? (
        <Card>
          <CardHeader>
            <span className="text-sm font-medium">Workflow actions</span>
          </CardHeader>
          <CardBody className="flex flex-wrap gap-2">
            <form action={openReviewAction}>
              <input type="hidden" name="id" value={appraisal.id} />
              <Button type="submit" size="sm" variant="secondary">
                Open review
              </Button>
            </form>
            <form action={adjustAppraisalAction} className="flex flex-wrap gap-2 items-end">
              <input type="hidden" name="appraisalId" value={appraisal.id} />
              <input type="hidden" name="previousScore" value={score} />
              <Input
                name="revisedScore"
                type="number"
                step="0.01"
                defaultValue={score}
                aria-label="Revised score"
                className="w-28"
              />
              <Input name="reason" required placeholder="Reason" aria-label="Reason" />
              <Button type="submit" size="sm">
                Adjust
              </Button>
            </form>
            <form action={approveAppraisalAction} className="flex flex-wrap gap-2 items-end">
              <input type="hidden" name="appraisalId" value={appraisal.id} />
              <Input name="justification" placeholder="Coverage justification" className="w-full sm:w-48" />
              <Button type="submit" size="sm">
                Approve
              </Button>
            </form>
            <form action={publishAppraisalAction}>
              <input type="hidden" name="appraisalId" value={appraisal.id} />
              <Button type="submit" size="sm">
                Publish
              </Button>
            </form>
          </CardBody>
        </Card>
      ) : null}

      {live ? (
        <Card>
          <CardHeader>
            <span className="text-sm font-medium">Feedback</span>
          </CardHeader>
          <CardBody>
            <form action={addFeedbackAction} className="grid gap-2 md:grid-cols-3">
              <input type="hidden" name="appraisalId" value={appraisal.id} />
              <select
                name="kind"
                className="h-8 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-1)] px-2 text-sm"
              >
                <option value="strength">Strength</option>
                <option value="improvement">Improvement</option>
                <option value="comment">Comment</option>
              </select>
              <Input name="body" required placeholder="Feedback" className="md:col-span-2" />
              <Button type="submit" className="w-fit">
                Add
              </Button>
            </form>
            <ul className="mt-3 space-y-1 text-sm">
              {appraisal.feedback.map((f) => (
                <li key={f.id}>
                  <Pill>{humanizeStatus(f.kind)}</Pill> {f.body}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
