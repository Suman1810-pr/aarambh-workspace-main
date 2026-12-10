import { describe, expect, it } from "vitest";
import {
  computeAttendanceStatus,
  computeLateMinutes,
  computeWorkedHours,
  parseWorkDate,
  policyInstantOnWorkDate,
  workDateYmd,
} from "@/lib/attendance/status";
import { countLeaveDays } from "@/lib/leave/day-count";
import { COMPANY_TZ } from "@/lib/time/segments";

const policy = {
  startTime: "09:30",
  endTime: "18:00",
  graceMinutes: 15,
  breakMinutes: 30,
  halfDayThresholdHours: 4,
  weekdays: [1, 2, 3, 4, 5, 6], // Mon–Sat (JS getDay)
};

describe("attendance status engine", () => {
  it("marks holiday before other rules", () => {
    const workDate = parseWorkDate("2026-01-26"); // Monday Republic Day
    const r = computeAttendanceStatus({
      workDate,
      policy,
      isHoliday: true,
      isSpecialWorkingDay: false,
      onLeaveFullDay: true,
      onLeaveHalfDay: false,
      checkInAt: null,
      checkOutAt: null,
    });
    expect(r.status).toBe("holiday");
  });

  it("marks weekly off when weekday not in policy", () => {
    const workDate = parseWorkDate("2026-01-25"); // Sunday
    const r = computeAttendanceStatus({
      workDate,
      policy,
      isHoliday: false,
      isSpecialWorkingDay: false,
      onLeaveFullDay: false,
      onLeaveHalfDay: false,
      checkInAt: null,
      checkOutAt: null,
    });
    expect(r.status).toBe("weekly_off");
  });

  it("late after start+grace with lateMinutes", () => {
    const workDate = parseWorkDate("2026-03-02"); // Monday
    const checkInAt = policyInstantOnWorkDate(workDate, "10:00"); // 30m late
    const r = computeAttendanceStatus({
      workDate,
      policy,
      isHoliday: false,
      isSpecialWorkingDay: false,
      onLeaveFullDay: false,
      onLeaveHalfDay: false,
      checkInAt,
      checkOutAt: policyInstantOnWorkDate(workDate, "18:00"),
    });
    expect(r.status).toBe("late");
    expect(r.lateMinutes).toBe(30);
    expect(computeLateMinutes(checkInAt, workDate, "09:30", 15)).toBe(30);
  });

  it("half day when worked hours below threshold", () => {
    const workDate = parseWorkDate("2026-03-02");
    const checkInAt = policyInstantOnWorkDate(workDate, "09:30");
    const checkOutAt = policyInstantOnWorkDate(workDate, "12:00"); // 2.5h - 0.5 break = 2h
    const hours = computeWorkedHours(checkInAt, checkOutAt, 30);
    expect(hours).toBe(2);
    const r = computeAttendanceStatus({
      workDate,
      policy,
      isHoliday: false,
      isSpecialWorkingDay: false,
      onLeaveFullDay: false,
      onLeaveHalfDay: false,
      checkInAt,
      checkOutAt,
    });
    expect(r.status).toBe("half_day");
  });

  it("present when on time and enough hours", () => {
    const workDate = parseWorkDate("2026-03-02");
    const checkInAt = policyInstantOnWorkDate(workDate, "09:40"); // within grace
    const checkOutAt = policyInstantOnWorkDate(workDate, "18:00");
    const r = computeAttendanceStatus({
      workDate,
      policy,
      isHoliday: false,
      isSpecialWorkingDay: false,
      onLeaveFullDay: false,
      onLeaveHalfDay: false,
      checkInAt,
      checkOutAt,
    });
    expect(r.status).toBe("present");
    expect(r.lateMinutes).toBe(0);
  });

  it("workDateYmd uses COMPANY_TZ", () => {
    // 2026-03-02 23:30 UTC = 2026-03-03 05:00 IST
    const at = new Date("2026-03-02T23:30:00.000Z");
    expect(workDateYmd(at, COMPANY_TZ)).toBe("2026-03-03");
  });
});

describe("leave day count", () => {
  it("excludes weekly offs and holidays", () => {
    // Fri 2026-01-23 → Mon 2026-01-26 (Republic Day holiday) — count Fri only if working
    const days = countLeaveDays({
      startDate: parseWorkDate("2026-01-23"),
      endDate: parseWorkDate("2026-01-26"),
      weekdays: [1, 2, 3, 4, 5, 6],
      holidayYmds: new Set(["2026-01-26"]),
    });
    // Fri 23, Sat 24 countable; Sun 25 off; Mon 26 holiday → 2
    expect(days).toBe(2);
  });

  it("honors half-day flags", () => {
    const days = countLeaveDays({
      startDate: parseWorkDate("2026-03-02"),
      endDate: parseWorkDate("2026-03-02"),
      startHalfDay: true,
      weekdays: [1, 2, 3, 4, 5, 6],
      holidayYmds: new Set(),
    });
    expect(days).toBe(0.5);
  });
});
