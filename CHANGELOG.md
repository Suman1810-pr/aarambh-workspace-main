# Changelog

All notable changes to AarambhGrow Performance OS. Dates are in IST.

## Phase 8 Hardening & deployment (Master Prompt §§10 & 13) — 2026-12-01

### Added
- Security headers/CSP + Origin checks; IP login throttle; image re-encode (`sharp`); secret/deps audit scripts.
- Generated permission-matrix tests + IDOR sweep; `docs/TESTING.md`.
- MySQL `backup.sh` / `restore.sh` with retention; restore drill documented; health worker signal.
- `db:bootstrap` (no demo data); `admin:create` forces password change; employee CSV import.
- Role guides, `GO-LIVE-CHECKLIST.md`, Lighthouse/a11y scripts; refreshed `ENVIRONMENT.md` / `DEPLOYMENT.md`.

### Notes
- Local MySQL stand-in only. CloudPanel VPS still uninspected. LCP soft budget exceeded under headless cold load (~2.5s).

## Master Prompt Phase 7 dashboards / reports / notifications (MySQL) — 2026-12-01

### Added
- `NotificationOutbox` + dashboard/report indexes; `report:performance`, `notification:manage_self`.
- Full Command Center (filters, sparklines, attention queue, workload, project health) + My Day completion; `/dashboard` role router.
- Reports hub (13) with Excel/PDF exports and appraisal PDF.
- In-app notifications/preferences, emitters, outbox stubs; worker jobs for deadlines, outbox, appraisal pending, month-end snapshot.
- Settings hub (leave types, time categories); retired Soon nav items.

### Notes
- Email/WhatsApp delivery remain stubs. See `docs/phases/PHASE-DASHBOARDS-REPORT.md`.

## Phase 6 / Master Prompt §7 KPI & appraisal (MySQL) — 2026-12-01

### Added

- Full performance schema (KRA, weights, targets, evaluations, appraisals, PIP).
- Pure KPI metric calculators + golden fixtures 1A–8; versioned evaluation orchestrator.
- Appraisal workflow, Score Anatomy, published employee page, KPI settings, month-close checklist.
- Migration `20261201223000_phase6_kpi_appraisal`; IDOR/freeze integration + Playwright smoke.
- `PHASE-6-REPORT.md` §7 delivery addendum.

### Notes

- Verified on local MySQL only. Waiting for approval before further phase execute.

## Phase 7 / Master Prompt §6.6–6.7 attendance & leave gap-close (MySQL) — 2026-12-01

### Added

- Versioned attendance policy admin, holidays/special days; status engine; corrections; missing checkout.
- Leave types accrual fields; day-count; ledger credits/debits; clarify/cancel; document upload + IDOR-safe download.
- Heatmap, balance rings, team calendar, My Day check-in; `/reports/attendance` + `/reports/leave`.
- Migration `20261201220000_phase7_attendance_leave_gapclose`; unit/integration/Playwright coverage.
- `PHASE-7-REPORT.md` §6.6–6.7 addendum (Master Phase 5 = project Phase 7).

### Notes

- Verified on local MySQL only. Waiting for approval before further phase execute.

## Phase 5 / Master Prompt 6.5 quality gap-close (MySQL) — 2026-12-01

### Added

- Typed evidence (URL + file) with magic-byte validation; authenticated evidence download.
- Self-review block; rework reason codes + cause override; resubmit stamps; criteria manage UI.
- Review Workspace (`/reviews/[taskId]`) with lightbox, star keys 1–5, queue next/prev; queue filters.
- `/reports/quality` first-pass yield and rework analysis.
- Migration `reasonCode`; integration + Playwright coverage.
- `PHASE-5-REPORT.md` §6.5 addendum.

### Notes

- Verified on local MySQL only. Waiting for approval before further phase execute.

## Phase 3 Master Prompt 6.4 gap-close (MySQL) — 2026-12-01

### Added

- Full time categories + `timesheet.expectedDailyHours`; `Task.actualHours` rollup migration.
- Timer dock Switch task + mobile pill; slot-2 exception grant/start path.
- Timesheet week grid / day timeline / submission summary / week nav; entry revisions on edit.
- My Day daily productive ring + attendance check-in placeholder.
- `/reports/time` hours report (daily/weekly/monthly slices + compliance).
- Integration + Playwright coverage for concurrent start, overlap, immutability, correction, IDOR, full timer→approve flow.
- `PHASE-3-REPORT.md` §6.4 gap-close addendum.

### Notes

- Verified on local MySQL only. Waiting for approval before further phase execute.

## Phase 2 Master Prompt 6.2–6.3 gap-close (MySQL) — 2026-12-01

### Added

