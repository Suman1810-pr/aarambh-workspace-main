export function SubmissionSummary({
  status,
  allocated,
  productive,
  manualCount,
  unallocated,
  openTimerBlocked,
}: {
  status: string;
  allocated: number;
  productive: number;
  manualCount: number;
  unallocated: number;
  openTimerBlocked: boolean;
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border)] p-4 space-y-2 bg-[var(--surface-1)]">
      <h2 className="text-sm font-medium">Submission summary</h2>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="text-[var(--text-muted)]">Status</dt>
        <dd className="font-medium capitalize">{status.replaceAll("_", " ")}</dd>
        <dt className="text-[var(--text-muted)]">Total hours</dt>
        <dd className="font-mono tabular-nums">{allocated.toFixed(2)}</dd>
        <dt className="text-[var(--text-muted)]">Productive</dt>
        <dd className="font-mono tabular-nums">{productive.toFixed(2)}</dd>
        <dt className="text-[var(--text-muted)]">Manual entries</dt>
        <dd className="font-mono tabular-nums">{manualCount}</dd>
        <dt className="text-[var(--text-muted)]">Unallocated gaps</dt>
        <dd className="font-mono tabular-nums">{unallocated.toFixed(2)}h</dd>
      </dl>
      {openTimerBlocked ? (
        <p className="text-sm text-[var(--danger-fg)]">
          Stop open timers before submitting this week.
        </p>
      ) : null}
      {manualCount > 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          Manual entries are hatched in the grid and require a reason.
        </p>
      ) : null}
    </div>
  );
}
