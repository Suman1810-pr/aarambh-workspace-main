# Phase 3 plan — Timers and draft timesheet entries

**Status:** Plan ready. Do not write Phase 3 application code until this plan is explicitly approved for execution.  
**Date:** 2026-12-01  
**Depends on:** Phase 2 signed off (C-13).

Sources of truth: `DECISIONS.md`, `docs/ERD.md` (Time), `docs/PERMISSIONS.md`, `docs/STATE-MACHINES.md` §2–3, `docs/ARCHITECTURE.md` (jobs), `docs/UI-DEFINITION-OF-DONE.md`, `docs/DESIGN-SYSTEM.md` (Timer Dock), Phase 2 app under `app/`, `services/`, `lib/`, `prisma/`, `components/ui/timer-dock.tsx`, `worker/index.ts`.

---

## Goal

Employees can start, pause, resume, and stop timers on eligible tasks with a live Timer Dock. Timer start owns Assigned → In Progress (replacing the Phase 2 manual Start-work bridge for assignees). Stopping a timer writes draft `Timesheet` / `TimesheetEntry` rows. A forgotten-timer job auto-stops sessions past the maximum open duration. Employees can read their week’s draft timer-sourced entries on `/timesheets`.

Out of Phase 3 (later phases): timesheet submit/approve/manual entries/corrections, evidence upload, submit-for-review, quality review/rework, KPI engine, slot-2 exception timers, CloudPanel deploy.

---

## Confirmed defaults for this phase

| Item | Choice |
| --- | --- |
| Scope | Timers + stop→draft timesheet entries + employee week read; forgotten-timer job |
| Bridge | Timer **start** owns Assigned → In Progress; hide/remove Phase 2 manual Start-work for assignees once timer start works |
| Timesheet submit/approve/manual/corrections | Deferred to a later phase (Phase 4); stop still writes draft `Timesheet` + `TimesheetEntry` rows |
| Slot-2 exception timer | Out of Phase 3 (document as gap); enforce single active slot `1` |
| Max open duration | Default **10 hours** via `SystemSetting` key `timer.maxOpenHours` (seeded); forgotten-timer job reads it |
| Local DB | SQLite via existing dual-schema path |
| Production DB | MySQL migration SQL via offline `migrate diff`; not exercised on a live MySQL server |
| Honesty | Never claim a test passed unless it was run |

Re-read current Next, Prisma 7, Zod 4, and in-repo Next docs under `node_modules/next/dist/docs/` before coding against remembered APIs.

---

## Workstreams

### 1. Schema and migration

From `docs/ERD.md` Time section, add to `prisma/schema.prisma` (MySQL source of truth), regenerate SQLite schema, create a new MySQL migration folder via `scripts/new-mysql-migration.ts` / offline `migrate diff`:

**Required models**

- `TimeCategory`
- `TimerSession` — unique `(employeeId, activeSlot)`; open timers use `activeSlot = 1`; closed set `activeSlot` to NULL
- `TimerSegment` — server `startedAt` / `endedAt`; elapsed = sum of segments
- `Timesheet` — unique `(employeeId, weekStart)`; `version`; status remains `draft` in Phase 3 for timer writes
- `TimesheetEntry` — timer-sourced rows; `source = timer`; midnight splits; link to `TimerSession` when useful

**Deferred (no FK required for Phase 3 gate)**

- `TimesheetApproval`, `TimesheetEntryRevision` — full weekly workflow lands later
- Quality / Evidence / Leave / KPI / Appraisal tables

Apply locally with `npm run db:push` (SQLite). Extend `prisma/seed.ts`:

- Time categories (at least one productive task-required category, e.g. `productive` / `break`)
- `SystemSetting` `timer.maxOpenHours` = `10`
- Leave demo users’ Assigned / In Progress tasks usable for timer e2e

### 2. Permissions

Extend `lib/permissions/keys.ts`, `ROLE_MATRIX`, seed `Permission` / `RolePermission` from `docs/PERMISSIONS.md` Time block as needed for Phase 3:

- `timer:use` (own)
- `timesheet:write` / `timesheet:read` for timer-produced draft entries and week read
- Do **not** wire submit/approve/comment/correction UI in Phase 3; keys may exist in seed for later phases

Wire `can()` scopes: employee own timer/timesheet; TL department read; Mgmt/SA all. Out-of-scope reads look like not-found.

### 3. Domain services

Under `services/timer/` (and thin timesheet helpers as needed):

| Capability | Rules |
| --- | --- |
| Start | Employee with `timer:use`; no other open timer (DB unique); task in Assigned, In Progress, or Rework Required (Rework may be unreachable until quality phase); optional work description now or at stop; open segment at server time; set `activeSlot = 1`; if task is Assigned → In Progress in the same transaction; warn (non-blocking or soft flag) if unfinished dependency |
| Pause | Close current segment at server time; status Paused |
| Resume | Open new segment; status Running |
| Stop | Work description required; close open segment; `activeSlot = NULL`; status Stopped; write one `TimesheetEntry` per segment per calendar day in `Asia/Kolkata` (C-01); ensure draft `Timesheet` for that week; reject overlapping entries for the same employee |
| Switch task | Stop current (with description) then start on another — or explicit switch API that keeps audit clear; document chosen UX |
| Auto-stop | Worker sets status Auto-stopped, closes segment, clears `activeSlot`, flags `autoStopped`; does **not** invent a confirmed end without employee |
| Confirm end | Employee confirms/corrects end time on Auto-stopped → Stopped; audited; then write timesheet entries |
| Elapsed | Always sum of segments from server timestamps; browser only displays |
| Idempotency | Critical start/stop accept idempotency keys per `docs/ARCHITECTURE.md` |
| Audit | `withAudit` on mutating services |

