# Phase 2 plan — Projects and tasks foundation

**Status:** Plan ready. Do not write Phase 2 application code until this plan is explicitly approved for execution.  
**Date:** 2026-12-01  
**Depends on:** Phase 1 signed off (C-12).

Sources of truth: `DECISIONS.md`, `docs/ERD.md` (Work), `docs/PERMISSIONS.md`, `docs/STATE-MACHINES.md`, `docs/ARCHITECTURE.md`, `docs/UI-DEFINITION-OF-DONE.md`, `docs/DESIGN-SYSTEM.md`, Phase 1 app under `app/`, `services/`, `lib/`, `prisma/`.

---

## Goal

Projects and tasks are first-class in the running Next.js app (SQLite locally, MySQL-ready migrations). By the Phase 2 gate you can: create and transition projects; create, propose, assign, hold, resume, and cancel tasks; manage checklist/subtasks/comments/dependencies; request and approve deadline/estimate revisions; open a My Day lite view of assigned work — all under the permission matrix and state machines.

Out of Phase 2 (later phases): timers and timer dock behaviour, timesheets, evidence upload, submit-for-review, quality review/rework, KPI engine, recurrence generation, Command Center live metrics, Excel/PDF beyond stubs, CloudPanel deploy.

---

## Confirmed defaults for this phase

| Item | Choice |
| --- | --- |
| Scope | Projects + tasks foundation only |
| Timers | Deferred to Phase 3 |
| Bridge transition | Manual **Start work** (Assigned → In Progress) for assignees until Phase 3 timers own that transition |
| Submit / review / rework | Transition helpers exist but **reject** with a clear precondition / “later phase” error until evidence + quality land |
| Local DB | SQLite via existing dual-schema path |
| Production DB | MySQL migration SQL via offline `migrate diff`; not exercised on a live MySQL server |
| Seed | Demo project + sample tasks for seeded employees; ComplexityLevel S/M/L/XL from A-07 |
| Honesty | Never claim a test passed unless it was run |

Re-read current Next, Prisma 7, Zod 4, and in-repo Next docs under `node_modules/next/dist/docs/` before coding against remembered APIs.

---

## Workstreams

### 1. Schema and migration

From `docs/ERD.md` Work section, add to `prisma/schema.prisma` (MySQL source of truth), regenerate SQLite schema, commit a new MySQL migration folder via `scripts/new-mysql-migration.ts` / offline `migrate diff`:

**Required models**

- `Project`, `ProjectMember`
- `TaskCategory`, `ComplexityLevel`
- `Task`, `TaskAssignment`, `Subtask`, `TaskChecklistItem`, `TaskDependency`, `TaskComment`, `TaskAttachment`, `TaskActivity`
- `TaskDeadlineRevision`, `TaskEstimateRevision`

**Optional stub**

- `TaskRecurrence` only if needed as an FK placeholder; **no** recurrence job generation in Phase 2

**Still deferred**

- Timer*, Timesheet*, Evidence*, Quality*, Leave*, KPI*, Appraisal*

Apply locally with `npm run db:push` (SQLite). Extend `prisma/seed.ts`: categories for demo department(s), complexity levels, one active project with members, a few tasks in New / Assigned / In Progress for Rohan/Kavya/Anita.

Optimistic concurrency: `version` on `Project` and `Task` as in the ERD; stale updates → conflict error.

### 2. Permissions

Extend `lib/permissions/keys.ts`, `ROLE_MATRIX`, seed `Permission` / `RolePermission` rows from `docs/PERMISSIONS.md` Projects and tasks block:

- `project:read|create|update|archive`
- `task:read|create|propose|approve_proposal|assign|update|cancel|comment`
- `deadline_revision:request|approve`
- `estimate_revision:request|approve`

Wire `can()` scopes: department for Team Leader; project member / assignee / creator for Employee own; all for Management / Super Admin. Out-of-scope reads look like not-found. No self-approval of proposals or revisions (C-07 / guards).

### 3. Domain services

Under `services/project/` and `services/task/` (names may match repo conventions):

