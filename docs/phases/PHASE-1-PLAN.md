# Phase 1 plan — Foundation and design system

**Status:** Plan ready. Do not write application code until this plan is explicitly approved for execution.  
**Date:** 2026-12-01  
**Depends on:** Phase 0 signed off (C-09). V-04 / V-05 confirmed (C-10, C-11).

Sources of truth: `DECISIONS.md`, `docs/ENVIRONMENT.md`, `docs/ARCHITECTURE.md`, `docs/ERD.md`, `docs/PERMISSIONS.md`, `docs/DEPLOYMENT.md`, `docs/DESIGN-SYSTEM.md`, `docs/UI-DEFINITION-OF-DONE.md`, `design/tokens.css`, `design/prototypes/`.

---

## Goal

A runnable Next.js App Router app on this machine with SQLite, that can later deploy to CloudPanel with MySQL. By the Phase 1 gate you can: create the first Super Admin, log in and out, manage employees / departments / designations, see a role-aware dashboard shell, open `/design-system` in light and dark, and run the foundation tests.

Out of Phase 1 (later phases): projects, tasks, timers, timesheets, reviews, attendance, leave, KPI engine, Command Center data, Excel/PDF reports beyond stubs.

---

## Confirmed defaults for this phase

| Item | Choice |
| --- | --- |
| Package manager | npm (only one installed) |
| Pins | As in `docs/ENVIRONMENT.md` (Next 16.4.6, React 19.3.1, TS 6.0.3, Prisma 7.10.1, Tailwind 4.3.5, Zod 4.6.7, …) |
| Local DB | SQLite `prisma/dev.db` via `@prisma/adapter-better-sqlite3` |
| Production DB | MySQL via `@prisma/adapter-mariadb` (files ready; not exercised until a server exists) |
| Git | Initialise the repo at the start of Phase 1 if still uninitialised; commit only when you ask |
| Fonts | Geist via `next/font` (self-hosted) |
| Theme | `data-theme` on `<html>`, `next-themes` |
| Worker | Bundle with esbuild to `dist/worker/index.mjs`; PM2 config created but worker can idle with an empty job queue |
| Seed | Local/demo only. Production uses `admin:create` |

Re-read current Next, Prisma 7, Zod 4, Tailwind 4, and shadcn docs under `node_modules` (or official docs) before coding against remembered APIs.

---

## Workstreams

### 1. Project scaffold

1. Create the Next.js App Router TypeScript app in the existing `/home/starter/Desktop/Codewala/agpm` directory (do not wipe `docs/`, `design/`, `DECISIONS.md`, `CHANGELOG.md`).
2. Pin dependencies exactly from `docs/ENVIRONMENT.md`. Install `better-sqlite3` as optional.
3. Configure ESLint (`eslint-config-next`), Prettier, Vitest, Playwright (install browsers when e2e is first run).
4. Add `.gitignore` for `node_modules`, `.env`, `prisma/dev.db`, `prisma/sqlite/`, `generated/`, `.next`, `dist/`, uploads.
5. `lib/env.ts` — Zod validation of env at startup; refuse `DATABASE_PROVIDER=sqlite` when `NODE_ENV=production`.
6. Create `.env.example` and `.env.production.example` from `docs/DEPLOYMENT.md`. Local `.env` for development (not committed).

### 2. Prisma and dual-database

1. Write `prisma/schema.prisma` (MySQL) from `docs/ERD.md`, **Phase 1 subset first**, then enough stub tables that later phases do not force a rewrite of identity/org:
   - **Phase 1 required:** User, Role, Permission, RolePermission, Session, LoginHistory, Employee, Department, Designation, DepartmentLead, EmployeePosition, Skill (if referenced), AuditLog, Job, IdempotencyKey, Setting (or AppSetting), NotificationPreference (minimal if needed for shell).
   - **Deferred models** (may be empty stubs or omitted until their phase if omitting does not block migrations): Project, Task, Timer*, Timesheet*, Quality*, Attendance*, Leave*, KPI*, Appraisal*. Prefer **full ERD in one schema** if `migrate diff` stays manageable; otherwise document deferred tables in the phase report and add them in Phase 2+.
2. `prisma.config.ts`, `prisma.sqlite.config.ts`, `scripts/make-sqlite-schema.ts`, `scripts/new-mysql-migration.ts`.
3. Prove offline: `prisma migrate diff --from-schema … --to-schema … --script` with no MySQL server.
4. `lib/prisma.ts` adapter switch. Round-trip a Decimal(7,2) write/read on SQLite and record the result in the report.
5. First MySQL migration folder committed; local `db:push` against SQLite.
6. Seed: four roles, full permission matrix from `docs/PERMISSIONS.md`, demo departments/designations, sample employees (Anita Mehra Management, Rohan Deshmukh Employee, one Team Leader), attendance policy defaults (Mon–Sat 09:30–18:00, 30 min break, 15 min grace).

### 3. Deployment files (created, not run on CloudPanel)

From `docs/DEPLOYMENT.md`:

- `ecosystem.config.js` (`agpm-web`, `agpm-worker`)
- `deploy.sh` (build → backup → migrate → reload; `bash -n` must pass)
- Package scripts listed in the deployment doc
- `scripts/admin-create` (bundled for production)
- Document that CloudPanel/Nginx/MySQL were **not** exercised

### 4. Auth

