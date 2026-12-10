import { cn } from "@/lib/utils";
import type { WeekGridRow } from "@/lib/time/week-grid";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function WeekGrid({
  dayKeys,
  rows,
  dayTotals,
  expectedDailyHours,
}: {
  dayKeys: string[];
  rows: WeekGridRow[];
  dayTotals: Record<string, { total: number; productive: number }>;
  expectedDailyHours: number;
}) {
  return (
    <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border)]">
      <table className="w-full text-sm border-collapse min-w-[720px]">
        <thead>
          <tr className="bg-[var(--surface-1)] text-left">
            <th scope="col" className="p-2 font-medium sticky left-0 bg-[var(--surface-1)]">
              Task or category
            </th>
            {dayKeys.map((k, i) => (
              <th key={k} scope="col" className="p-2 font-medium text-center">
                {DAY_LABELS[i]}
                <div className="text-xs font-normal text-[var(--text-muted)] font-mono">
                  {k.slice(5)}
                </div>
              </th>
            ))}
            <th scope="col" className="p-2 font-medium text-right">
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={dayKeys.length + 2}
                className="p-4 text-center text-[var(--text-muted)]"
              >
                No entries this week yet.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.key} className="border-t border-[var(--border)]">
                <th
                  scope="row"
                  className="p-2 text-left font-medium sticky left-0 bg-[var(--bg)]"
                >
                  {row.label}
                  {row.sub ? (
                    <div className="text-xs text-[var(--text-muted)] font-mono">{row.sub}</div>
                  ) : null}
                </th>
                {dayKeys.map((k) => {
                  const cell = row.cells[k];
                  return (
                    <td
                      key={k}
                      className={cn(
                        "p-2 text-center font-mono tabular-nums",
                        cell?.hasManual &&
                          "bg-[repeating-linear-gradient(-45deg,transparent,transparent_4px,var(--border)_4px,var(--border)_5px)]",
                      )}
                    >
                      {cell ? cell.hours.toFixed(2) : "–"}
                    </td>
                  );
                })}
                <td className="p-2 text-right font-mono tabular-nums font-medium">
                  {row.total.toFixed(2)}
                </td>
              </tr>
            ))
          )}
          <tr className="border-t border-[var(--border)] bg-[var(--surface-1)]">
            <th scope="row" className="p-2 text-left sticky left-0 bg-[var(--surface-1)]">
              Day total
            </th>
            {dayKeys.map((k) => {
              const t = dayTotals[k]?.total ?? 0;
              const prod = dayTotals[k]?.productive ?? 0;
              const gap = expectedDailyHours - prod;
              return (
                <td
                  key={k}
                  className={cn(
                    "p-2 text-center font-mono tabular-nums",
                    gap > 0.01 && "bg-[var(--warning-bg)]",
                  )}
                  title={
                    gap > 0.01
                      ? `Unallocated productive: ${gap.toFixed(2)}h`
                      : undefined
                  }
                >
                  {t.toFixed(2)}
                </td>
              );
            })}
            <td className="p-2 text-right font-mono tabular-nums font-medium">
              {dayKeys
                .reduce((s, k) => s + (dayTotals[k]?.total ?? 0), 0)
                .toFixed(2)}
            </td>
          </tr>
        </tbody>
      </table>
      <div className="flex gap-4 p-2 text-xs text-[var(--text-muted)] border-t border-[var(--border)]">
        <span>
          <span className="inline-block w-4 h-3 mr-1 align-middle bg-[repeating-linear-gradient(-45deg,transparent,transparent_3px,var(--border)_3px,var(--border)_4px)] border border-[var(--border)]" />
          Manual entry
        </span>
        <span>
          <span className="inline-block w-4 h-3 mr-1 align-middle bg-[var(--warning-bg)] border border-[var(--warning-border)]" />
          Unallocated gap
        </span>
      </div>
    </div>
  );
}
