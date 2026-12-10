# Phase 2 report — Projects and tasks foundation

**Date:** 2026-12-01  
**Status:** Signed off 2026-12-01 (C-13). Phase 3 plan may be written; Phase 3 feature code waits for execute approval of `PHASE-3-PLAN.md`.  
**Depends on:** Phase 1 signed off (C-12); `PHASE-2-PLAN.md` approved for execution.

This machine is Linux (bash). Commands were run with bash.

---

## What was built

Projects and tasks are first-class in the running Next.js app: Prisma Work models, RBAC keys, services with state machines and audit, UI routes, My Day lite, and tests. Timers, submit-for-review, and quality review remain deferred.

| Area | Deliverable |
| --- | --- |
| Schema | `Project`, `ProjectMember`, `TaskCategory`, `ComplexityLevel`, `Task`, `TaskAssignment`, `Subtask`, `TaskChecklistItem`, `TaskDependency`, `TaskComment`, `TaskAttachment`, `TaskActivity`, `TaskDeadlineRevision`, `TaskEstimateRevision`; `version` on Project/Task; no `TaskRecurrence` |
| Migration | MySQL offline `20261201120541_phase2_projects_tasks`; SQLite via `db:push` |
| Seed | Complexity S/M/L/XL (0.75/1/1.5/2); categories; project `PRJ-DEMO`; sample tasks New/Assigned/In Progress for demo users |
| Permissions | Project/task/revision keys + `can()` membership/assignee/creator scopes |
| Services | `services/project/crud.ts`, `services/task/crud.ts` — CRUD, transitions, members, assign (shares = 1), start-work bridge, hold/resume/cancel, checklist/subtasks/comments/deps, deadline revision, audit, version checks |
| Deferred rejects | Submit / review / rework rejected server-side with explicit `AppError` codes |
| UI | `/projects`, `/projects/[id]`, `/tasks`, `/tasks/new`, `/tasks/[id]`, `/tasks/propose`, `/my-day`; shell nav My Day / Projects / Tasks |
| Helpers | `lib/work/transitions.ts`, `shares.ts`, `dependencies.ts` |

---

## How to run / demo

```bash
npm run db:push
npm run db:seed
npm run build && npm run start   # http://127.0.0.1:3000
```

Demo passwords (local seed only): `ChangeMe!123`

| Email | Role |
| --- | --- |
| `anita@aarambhgrow.local` | Management — create project/task, assign |
| `rohan@aarambhgrow.local` | Employee — My Day, start work, checklist |
| `kavya@aarambhgrow.local` | Team Leader |
| `admin@aarambhgrow.local` | Super Admin |

**Demo path:** Anita → Projects (create / open demo) → Tasks → New → assign Rohan → Rohan login → My Day / task detail → Start work → toggle checklist. Propose flow at `/tasks/propose` for employees.

---

## Files and migrations

### Application (high level)

- `app/(app)/projects`, `tasks`, `my-day` — list/detail/create/propose
- `app/actions/projects.ts`, `tasks.ts` — server actions
- `services/project/crud.ts`, `services/task/crud.ts`
- `lib/work/*`, extended `lib/permissions/*`
- `components/layout/app-shell.tsx` — role-aware nav
- `tests/unit/work-helpers.test.ts`, extended `permissions.test.ts`
- `tests/integration/project-task.test.ts`
- `tests/e2e/phase2.spec.ts`

### Prisma

- Migration: `prisma/migrations/20261201120541_phase2_projects_tasks/migration.sql` (MySQL; offline; no live MySQL server)
- Local SQLite: `npm run db:schema:sqlite` + `db:push` + `db:generate`

### Project completion rule

A project may move to **Completed** only if every task is `cancelled` or `approved`. In Phase 2, tasks never reach `approved` via review, so completing a project typically means cancelling leftover work (or waiting for Phase 4 quality).

### Start-work bridge

Assignees use manual **Start work** (Assigned → In Progress). Phase 3 timers are expected to own this transition later.

---

## Tests and checks actually run

| Check | Result |
| --- | --- |
| `npm run build` | **Passed** (routes include `/projects`, `/tasks`, `/my-day`). Middleware → proxy deprecation warning only. |
| `npm test` (Vitest) | **36 passed / 36** across 12 files |
| Unit: project/task transitions, share sum, dependency cycles | Passed |
| Unit: `can()` including project/task keys | Passed |
| Integration: project create/active; task assign/start/hold + audit; stale version conflict; deadline revision auto-approve | Passed |
| Playwright `tests/e2e/phase2.spec.ts` (chromium) | **2 passed / 2** — Anita create project+task → assign Rohan → Rohan start work; `/my-day` axe serious+critical |
| Phase 1 e2e smoke (earlier this phase session) | Previously green; not re-run in the final gate pass |
| MySQL server / CloudPanel / Nginx / PM2 on server | **Not used** |

---

## Gate checklist

