import { round2 } from "@/lib/decimal";
import { parseWorkDate, weekdayOfWorkDate } from "@/lib/attendance/status";

/**
 * Count leave days between start and end (inclusive), excluding weekly offs and holidays.
 * Half-day flags reduce that day's contribution to 0.5 when the day is countable.
 */
export function countLeaveDays(input: {
  startDate: Date;
  endDate: Date;
  startHalfDay?: boolean;
  endHalfDay?: boolean;
  weekdays: number[];
  holidayYmds: Set<string>;
  specialWorkingYmds?: Set<string>;
}): number {
  if (input.endDate.getTime() < input.startDate.getTime()) return 0;

  const startYmd = input.startDate.toISOString().slice(0, 10);
  const endYmd = input.endDate.toISOString().slice(0, 10);
  let cursor = parseWorkDate(startYmd);
  const end = parseWorkDate(endYmd);
  let total = 0;

  while (cursor.getTime() <= end.getTime()) {
    const ymd = cursor.toISOString().slice(0, 10);
    const weekday = weekdayOfWorkDate(cursor);
    const isHoliday = input.holidayYmds.has(ymd);
    const isSpecial = input.specialWorkingYmds?.has(ymd) ?? false;
    const isWorkingWeekday = input.weekdays.includes(weekday);
    const countable = (!isHoliday && isWorkingWeekday) || isSpecial;

    if (countable) {
      let day = 1;
      if (ymd === startYmd && ymd === endYmd) {
        if (input.startHalfDay || input.endHalfDay) day = 0.5;
      } else if (ymd === startYmd && input.startHalfDay) {
        day = 0.5;
      } else if (ymd === endYmd && input.endHalfDay) {
        day = 0.5;
      }
      total += day;
    }

    cursor = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1),
    );
  }

  return Number(round2(total));
}

export function dateRangesOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return aStart.getTime() <= bEnd.getTime() && bStart.getTime() <= aEnd.getTime();
}
