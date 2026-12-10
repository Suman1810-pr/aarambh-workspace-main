"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { completeReviewAction } from "@/app/actions/quality";
import { REWORK_REASON_CODES, REWORK_REASON_LABELS } from "@/lib/quality/rework-reasons";
import { reviewOverallFromStars } from "@/lib/quality/score";

export type WorkspaceCriterion = { id: string; name: string };
export type WorkspaceEvidence = {
  id: string;
  type: string;
  url: string | null;
  fileAssetId: string | null;
  mimeType?: string | null;
  originalName?: string | null;
};
export type WorkspaceAssignee = { id: string; fullName: string };

export function ReviewWorkspace({
  taskId,
  taskTitle,
  version,
  departmentName,
  criteria,
  evidence,
  assignees,
  prevTaskId,
  nextTaskId,
  canOverride,
}: {
  taskId: string;
  taskTitle: string;
  version: number;
  departmentName: string;
  criteria: WorkspaceCriterion[];
  evidence: WorkspaceEvidence[];
  assignees: WorkspaceAssignee[];
  prevTaskId?: string | null;
  nextTaskId?: string | null;
  canOverride: boolean;
}) {
  const router = useRouter();
  const [focusIdx, setFocusIdx] = useState(0);
  const [stars, setStars] = useState<Record<string, number>>(() =>
    Object.fromEntries(criteria.map((c) => [c.id, 4])),
  );
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [decision, setDecision] = useState<"approved" | "rework">("approved");
  const [reasonCode, setReasonCode] = useState<string>("poor_quality");

  const live = useMemo(() => {
    const vals = criteria.map((c) => stars[c.id] ?? 4);
    try {
      return reviewOverallFromStars(vals);
    } catch {
      return { overallStars: "0", overallScore: "0" };
    }
  }, [criteria, stars]);

  const setStar = useCallback(
    (n: number) => {
      const c = criteria[focusIdx];
      if (!c) return;
      setStars((s) => ({ ...s, [c.id]: n }));
    },
    [criteria, focusIdx],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key >= "1" && e.key <= "5") {
        e.preventDefault();
        setStar(Number(e.key));
        return;
      }
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        setFocusIdx((i) => Math.min(criteria.length - 1, i + 1));
      }
      if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        setFocusIdx((i) => Math.max(0, i - 1));
      }
      if (e.key === "n" && nextTaskId) {
        e.preventDefault();
        router.push(`/reviews/${nextTaskId}`);
      }
      if (e.key === "p" && prevTaskId) {
        e.preventDefault();
        router.push(`/reviews/${prevTaskId}`);
      }
      if (e.key === "Escape") setLightbox(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [criteria.length, nextTaskId, prevTaskId, router, setStar]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr] min-h-[70vh]">
      <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium">Evidence</h2>
          <div className="flex gap-1">
            {prevTaskId ? (
              <Link
                href={`/reviews/${prevTaskId}`}
                className="text-xs px-2 py-1 border border-[var(--border)] rounded-[var(--radius-control)]"
              >
                Previous
              </Link>
            ) : null}
            {nextTaskId ? (
              <Link
                href={`/reviews/${nextTaskId}`}
                className="text-xs px-2 py-1 border border-[var(--border)] rounded-[var(--radius-control)]"
              >
                Next
              </Link>
            ) : null}
          </div>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          {departmentName} · Keys 1–5 rate focused criterion · n/p next/prev
        </p>
        {evidence.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No evidence attached.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {evidence.map((e) => {
              const href = e.fileAssetId
                ? `/api/evidence/${e.id}/file`
                : e.url ?? "#";
              const isImage =
                e.mimeType?.startsWith("image/") ||
                e.type === "screenshot" ||
                /\.(png|jpe?g|gif|webp)$/i.test(e.url ?? "");
              return (
                <li
                  key={e.id}
                  className="border border-[var(--border)] rounded-[var(--radius-control)] overflow-hidden"
                >
                  {isImage && e.fileAssetId ? (
                    <button
                      type="button"
                      className="block w-full"
                      onClick={() => setLightbox(href)}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={href}
                        alt={e.originalName ?? e.type}
                        className="w-full h-36 object-cover bg-[var(--surface-0)]"
                      />
                    </button>
                  ) : (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="block p-3 text-sm break-all"
                    >
                      <span className="text-xs text-[var(--text-muted)] uppercase">
                        {e.type}
                      </span>
                      <div>{e.originalName ?? e.url ?? "Open"}</div>
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-1)] p-4 lg:sticky lg:top-4 h-fit space-y-3">
        <div>
          <h1 className="text-base font-semibold tracking-tight">{taskTitle}</h1>
          <p className="text-xs text-[var(--text-muted)] font-mono">
            Score {live.overallScore} (avg {live.overallStars} × 20)
          </p>
        </div>

        <form action={completeReviewAction} className="space-y-3">
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="version" value={version} />
          {nextTaskId ? <input type="hidden" name="nextTaskId" value={nextTaskId} /> : null}
          <input type="hidden" name="decision" value={decision} />

          <div className="space-y-2">
            {criteria.map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setFocusIdx(i)}
                className={cn(
                  "w-full flex items-center justify-between gap-2 rounded-[var(--radius-control)] border px-2 py-2 text-left text-sm",
                  i === focusIdx
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-[var(--border)]",
                )}
              >
                <span>{c.name}</span>
                <span className="font-mono tabular-nums">{stars[c.id] ?? 4}★</span>
                <input type="hidden" name={`stars_${c.id}`} value={stars[c.id] ?? 4} />
              </button>
            ))}
            <div className="flex gap-1" aria-label="Set stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <Button
                  key={n}
                  type="button"
                  size="sm"
                  variant={stars[criteria[focusIdx]?.id ?? ""] === n ? "default" : "secondary"}
                  onClick={() => setStar(n)}
                >
                  {n}
                </Button>
              ))}
            </div>
          </div>

          <Input name="feedback" placeholder="Written feedback" />

          <div className="flex gap-2">
            <Button
              type="button"
              variant={decision === "approved" ? "default" : "secondary"}
              onClick={() => setDecision("approved")}
            >
              Approve
            </Button>
            <Button
              type="button"
              variant={decision === "rework" ? "danger" : "secondary"}
              onClick={() => setDecision("rework")}
            >
              Rework
            </Button>
          </div>

          {decision === "rework" ? (
            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              <label className="text-xs text-[var(--text-muted)] block">
                Rework reason
                <select
                  name="reasonCode"
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  className="mt-1 w-full h-9 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-0)] px-2 text-sm"
                  required
                >
                  {REWORK_REASON_CODES.map((code) => (
                    <option key={code} value={code}>
                      {REWORK_REASON_LABELS[code]}
                    </option>
                  ))}
                </select>
              </label>
              {reasonCode === "other" ? (
                <label className="text-xs flex items-center gap-2">
                  <input type="checkbox" name="otherEmployeeCaused" value="true" />
                  Mark Other as employee-caused
                </label>
              ) : null}
              <Input
                name="reworkHours"
                type="number"
                step="0.25"
                min="0"
                placeholder="Rework hours (optional)"
              />
              <fieldset className="text-xs space-y-1">
                <legend className="text-[var(--text-muted)]">Attribute to</legend>
                {assignees.map((a) => (
                  <label key={a.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="attributionEmployeeId"
                      value={a.id}
                      defaultChecked
                    />
                    {a.fullName}
                  </label>
                ))}
              </fieldset>
              {canOverride ? (
                <div className="space-y-1 border-t border-[var(--border)] pt-2">
                  <label className="text-xs flex items-center gap-2">
                    Override employee-caused
                    <select
                      name="overrideEmployeeCaused"
                      className="h-8 border border-[var(--border)] rounded px-1"
                      defaultValue=""
                    >
                      <option value="">No override</option>
                      <option value="true">Force employee-caused</option>
                      <option value="false">Force not employee-caused</option>
                    </select>
                  </label>
                  <Input
                    name="overrideJustification"
                    placeholder="Override justification"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          <Button type="submit">
            Submit {decision === "approved" ? "approval" : "rework"}
          </Button>
        </form>
      </section>

      {lightbox ? (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal
          aria-label="Evidence lightbox"
          onClick={() => setLightbox(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox}
            alt="Evidence"
            className="max-h-[90vh] max-w-[90vw] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}
    </div>
  );
}