| # | Requirement | Status |
| --- | --- | --- |
| 1 | `npm run build` succeeds | Met |
| 2 | SQLite schema + seed include projects/tasks/complexity; demo logins work | Met |
| 3 | Offline MySQL migration on disk | Met (`20261201120541_phase2_projects_tasks`) |
| 4 | Permission tests for new keys / four roles | Met |
| 5 | Project create + status transitions under policy | Met |
| 6 | Task create / propose / approve / assign / start work / hold / cancel | Met |
| 7 | Checklist, subtasks, comments, dependency cycle rejection, revision path | Met |
| 8 | My Day lite + role-aware nav | Met |
| 9 | Tests recorded; MySQL/CloudPanel unused | Met |
| 10 | Report lists gaps (timers, review, bridge) | This document |

---

## Known limitations / gaps

1. **No timers** — timer dock remains a placeholder; Start-work is a manual bridge until Phase 3.
2. **Submit / review / rework** — rejected server-side; no UI; Approved via quality not available until later phases.
3. **No CloudPanel deploy** and **no live MySQL** exercise.
4. **Git** still uncommitted unless you ask to commit.
5. **TaskRecurrence** not modelled; no recurrence jobs.
6. **Evidence / attachments upload** UI not built (attachment model exists for later).
7. Vitest may log `kill EACCES` on fork teardown in restricted environments; tests still pass.
8. Next.js middleware → proxy deprecation warning unchanged.

---

## Proposed Phase 3 start

**Signed off.** See `DECISIONS.md` C-13 and `docs/phases/PHASE-3-PLAN.md`. Do not implement Phase 3 until that plan is explicitly approved for execution.

---

## Master Prompt §§6.2–6.3 gap-close addendum — 2026-12-01

**Status:** Complete on local MySQL. Waiting for approval before any Phase 3 execute.

Closes product gaps deferred from the original Phase 2 foundation gate (health, workspace views, estimate revisions, attachments, proposal reject, recurrence jobs, automated IDOR, UI DoD on project/task surfaces).

### MySQL evidence

| Item | Result |
| --- | --- |
| Server | MySQL **8.0.46** on `127.0.0.1:3306`, database `agpm` |
| Provider | `DATABASE_PROVIDER=mysql` (uncommitted local `.env`; **not** SQLite) |
| Migrations | **6** applied; `prisma migrate status` → schema up to date |
| Includes | `20261201160000` `TaskRecurrence` (+ prior Phase 1–7 migrations already on disk) |
| Seed | `npm run db:seed` against MySQL — roles/permissions + demo projects/tasks/proposal/checklist/revisions/saved view/recurrence |

### What closed vs Master Prompt

| Area | Delivered |
| --- | --- |
| Projects 6.2 | Health bands (`on_track` / `at_risk` / `off_track`), activity feed, archive/completion polish, printable summary |
| Tasks 6.3 | Estimate revisions (append-only), attachments via `FileAsset`, explicit proposal reject, `TaskRecurrence` + idempotent `task_recurrence_spawn` worker job |
| Workspace | Table + Board (`?view=`), saved filters (`SavedView`), quick add, right-hand drawer (Time/Reviews placeholders) |
| Permissions | Automated MySQL IDOR suite (`tests/integration/project-task-idor.test.ts`) |
| UI DoD | Axe `/projects`, `/tasks?view=table`, `/tasks?view=board` light+dark — **0** serious/critical |

### Tests run (this addendum)

| Check | Result |
| --- | --- |
| `npm run build` | Passed (prior rebuild this session) |
| Vitest `project-health` + `project-task-idor` | **7 passed** |
| Playwright `tests/e2e/phase2.spec.ts` (chromium) | **2 passed** (create/assign → Start timer; my-day axe) |
| `node scripts/phase2-a11y-audit.mjs` | **0** violations on projects + tasks table/board × light/dark |

### Seed snapshot (post re-seed)

| Table | Count |
| --- | ---: |
| Employees | 18 |
| Projects | 6 |
| Tasks | 10 |
| Saved views | 1 |
| Task recurrences | 1 |
| Estimate revisions | 1 |
| Proposals | 1 |

Demo logins unchanged (`ChangeMe!123`): admin / anita / kavya / rohan `@aarambhgrow.local`. Demo extras: `PRJ-CLIENT`, proposal `TSK-PROP-001`, checklist/subtask + estimate/deadline revision samples on `TSK-002`, Anita saved view “My open work”, weekly recurrence on `TSK-003`.

### Residual debt

1. **Calendar / Timeline** views — still out of scope.
2. Health still estimate/deadline-based (not live timesheet rollup).
3. Quality review → **Approved** path remains later-phase (placeholders in drawer).
4. Timer dock / Start-work bridge still Phase 3 territory (UI label may say Start timer).
5. CloudPanel live deploy not required for this gate; local `.env` must stay uncommitted.

**Stop.** Do not start Phase 3 feature work until this addendum is explicitly approved.
