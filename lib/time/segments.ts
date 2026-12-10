import { TZDate } from "@date-fns/tz";
import { round2 } from "@/lib/decimal";

export const COMPANY_TZ = "Asia/Kolkata";

export type SegmentRange = { startedAt: Date; endedAt: Date };

/** Sum closed segment durations in hours (half-up to 2 decimals as number). */
export function elapsedHours(segments: { startedAt: Date; endedAt: Date | null }[], now = new Date()): number {
  let ms = 0;
  for (const s of segments) {
    const end = s.endedAt ?? now;
    ms += Math.max(0, end.getTime() - s.startedAt.getTime());
  }
  return Number(round2(ms / 3_600_000));
}

/** Monday 00:00 in company TZ for the calendar week containing `at`, as a UTC Date at that midnight. */
export function weekStartMonday(at: Date, timeZone = COMPANY_TZ): Date {
  const z = new TZDate(at, timeZone);
  const day = z.getDay(); // 0 Sun .. 6 Sat
  const offset = day === 0 ? -6 : 1 - day;
  const monday = new TZDate(z, timeZone);
  monday.setDate(monday.getDate() + offset);
  monday.setHours(0, 0, 0, 0);
  return new Date(monday.getTime());
}

function ymdInTz(d: Date, timeZone: string): string {
  const z = new TZDate(d, timeZone);
  const y = z.getFullYear();
  const m = String(z.getMonth() + 1).padStart(2, "0");
  const day = String(z.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfDayInTz(ymd: string, timeZone: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  const z = new TZDate(y!, (m! - 1), d!, 0, 0, 0, 0, timeZone);
  return new Date(z.getTime());
}

function addDaysYmd(ymd: string, days: number, timeZone: string): string {
  const start = startOfDayInTz(ymd, timeZone);
  const next = new Date(start.getTime() + days * 86_400_000);
  return ymdInTz(next, timeZone);
}

/**
 * Split a closed segment into calendar-day pieces in the company timezone.
 * Each piece is [start, end) within one local day.
 */
export function splitSegmentAtMidnight(
  startedAt: Date,
  endedAt: Date,
  timeZone = COMPANY_TZ,
): SegmentRange[] {
  if (endedAt.getTime() <= startedAt.getTime()) return [];

  const pieces: SegmentRange[] = [];
  let cursor = startedAt;
  while (cursor.getTime() < endedAt.getTime()) {
    const day = ymdInTz(cursor, timeZone);
    const nextMidnight = startOfDayInTz(addDaysYmd(day, 1, timeZone), timeZone);
    const end = nextMidnight.getTime() < endedAt.getTime() ? nextMidnight : endedAt;
    if (end.getTime() > cursor.getTime()) {
      pieces.push({ startedAt: cursor, endedAt: end });
    }
    cursor = end;
  }
  return pieces;
}

/** True if [aStart,aEnd) overlaps [bStart,bEnd). */
export function rangesOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

export function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  const s = String(totalSec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export const TIMER_STATUSES = {
  running: "running",
  paused: "paused",
  stopped: "stopped",
  auto_stopped: "auto_stopped",
} as const;

export type TimerStatus = (typeof TIMER_STATUSES)[keyof typeof TIMER_STATUSES];

export const TASK_TIMER_STATUSES = new Set([
  "assigned",
  "in_progress",
  "rework_required",
]);