- Argon2id hashing; login, logout, session cookie (httpOnly, Secure in production, SameSite=Lax), rotation on login.
- Failed-attempt throttling and `LoginHistory`.
- Forced password change on first login flag.
- Middleware / layout guard for `(app)` routes; public `(auth)/login`.
- Deactivate employee → revoke sessions in one transaction.

### 5. RBAC and audit

- Permission keys and scopes from `docs/PERMISSIONS.md`.
- `can(user, action, resource)` with deny-by-default; out-of-scope resources look like not-found.
- Generate a Vitest suite from the permission matrix (at least every role × critical action smoke; IDOR samples for employee own vs other).
- Audit wrapper on mutating services; no update/delete API for AuditLog.
- Job table + worker poll loop that claims with conditional update (handlers can be no-ops that mark success for Phase 1).

### 6. Organisation services and UI

- CRUD (soft delete) for Department, Designation, Employee, DepartmentLead, EmployeePosition, within policy.
- Employee list and detail; create/edit; activate/deactivate.
- Super Admin and Management can manage org data; Team Leader / Employee see what the matrix allows.

### 7. Design system and shell

1. Port `design/tokens.css` into the app (CSS variables + Tailwind 4 mapping).
2. Initialise shadcn/ui against Next 16.4 + Tailwind 4; verify generation before bulk components.
3. Build primitives and layout pieces from `docs/DESIGN-SYSTEM.md`: button, input, pill, grade badge, card, table shell, tabs, dialog, sheet/drawer, skeleton, empty/error/denied, toast, command palette (cmdk skeleton), timer dock placeholder (non-functional until Phase 3).
4. App shell: sidebar, top bar, breadcrumbs, theme toggle, mobile tab bar breakpoint matching prototypes.
5. **`/design-system`** — every component in light and dark (V-01).
6. Role-aware dashboard: empty or seeded summary cards (counts of employees / departments only — no fake KPI live scores for employees). Management sees more nav than Employee.

### 8. Health and observability

- `GET /api/health` — process up, DB ping, version/build id if available.
- Request ID on API errors (`code`, `message`, `fieldErrors`, `requestId`).
- Structured log level from `LOG_LEVEL`.

---

## Suggested build order

```mermaid
flowchart TD
  scaffold[Scaffold_and_env]
  prisma[Prisma_dual_DB]
  deployFiles[ecosystem_and_deploy_sh]
  auth[Auth_and_sessions]
  rbac[RBAC_and_audit]
  org[Employees_org]
  ui[Tokens_shell_design_system]
  dash[Role_dashboard]
  tests[Vitest_and_smoke_e2e]
  report[PHASE_1_REPORT]
  scaffold --> prisma
  prisma --> deployFiles
  prisma --> auth
  auth --> rbac
  rbac --> org
  scaffold --> ui
  org --> dash
  ui --> dash
  rbac --> tests
  org --> tests
  dash --> tests
  tests --> report
```

Stop and write `docs/phases/PHASE-1-REPORT.md` when the gate below is met. Do not start Phase 2 until that report is signed off.

---

## Phase 1 gate (definition of done)

| # | Requirement |
| --- | --- |
| 1 | `npm run build` succeeds locally. |
| 2 | SQLite schema applied; seed runs; Super Admin can log in. |
| 3 | Offline MySQL `migrate diff` verified; first migration committed. |
| 4 | Decimal round-trip on SQLite recorded. |
| 5 | Permission matrix tests pass for the four roles. |
| 6 | Employee / department / designation flows work under policy. |
| 7 | `/design-system` passes UI DoD items that apply (themes, keyboard spot check, axe on that page). |
| 8 | App shell matches prototype IA at desktop; employee shell usable at 390px. |
| 9 | `ecosystem.config.js` and `deploy.sh` exist and pass syntax checks. |
| 10 | Phase report lists every test run with pass/fail; states MySQL and CloudPanel were **not** used; lists gaps. |

Honesty rules from Section 0 still apply: never claim a test passed unless it was run.

---

## Tests to run in Phase 1

| Layer | What |
| --- | --- |
| Unit | Password hash verify, env validation, `can()` matrix cases, Decimal rounding helper |
| Integration | Login/session, employee create/deactivate, audit row written, job claim race (two claimants, one wins) |
| E2E (Playwright) | Login → dashboard; `/design-system` both themes; create employee as Management |
| a11y | axe on `/design-system` and login |

---

## Explicit non-goals

- Deploying to CloudPanel or connecting production MySQL.
- Task / timer / timesheet / review / attendance / leave / KPI features.
- Redis, email, WhatsApp, SSO.
- Seeding production with demo data.

---

## Files expected by the end of Phase 1 (high level)

- Next app under `app/`, `components/`, `lib/`, `services/`, `worker/`, `scripts/`, `tests/`
- `prisma/schema.prisma`, `prisma/migrations/…`, configs, seed
- `ecosystem.config.js`, `deploy.sh`, `.env.example`, `.env.production.example`
- `docs/phases/PHASE-1-REPORT.md`
- `CHANGELOG.md` Phase 1 entry

---

## Proposed report sections (when Phase 1 finishes)

What was built; files and migrations; how to run locally; tests run with results; screenshots or demo steps; known limitations (especially “MySQL not run”); proposed Phase 2 start.

---

## Next action after this plan

Approve this document for **execution**. Until then, leave the workspace as documents-only plus this plan.