| Capability | Rules |
| --- | --- |
| Project CRUD + status | Transitions from `docs/STATE-MACHINES.md` §9. Completed only when every task is terminal (Approved or Cancelled). In Phase 2, tasks never reach Approved via review — Completing a project requires Cancelled (or leave Completed blocked until Phase 4 quality if no Approved tasks exist). Prefer: **Completed allowed only if all tasks are Cancelled or Approved**; if none are Approved yet, Management cancels remaining work or waits for later phases. Document the rule in the phase report. |
| Members | Add/remove `ProjectMember` with audit |
| Task create | Lead/Mgmt → status New; required title, department, category, priority |
| Task propose | Employee → Pending Approval with proposed estimate/deadline |
| Approve proposal | Lead/Mgmt (not proposer) → Assigned with complexity, estimate, assignees, shares summing to 1 |
| Assign | Shares total 1.00; activity log |
| Start work (bridge) | Assignee: Assigned → In Progress (temporary until Phase 3 timer start) |
| Hold / resume / cancel | Per state machine; hold reason required; resume returns to prior status |
| Checklist / subtasks | Toggle done; mandatory flags for checklist |
| Comments | Mentions JSON optional |
| Dependencies | Reject cycles |
| Activity | Append-only log on mutations |
| Revisions | Deadline/estimate request → approve/reject; originals never overwritten; Lead/Mgmt direct deadline change = request+approve in one step; estimate always needs a second person |
| Audit | `withAudit` on mutating services |

Submit-for-review / approve-review / rework: **do not implement UI**; server rejects if called.

### 4. UI routes

| Route | Purpose |
| --- | --- |
| `/projects` | List + create (policy) |
| `/projects/[id]` | Detail, members, status actions, linked tasks |
| `/tasks` | Filtered list (mine / department / project query params) |
| `/tasks/new` | Create (Lead/Mgmt) |
| `/tasks/[id]` | Detail drawer/page: status actions, assignments, checklist, subtasks, comments, activity, revisions |
| `/tasks/propose` | Employee proposal form |
| `/my-day` | Lite: today's assigned / in-progress tasks for the current employee (no timer) |

Update `components/layout/app-shell.tsx` nav by role. Reuse existing primitives (table, tabs, dialog, sheet, pill, empty/error/denied). Task drawer pattern from prototypes where practical.

### 5. Tests

| Layer | What |
| --- | --- |
| Unit | Project/task transition tables; share sum validation; dependency cycle detection |
| Integration | Create project/task; propose/approve; assign; start work; hold; revision approve; audit rows; version conflict |
| E2E | Management creates project + task; assign to Rohan; Rohan start work + checklist; department-scoped list for TL/Mgmt |
| a11y | axe serious+critical on `/tasks` or `/my-day` (one primary screen) |

### 6. Report

When the gate is met, write `docs/phases/PHASE-2-REPORT.md` and a CHANGELOG entry. State MySQL and CloudPanel were **not** used. List the Start-work bridge and deferred transitions. Stop for Phase 2 sign-off before Phase 3.

---

## Suggested build order

```mermaid
flowchart TD
  schema[Schema_migration_seed]
  perms[Permission_keys_seed]
  projectSvc[Project_services_UI]
  taskSvc[Task_services_transitions]
  nested[Checklist_comments_deps_revisions]
  myDay[My_Day_lite_nav]
  tests[Vitest_Playwright]
  report[PHASE_2_REPORT]
  schema --> perms
  perms --> projectSvc
  perms --> taskSvc
  taskSvc --> nested
  projectSvc --> myDay
  nested --> myDay
  myDay --> tests
  tests --> report
```

---

## Phase 2 gate (definition of done)

| # | Requirement |
| --- | --- |
| 1 | `npm run build` succeeds. |
| 2 | SQLite schema + seed include projects/tasks/complexity; demo logins still work. |
| 3 | Offline MySQL migration for the new models committed on disk. |
| 4 | Permission tests cover new project/task keys for four roles (including IDOR samples). |
| 5 | Project create + status transitions work under policy. |
| 6 | Task create / propose / approve / assign / start work / hold / cancel work under policy. |
| 7 | Checklist, subtasks, comments, dependency cycle rejection, and at least one revision path work. |
| 8 | My Day lite shows assignee tasks; nav role-aware. |
| 9 | Tests listed above run with pass/fail recorded; MySQL/CloudPanel unused. |
| 10 | `PHASE-2-REPORT.md` lists gaps (timers, review, bridge transition). |

---

## Explicit non-goals

- Timer start/stop/pause, timer dock live behaviour, forgotten-timer jobs
- Timesheets, evidence, quality review workspace
- KPI / appraisals / attendance / leave
- CloudPanel / live MySQL
- Recurrence generation
- Committing git unless you ask

---

## Files expected by the end of Phase 2 (high level)

- Prisma models + migration + seed updates
- `services/project/*`, `services/task/*` (or equivalent)
- App routes under `app/(app)/projects`, `tasks`, `my-day`
- Extended permissions + tests
- `docs/phases/PHASE-2-REPORT.md`
- CHANGELOG Phase 2 entry

---

## Proposed report sections (when Phase 2 finishes)

What was built; migrations; how to demo; tests with results; Start-work bridge note; known limitations; proposed Phase 3 start (timers).

---

## Next action after this plan

Approve this document for **execution**. Until then, leave the workspace as Phase 1 app + this plan (no Phase 2 feature code).
