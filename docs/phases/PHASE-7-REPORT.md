# Phase 7 report — Attendance, leave, Command Center lite

**Date:** 2026-12-01 · Continuous cadence

## Built

`Attendance`, `LeaveType`, `LeaveApplication`, `LeaveLedger`; `/attendance`, `/leave`, `/command-center`; nav entries by role. Migration `20261201124554_phase5_7_quality_attendance`.

## Gaps (pre gap-close)

Full attendance status engine (holiday/leave rules matrix), leave quotas/accrual, richer Command Center charts, live KPI tiles (C-08).

---

## Master Prompt §6.6–6.7 gap-close addendum (MySQL)

**Date:** 2026-12-01 · Master Phase 5 ≡ project Phase 7

### Schema / permissions

- Migration `20261201220000_phase7_attendance_leave_gapclose`: `AttendanceCorrection`; LeaveApplication `reason` / `documentFileId` / clarification+decision notes; LeaveType `accrualDaysPerYear` / `carryForwardMax`.
- Permissions: `attendance_correction:request|approve`, `leave:cancel`, `leave_ledger:adjust`; `policy:manage` wired to settings.

### Attendance

- Versioned policy admin + holidays/special days at `/settings/attendance`.
- Check-in/out server-stamped only (`COMPANY_TZ`); policy effective for `workDate`.
- Status engine (`lib/attendance/status.ts`) per STATE-MACHINES §4: Holiday → Weekly Off → On Leave → Absent → Half Day → Late → Present; worked hours − break; missing checkout flag.
- Corrections request/approve with recompute + audit.

### Leave

- Day-count excludes weekly offs/holidays; half-day flags; documentRequired + magic-byte upload; self-overlap hard block; team conflict soft warning.
- States: pending → approved / rejected / clarification_requested → resubmit; cancel; ledger credit/debit/reverse; approve writes `on_leave` attendance feed (KPI pro-rate stub for Phase 6).

### UI / reports

- `/attendance` heatmap + legend + My Day check-in/out; `/leave` balance rings + inbox; `/leave/team` calendar; `/reports/attendance` + `/reports/leave`.

### Tests

- Unit: late/grace, half-day, holiday/off day-count, TZ.
- Integration (MySQL): overlap, ledger approve/cancel, leave document IDOR, check-in/out.
- Playwright: check-in → apply → approve → heatmap `on_leave`.

### Still out of scope

- Biometrics/GPS; full live KPI target pro-rate UI; CloudPanel / SQLite verification.

**Status:** Waiting for approval before further phase execute.