- Project health bands + activity feed; archive/completion polish; printable project summary.
- Task estimate revisions, attachments, proposal reject; `TaskRecurrence` + idempotent worker spawn.
- Task workspace table/board, saved filters, quick add, right-hand drawer (Time/Reviews placeholders).
- MySQL IDOR integration tests; `scripts/phase2-a11y-audit.mjs` for projects/tasks both themes.
- Expanded demo seed (client project, proposal, revisions, saved view, recurrence sample).
- `PHASE-2-REPORT.md` gap-close addendum (local MySQL 8.0.46 evidence).

### Notes

- Verified on local MySQL only (no SQLite for this gate). Waiting for approval before Phase 3 execute.

## Project locally complete (C-16) — 2026-12-01

- KPI-SPEC fixtures 1A/1B encoded and tested (`lib/kpi/fixtures.ts`).
- Phase 8 local gate: fixed `deploy.sh` shebang; `scripts/restore.sh`; `PHASE-8-PLAN.md` / `PHASE-8-REPORT.md`.
- Backup/restore smoke on SQLite; ROADMAP marked locally complete.
- Live CloudPanel/MySQL go-live still requires server credentials.

## Phases 5–7 continuous + Phase 8 prep — 2026-12-01

### Added

- Phase 5: quality criteria/reviews/rework; `/reviews`; task Approved path.
- Phase 6: `lib/kpi/math.ts` + unit tests (C-11 star scoring).
- Phase 7: attendance check-in/out, leave apply/approve, `/command-center` counts.
- Combined MySQL migration `20261201124554_phase5_7_quality_attendance`.
- `scripts/backup.sh`, `docs/phases/PHASE-8-PREP.md`, phase 5–7 reports, roadmap update.

### Notes

- Phase 8 live CloudPanel/MySQL deploy remains blocked without server access.

## Phase 4 — Timesheets, evidence, submit-for-review — 2026-12-01

### Added

- Timesheet approvals/revisions models; EvidenceItem; migration `20261201124308_phase4_timesheets_evidence`.
- Timesheet submit/approve/reject/correction/comment + manual entries; pending inbox UI.
- Task evidence URL + submit-for-review (unlocked from deferred transitions).
- `docs/phases/PHASE-4-REPORT.md`, `ROADMAP.md`, `PHASE-4-PLAN.md`.

## Phase 3 sign-off and continuous cadence — 2026-12-01

- Phase 3 approved (C-14).
- Added `docs/phases/ROADMAP.md` (phases 4–8) and `docs/phases/PHASE-4-PLAN.md`.
- Continuous execute through Phase 7; Phase 8 CloudPanel remains blocked without server access.

## Phase 3 — Timers and draft timesheet entries — 2026-12-01

### Added

- Prisma Time models (`TimeCategory`, `TimerSession`, `TimerSegment`, `Timesheet`, `TimesheetEntry`) and MySQL migration `20261201122817_phase3_timers_timesheets`.
- Seed: productive/break categories; `timer.maxOpenHours` = 10.
- Timer services (start/pause/resume/stop/switch, auto-stop + confirm, draft entries with IST midnight split, overlap checks, idempotency).
- Live Timer Dock in app shell; My Day / task Start timer; `/timesheets` week read + auto-stop confirm.
- Forgotten-timer job in the background worker.
- Tests: time-helpers unit, timer integration, Phase 3 Playwright + My Day axe.
- `docs/phases/PHASE-3-REPORT.md`.

### Changed

- Assignee Start work UI replaced by Start timer (Assigned → In Progress on timer start).
- Task hold blocked while a timer is open on the task.

### Notes

- Timesheet submit/approve and slot-2 exception timers deferred.
- CloudPanel and production MySQL were not exercised.
- Awaiting Phase 3 sign-off before Phase 4.

## Phase 2 sign-off and Phase 3 plan — 2026-12-01

- Phase 2 approved (C-13).
- Added `docs/phases/PHASE-3-PLAN.md` (timers + stop→draft timesheet entries; forgotten-timer job; no full timesheet approval). No Phase 3 application code yet; execution waits for a separate approve-to-build instruction.

## Phase 2 — Projects and tasks foundation — 2026-12-01

### Added

- Prisma Work models (projects, members, categories, complexity, tasks, assignments, checklist, subtasks, dependencies, comments, activity, deadline/estimate revisions) and MySQL migration `20261201120541_phase2_projects_tasks`.
- Seed: S/M/L/XL complexity, categories, demo project `PRJ-DEMO`, sample tasks for demo users.
- Project/task permission keys and `can()` scopes (membership, assignee, creator).
- Services for project/task CRUD, status transitions, assign (shares = 1), Start-work bridge, hold/resume/cancel, nested entities, revisions, audit, optimistic `version`.
- UI: `/projects`, `/projects/[id]`, `/tasks`, `/tasks/new`, `/tasks/[id]`, `/tasks/propose`, `/my-day`; shell nav by role.
- Tests: work-helpers unit, project-task integration, Phase 2 Playwright + `/my-day` axe.
- `docs/phases/PHASE-2-REPORT.md`.

