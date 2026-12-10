# Phase 3 report — Timers and draft timesheet entries

**Date:** 2026-12-01  
**Status:** Signed off 2026-12-01 (C-14). Continuous cadence through Phase 7; see `docs/phases/ROADMAP.md`.  
**Depends on:** Phase 2 signed off (C-13); `PHASE-3-PLAN.md` approved for execution.

This machine is Linux (bash). Commands were run with bash.

---

## What was built

Live timers with a Timer Dock, stop→draft timesheet entries, employee week read, and a forgotten-timer worker job. Timer start owns Assigned → In Progress (Phase 2 manual Start-work removed from task/My Day UI).

| Area | Deliverable |
| --- | --- |
| Schema | `TimeCategory`, `TimerSession` (`activeSlot` unique), `TimerSegment`, `Timesheet`, `TimesheetEntry` |
| Migration | MySQL offline `20261201122817_phase3_timers_timesheets`; SQLite via `db:push` |
| Seed | Categories `productive` / `break`; `SystemSetting` `timer.maxOpenHours` = 10 |
| Permissions | `timer:use`, timesheet read/write (+ later-phase keys seeded) |
| Services | `services/timer/crud.ts` — start/pause/resume/stop/switch, auto-stop, confirm end, draft entry materialization (midnight split IST), overlap reject, idempotency on start/stop |
| Hold guard | Task hold rejected while a timer is open on the task |
| UI | Live Timer Dock in app shell; My Day / task Start timer; `/timesheets` week read + auto-stop confirm |
| Jobs | Worker enqueues/handles `forgotten_timers` every 10 minutes |

---

## How to run / demo

```bash
npm run db:push && npm run db:seed
npm run build && npm run start
# optional worker: node dist/worker/index.mjs
```

Demo password: `ChangeMe!123` — `rohan@aarambhgrow.local` → My Day → Start timer → Pause/Resume/Stop (description) → Timesheets.

---

## Bridge retirement

Assignees start work via **Start timer** (Assigned → In Progress). The Phase 2 **Start work** button is removed from task detail and My Day. Server `startWork` remains for compatibility/tests but is not exposed in UI.

---

## Tests and checks actually run

| Check | Result |
| --- | --- |
| `npm run build` | **Passed** (includes `/timesheets`) |
| `npm test` (Vitest) | **45 passed / 45** across 14 files |
| Unit: timer transitions, elapsed, week start, midnight split, overlap | Passed |
| Unit: timer/timesheet `can()` | Passed |
| Integration: start/pause/resume/stop + draft entries + audit; forgotten + confirm | Passed |
| Playwright `tests/e2e/phase3.spec.ts` (chromium) | **2 passed / 2** — Rohan start/pause/stop + timesheet cell; My Day axe serious+critical |
| MySQL / CloudPanel | **Not used** |

---

## Gate checklist

| # | Requirement | Status |
| --- | --- | --- |
| 1 | `npm run build` | Met |
| 2 | SQLite + seed (categories, maxOpenHours) | Met |
| 3 | Offline MySQL migration on disk | Met |
| 4 | Permission tests for timer/timesheet scopes | Met |
| 5 | Timer lifecycle; Assigned → In Progress on start | Met |
| 6 | One active timer; overlap reject; draft entries + midnight split | Met |
| 7 | Live dock; My Day / task start; auto-stop confirm | Met |
| 8 | Forgotten-timer job | Met |
| 9 | `/timesheets` week read (no submit) | Met |
| 10 | Honest report; gaps listed | This document |

---

## Known limitations / gaps

1. **Timesheet submit/approve/manual/corrections** deferred to Phase 4.
2. **Slot-2 exception timer** not implemented.
3. **No CloudPanel / live MySQL**.
4. Tiny stops floor to **0.01h** so a row is always written.
5. Git still uncommitted unless you ask.

---

## Proposed Phase 4 start

**Signed off.** See `DECISIONS.md` C-14, `docs/phases/ROADMAP.md`, and `docs/phases/PHASE-4-PLAN.md`.

---

## Master Prompt §6.4 / UI §5.3–5.4 gap-close addendum — 2026-12-01

**Status:** Complete on local MySQL. Waiting for approval before further phase execute.

Closes product gaps vs Master Prompt **§6.4** and signature UI **§5.3 (Timer Dock)** / **§5.4 items 2 and 5 (My Day, week grid + day timeline)** on top of the signed-off Phase 3/4 foundation.

### MySQL evidence

| Item | Result |
| --- | --- |
| Server | MySQL **8.0.46** · `agpm` · `127.0.0.1:3306` |
| Provider | `DATABASE_PROVIDER=mysql` (uncommitted `.env`; not SQLite) |
| Migration | `20261201163939_phase3_actual_hours` — `Task.actualHours` |
| Categories | Seeded: productive, internal_meeting, training, administrative, other_approved, break |
| Setting | `timesheet.expectedDailyHours` = 8 |

### What closed

| Area | Delivered |
| --- | --- |
| Dock §5.3 | Switch task UI; mobile sticky pill; server-timestamp elapsed |
| Slot-2 | Management `grantTimerException` + `useExceptionSlot` start path |
| Timesheet UI | Week nav, week grid (hatch + unallocated), day timeline drag, submission summary, manual task picker |
| Revisions | `updateDraftEntryRange` writes `TimesheetEntryRevision`; approved → correction_requested |
| My Day | Check-in placeholder → Attendance; daily productive ring; one-tap Start timer |
| Rollup | `Task.actualHours` from submitted/approved entries |
| Reports | `/reports/time` aggregations + compliance |
| Transitions | Approved sheets may move to `correction_requested` only |

### Tests run (this addendum)

| Check | Result |
| --- | --- |
| `npm run build` | Passed (includes `/reports/time`) |
| Vitest gap-close + timer + transitions + time-helpers | **19 passed** |
| Playwright `phase3-timesheet.spec.ts` + `phase3.spec.ts` | **3 passed** (start/pause/resume/stop/submit/approve; dock; my-day axe) |

### Residual debt

1. Full attendance check-in still on `/attendance` (My Day is a placeholder link).
2. Slot-2 grant UI is management employee-id form (not a rich picker).
3. Chart-heavy BI / export not built.
4. CloudPanel deploy not required for this gate; keep `.env` uncommitted.

**Stop.** Do not start further phase work until this addendum is explicitly approved.