Remove or hide the Phase 2 assignee **Start work** bridge in UI once timer start covers Assigned → In Progress; keep server bridge only if needed for admin/tests, or remove and update call sites.

Hold on a task with a running timer: stop the timer first (per state machine §1) — enforce in task hold service.

### 4. UI + nav

| Surface | Purpose |
| --- | --- |
| Timer Dock | Live in app shell while a timer is open: task, elapsed (mono, from server timestamps), pause, stop, switch. Bottom-right desktop; sticky pill mobile. Replace Phase 1 placeholder behaviour (`components/ui/timer-dock.tsx`). |
| `/my-day` | Start timer on assigned / in-progress tasks; show running state |
| `/tasks/[id]` | Start / pause / stop for assignees |
| Auto-stopped confirm | Dialog or page to confirm/correct end time |
| `/timesheets` | Employee week grid **read** of draft timer-sourced entries; **no** submit button in Phase 3 |

Update shell nav for Timesheets where policy allows. Reuse existing primitives.

### 5. Jobs

Extend the existing `Job` worker (`worker/index.ts`):

| Job | Schedule | Behaviour |
| --- | --- | --- |
| Forgotten timers | Every 10 minutes | Find open sessions whose elapsed (or wall open time) exceeds `timer.maxOpenHours`; auto-stop and flag; notify employee to confirm end time (notification can be in-app flag if outbox is thin) |

Handlers must be idempotent (`dedupeKey` pattern already on `Job`).

### 6. Tests

| Layer | What |
| --- | --- |
| Unit | Timer status transitions; segment elapsed sum; midnight split helper; overlap detection |
| Integration | Start/pause/resume/stop; Assigned→In Progress on start; second open timer rejected; stop writes draft timesheet entries; auto-stop + confirm; audit; idempotency |
| E2E | Rohan start → pause → stop on a task; dock visible; week read shows entry |
| a11y | axe serious+critical on My Day with dock or `/timesheets` |

### 7. Report

When the gate is met, write `docs/phases/PHASE-3-REPORT.md` and a CHANGELOG entry. State MySQL and CloudPanel were **not** used. List: bridge removed/hidden, deferred timesheet approval, slot-2 gap. Stop for Phase 3 sign-off before Phase 4.

---

## Suggested build order

```mermaid
flowchart TD
  schema[Schema_migration_seed]
  perms[Permission_keys_seed]
  timerSvc[Timer_services]
  stopTs[Stop_writes_draft_entries]
  dock[Timer_Dock_UI]
  myDay[MyDay_task_start]
  job[Forgotten_timer_job]
  weekRead[Timesheets_week_read]
  tests[Vitest_Playwright]
  report[PHASE_3_REPORT]
  schema --> perms --> timerSvc --> stopTs
  timerSvc --> dock --> myDay
  stopTs --> weekRead
  timerSvc --> job
  myDay --> tests
  weekRead --> tests
  job --> tests
  tests --> report
```

---

## Phase 3 gate (definition of done)

| # | Requirement |
| --- | --- |
| 1 | `npm run build` succeeds. |
| 2 | SQLite schema + seed include time categories, timer/timesheet tables, `timer.maxOpenHours`; demo logins work. |
| 3 | Offline MySQL migration for the new models on disk. |
| 4 | Permission tests cover `timer:use` and timesheet read/write scopes used in Phase 3. |
| 5 | Timer start/pause/resume/stop under policy; Assigned → In Progress on start. |
| 6 | One active timer enforced; overlap rejected; stop writes draft timesheet entries with midnight split. |
| 7 | Live Timer Dock; My Day / task start; auto-stopped confirm path. |
| 8 | Forgotten-timer job auto-stops past max duration. |
| 9 | `/timesheets` week read of draft timer entries (no submit). |
| 10 | Tests recorded; MySQL/CloudPanel unused; `PHASE-3-REPORT.md` lists gaps. |

---

## Explicit non-goals

- Timesheet submit, approve, reject, correction request, manual entries, `TimesheetApproval` / entry revisions UI
- Evidence, submit-for-review, quality review / rework
- Slot-2 authorised exception timers
- KPI / appraisals / attendance / leave
- CloudPanel / live MySQL
- Committing git unless you ask

---

## Files expected by the end of Phase 3 (high level)

- Prisma Time models + migration + seed updates (`timer.maxOpenHours`, categories)
- `services/timer/*` (+ timesheet draft helpers)
- Live `TimerDock` in app shell; My Day / task timer actions; `/timesheets` read
- Forgotten-timer job handler
- Extended permissions + tests
- `docs/phases/PHASE-3-REPORT.md`
- CHANGELOG Phase 3 entry

---

## Proposed report sections (when Phase 3 finishes)

What was built; migrations; how to demo; tests with results; Start-work bridge retirement; deferred timesheet approval / slot-2; known limitations; proposed Phase 4 start (timesheet workflow + evidence groundwork as scoped then).

---

## Next action after this plan

Approve this document for **execution**. Until then, leave the workspace as Phase 2 app + this plan (no Phase 3 feature code).