### Notes

- Submit/review/rework rejected until later phases; timers deferred to Phase 3.
- CloudPanel and production MySQL were not exercised.

## Phase 1 sign-off and Phase 2 plan — 2026-12-01

- Phase 1 approved (C-12).
- Added `docs/phases/PHASE-2-PLAN.md` (projects and tasks foundation; no timers). No Phase 2 application code yet; execution waits for a separate approve-to-build instruction.

## Phase 1 completion pass — 2026-12-01

Closed remaining Phase 1 workstream gaps before sign-off.

### Added

- Design primitives: grade badge, table, tabs, dialog, sheet, skeleton, empty/error/denied, toast helper, command palette skeleton, timer dock placeholder; `/design-system` shows all.
- Forced `/change-password` flow when `mustChangePassword` is set; app routes gated until cleared.
- Employee edit; department/designation soft-delete; DepartmentLead assign/end UI.
- Shell breadcrumbs; Playwright 390px mobile shell check.
- Tests: `validateEnv`, login lockout, password-change integration, login axe, forced-password e2e.
- Dark token tweak: `--text-muted` / `--text-subtle` luminance raised for AA on surface-1.

### Updated

- `docs/phases/PHASE-1-REPORT.md` for completion-pass results (Vitest 24, Playwright 6 executed).

## Phase 1 — Foundation and design system — 2026-12-01

Application foundation on Next.js App Router with SQLite locally and MySQL-ready Prisma migrations.

### Added

- Next.js 16.4.6 app: auth, dashboard, employees, departments/designations, `/design-system`, health API.
- Prisma dual-DB path (MySQL schema + SQLite adapter), migration `20261201102608_init_phase1`, seed users/roles/permissions.
- Argon2id sessions, RBAC `can()`, audit wrapper, job worker stub, `ecosystem.config.js`, `deploy.sh`.
- Vitest unit/integration suite and Playwright e2e (login, design-system axe, create employee).
- `docs/phases/PHASE-1-REPORT.md`.

### Notes

- CloudPanel and production MySQL were not exercised.
- Session cookies use `Secure` only when `APP_URL` is `https://`.

## Phase 0 sign-off and Phase 1 plan — 2026-12-01

- Phase 0 approved (C-09). V-04 and V-05 confirmed (C-10, C-11).
- Added `docs/phases/PHASE-1-PLAN.md` (Foundation and design system). No application code yet; execution waits for a separate approve-to-build instruction.

## Phase 0 — Discovery, architecture, and design — 2026-12-01

No application code. Documents and static prototypes only.

### Added

- `DECISIONS.md` — confirmed choices, assumptions, technical decisions, and deviations from the brief.
- `docs/ENVIRONMENT.md` — inspection of the development machine and the pinned library versions.
- `docs/ARCHITECTURE.md` — layers, folder layout, auth, policy, audit, jobs, files, and the two-database rules.
- `docs/ERD.md` — data model as Mermaid diagrams, one per domain.
- `docs/DEPLOYMENT.md` — CloudPanel specification for the Prisma config, env files, `ecosystem.config.js`, and `deploy.sh`.
- `docs/PERMISSIONS.md` — permission matrix for the four roles.
- `docs/STATE-MACHINES.md` — allowed transitions for tasks, timers, timesheets, leave, attendance, targets, and appraisals.
- `docs/KPI-SPEC.md` — formulas and eight hand-calculated fixtures.
- `design/tokens.css` — design tokens for light and dark themes.
- `design/check-tokens.mjs` — contrast, sRGB gamut, and CVD distance checks for the tokens.
- `docs/DESIGN-SYSTEM.md` — component inventory and states.
- `docs/UI-DEFINITION-OF-DONE.md` — per-screen checklist.
- `design/prototypes/` — index plus six static screens: Command Center, My Day, Task drawer, Review Workspace, Score Anatomy, Timesheet week grid (`prototype.css`, `prototype.js`).
- `docs/phases/PHASE-0-REPORT.md` — the phase report.

### Decided

- Production is MySQL on CloudPanel; local development uses a SQLite file.
- Prisma pinned to 7.10.1; TypeScript pinned to 6.0.3.
- Default week Monday to Saturday, 09:30 to 18:00, `Asia/Kolkata`, with working days configurable.
- Meeting the task target scores 100.
