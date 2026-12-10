import { isProductiveCategory } from "@/lib/time/categories";

export type GridEntry = {
  id: string;
  workDate: Date;
  durationHours: number | string;
  source: string;
  taskId: string | null;
  task?: { id: string; title: string; code: string } | null;
  timeCategory: { id: string; key: string; name: string; isProductive: boolean };
  startAt: Date;
  endAt: Date;
};

export function dayKeysForWeek(weekStart: Date): string[] {
  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart.getTime() + i * 86_400_000);
    keys.push(d.toISOString().slice(0, 10));
  }
  return keys;
}

export function workDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export type WeekGridRow = {
  key: string;
  label: string;
  sub?: string;
  cells: Record<string, { hours: number; hasManual: boolean; entryIds: string[] }>;
  total: number;
};

export function buildWeekGridRows(entries: GridEntry[]): WeekGridRow[] {
  const map = new Map<string, WeekGridRow>();
  for (const e of entries) {
    const rowKey = e.taskId
      ? `task:${e.taskId}`
      : `cat:${e.timeCategory.id}`;
    const label = e.task?.title ?? e.timeCategory.name;
    const sub = e.task ? e.task.code : undefined;
    let row = map.get(rowKey);
    if (!row) {
      row = { key: rowKey, label, sub, cells: {}, total: 0 };
      map.set(rowKey, row);
    }
    const day = workDateKey(e.workDate);
    const cell = row.cells[day] ?? { hours: 0, hasManual: false, entryIds: [] };
    cell.hours += Number(e.durationHours);
    if (e.source === "manual") cell.hasManual = true;
    cell.entryIds.push(e.id);
    row.cells[day] = cell;
    row.total += Number(e.durationHours);
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export function dailyTotals(entries: GridEntry[], dayKeys: string[]) {
  const out: Record<string, { total: number; productive: number }> = {};
  for (const k of dayKeys) out[k] = { total: 0, productive: 0 };
  for (const e of entries) {
    const k = workDateKey(e.workDate);
    if (!out[k]) out[k] = { total: 0, productive: 0 };
    const h = Number(e.durationHours);
    out[k]!.total += h;
    if (isProductiveCategory(e.timeCategory)) out[k]!.productive += h;
  }
  return out;
}

export function submissionStats(
  entries: GridEntry[],
  dayKeys: string[],
  expectedDailyHours: number,
) {
  const totals = dailyTotals(entries, dayKeys);
  let allocated = 0;
  let productive = 0;
  let manualCount = 0;
  let unallocated = 0;
  for (const k of dayKeys) {
    const day = totals[k]!;
    allocated += day.total;
    productive += day.productive;
    unallocated += Math.max(0, expectedDailyHours - day.productive);
  }
  for (const e of entries) {
    if (e.source === "manual") manualCount += 1;
  }
  return { allocated, productive, manualCount, unallocated, dayTotals: totals };
}
