import { TZDate } from "@date-fns/tz";
import { COMPANY_TZ } from "@/lib/time/segments";
import { round2 } from "@/lib/decimal";

export type AttendanceStatus =
  | "holiday"
  | "weekly_off"
  | "on_leave"
  | "absent"
  | "half_day"
  | "late"
  | "present";

export type PolicySnapshot = {
  startTime: string; // HH:MM
  endTime: string;
  graceMinutes: number;
  breakMinutes: number;
  halfDayThresholdHours: number;
  weekdays: number[]; // 1=Mon .. 7=Sun (ISO) or 0=Sun..6=Sat — we use JS getDay() 0=Sun
};

export type StatusInput = {
  workDate: Date; // UTC midnight for calendar date
  policy: PolicySnapshot;
  isHoliday: boolean;
  isSpecialWorkingDay: boolean;
  onLeaveFullDay: boolean;
  onLeaveHalfDay: boolean;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  now?: Date;
};

export type StatusResult = {
  status: AttendanceStatus;
  lateMinutes: number;
  workedHours: number | null;
  missingCheckout: boolean;
};

/** Calendar YMD in company TZ for an instant. */
export function workDateYmd(at: Date = new Date(), timeZone = COMPANY_TZ): string {
  return new Date(at).toLocaleDateString("en-CA", { timeZone });
}

/** UTC Date at midnight representing a COMPANY_TZ calendar day. */
export function parseWorkDate(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

export function workDateToday(at: Date = new Date()): Date {
  return parseWorkDate(workDateYmd(at));
}

/** JS weekday 0=Sun..6=Sat for a workDate stored as UTC midnight Y-M-D. */
export function weekdayOfWorkDate(workDate: Date): number {
  const y = workDate.getUTCFullYear();
  const m = workDate.getUTCMonth();
  const d = workDate.getUTCDate();
  return new Date(Date.UTC(y, m, d)).getUTCDay();
}

function parseHm(hm: string): { h: number; m: number } {
  const [h, m] = hm.split(":").map(Number);
  return { h: h ?? 0, m: m ?? 0 };
}

/** Instant of policy startTime on workDate in COMPANY_TZ. */
export function policyInstantOnWorkDate(
  workDate: Date,
  hm: string,
  timeZone = COMPANY_TZ,
): Date {
  const y = workDate.getUTCFullYear();
  const mo = workDate.getUTCMonth();
  const d = workDate.getUTCDate();
  const { h, m } = parseHm(hm);
  const z = new TZDate(y, mo, d, h, m, 0, 0, timeZone);
  return new Date(z.getTime());
}

export function computeWorkedHours(
  checkInAt: Date,
  checkOutAt: Date,
  breakMinutes: number,
): number {
  const gross = (checkOutAt.getTime() - checkInAt.getTime()) / 3_600_000;
  return Number(round2(Math.max(0, gross - breakMinutes / 60)));
}

export function computeLateMinutes(
  checkInAt: Date,
  workDate: Date,
  startTime: string,
  graceMinutes: number,
): number {
  const start = policyInstantOnWorkDate(workDate, startTime);
  const graceEnd = new Date(start.getTime() + graceMinutes * 60_000);
  if (checkInAt.getTime() <= graceEnd.getTime()) return 0;
  return Math.round((checkInAt.getTime() - start.getTime()) / 60_000);
}

/**
 * STATE-MACHINES §4 priority:
 * Holiday → Weekly Off → On Leave → Absent → Half Day → Late → Present
 */
export function computeAttendanceStatus(input: StatusInput): StatusResult {
  const now = input.now ?? new Date();
  const dayEnd = policyInstantOnWorkDate(input.workDate, input.policy.endTime);
  const missingCheckout = Boolean(
    input.checkInAt && !input.checkOutAt && now.getTime() >= dayEnd.getTime(),
  );

  if (input.isHoliday && !input.isSpecialWorkingDay) {
    return { status: "holiday", lateMinutes: 0, workedHours: null, missingCheckout: false };
  }

  const weekday = weekdayOfWorkDate(input.workDate);
  const isWorkingWeekday = input.policy.weekdays.includes(weekday);
  if (!isWorkingWeekday && !input.isSpecialWorkingDay) {
    return { status: "weekly_off", lateMinutes: 0, workedHours: null, missingCheckout: false };
  }

  if (input.onLeaveFullDay) {
    return { status: "on_leave", lateMinutes: 0, workedHours: null, missingCheckout: false };
  }

  if (!input.checkInAt) {
    return { status: "absent", lateMinutes: 0, workedHours: null, missingCheckout: false };
  }

  const workedHours =
    input.checkOutAt != null
      ? computeWorkedHours(input.checkInAt, input.checkOutAt, input.policy.breakMinutes)
      : null;

  if (
    input.onLeaveHalfDay ||
    (workedHours != null && workedHours < input.policy.halfDayThresholdHours)
  ) {
    const lateMinutes = computeLateMinutes(
      input.checkInAt,
      input.workDate,
      input.policy.startTime,
      input.policy.graceMinutes,
    );
    return {
      status: "half_day",
      lateMinutes,
      workedHours,
      missingCheckout,
    };
  }

  const lateMinutes = computeLateMinutes(
    input.checkInAt,
    input.workDate,
    input.policy.startTime,
    input.policy.graceMinutes,
  );
  if (lateMinutes > 0) {
    return { status: "late", lateMinutes, workedHours, missingCheckout };
  }

  return { status: "present", lateMinutes: 0, workedHours, missingCheckout };
}
