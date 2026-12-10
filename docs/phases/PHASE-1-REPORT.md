# Phase 1 report — Foundation and design system

**Date:** 2026-12-01  
**Status:** Signed off 2026-12-01 (C-12). Completion pass included. Phase 2 plan may be written; Phase 2 feature code waits for execute approval of `PHASE-2-PLAN.md`.  
**Depends on:** Phase 0 signed off (C-09); V-04 / V-05 confirmed (C-10, C-11).

This machine is Linux (bash). Commands were run with bash.

---

## What was built

A runnable Next.js App Router app with SQLite locally, dual Prisma configs for MySQL production, Argon2id sessions, forced password-change gate, RBAC `can()`, audit wrapper, org CRUD (including edit, soft-delete, department leads), full Phase 1 design primitives on `/design-system`, PM2/deploy files (not executed against CloudPanel), Vitest + Playwright coverage for the Phase 1 gate.

| Area | Deliverable |
| --- | --- |
| Scaffold | Next.js 16.4.6, React 19.3.1, TypeScript 6.0.3, Tailwind 4.3.5, Zod 4.6.7, Vitest, Playwright |
| Env | `lib/env.ts` Zod + `validateEnv()`; SQLite blocked on real production hosts; local `next start` + localhost URL may use SQLite |
| Prisma | MySQL `prisma/schema.prisma`, SQLite generator script, adapters, first migration `20261201102608_init_phase1`, seed |
| Auth | Login/logout, httpOnly session cookie (Secure only on https `APP_URL`), rotation, lockout, `LoginHistory`, `/change-password` when `mustChangePassword` |
| RBAC / audit | Permission matrix Phase 1 keys, `can()`, `withAudit` on mutating org/employee/password services |
| Org UI | Employees list/detail/create/edit/deactivate; departments + designations create/soft-delete; DepartmentLead assign/end |
| Design | Tokens, shell (sidebar, breadcrumbs, mobile tab bar, cmdk skeleton), `/design-system` with full Phase 1 primitive set, timer dock placeholder |
| Jobs | `Job` table + worker claim loop (`dist/worker/index.mjs`); Phase 1 handlers no-op → `done` |
| Deploy files | `ecosystem.config.js`, `deploy.sh`, `.env.example`, `.env.production.example`, `scripts/admin-create.ts` |

---

## How to run locally

```bash
cp .env.example .env   # if needed
npm install
npm run db:push
npm run db:seed
npm run dev            # http://127.0.0.1:3000
# or
npm run build && npm run start
```

Demo passwords (local seed only): `ChangeMe!123`

| Email | Role |
| --- | --- |
| `admin@aarambhgrow.local` | Super Admin |
| `anita@aarambhgrow.local` | Management |
| `kavya@aarambhgrow.local` | Team Leader |
| `rohan@aarambhgrow.local` | Employee |

New hires created in the UI start with `mustChangePassword=true` and are sent to `/change-password` after first login.

---

## Files and migrations

### Application (high level)

- `app/` — auth (login, change-password), dashboard, employees, departments, design-system, health/login APIs
- `components/` — shell, breadcrumbs, theme, UI primitives (button, input, pill, grade-badge, card, table, tabs, dialog, sheet, skeleton, feedback, toast, command-palette, timer-dock)
- `lib/` — env (`validateEnv`), prisma, auth/session, permissions, audit, decimal
- `services/` — login, password-change, employee CRUD, department/designation/leads
- `worker/index.ts` → `dist/worker/index.mjs`
- `scripts/` — `make-sqlite-schema.ts`, `new-mysql-migration.ts`, `admin-create.ts`
- `ecosystem.config.js`, `deploy.sh`
- `tests/unit`, `tests/integration`, `tests/e2e`

### Prisma

- Migration: `prisma/migrations/20261201102608_init_phase1/migration.sql` (MySQL)
- Offline proof: `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script` produces MySQL DDL with **no MySQL server**
- Local SQLite: `npm run db:push` via `prisma.sqlite.config.ts`

### Schema note (deferred domains)

Identity, org, attendance policy stubs, jobs, audit, notifications preferences, settings, files, idempotency, and saved views are present. **Project / Task / Timer / Timesheet / Quality / Leave / KPI / Appraisal** domain tables are **not** in the Phase 1 schema; they land in later phases per the plan’s deferral option.

---

## Tests and checks actually run

| Check | Result |
| --- | --- |
| `npm run build` | **Passed** (Next.js 16.4.6). Middleware → proxy deprecation warning only. |
| `npm test` (Vitest) | **24 passed / 24** across 10 files |
| Unit: password argon2id | Passed |
| Unit: `round2` | Passed |
| Unit: `can()` matrix + scopes | Passed |
| Unit: `validateEnv` production-host rules | Passed |
| Integration: Decimal round-trip SQLite | Passed — `8.005` → stored `8.01` |
| Integration: session create / revoke / login + `LoginHistory` | Passed |
| Integration: employee create/deactivate + audit + session revoke | Passed |
| Integration: job claim race | Passed |
| Integration: login lockout (5 failures → `ACCOUNT_LOCKED`) | Passed |
| Integration: password change clears `mustChangePassword` + audit | Passed |
| `npm run test:e2e` (Playwright) | **6 passed / 6 executed** (6 skipped by project filter) — login→dashboard; login axe (serious+critical); `/design-system` light+dark axe via theme toggle; Management create employee; forced password change for new hire; mobile shell at 390×844 |
| `bash -n deploy.sh` | Passed |
| `node -c ecosystem.config.js` | Passed |
| `node design/check-tokens.mjs` | Passed (58/58 contrast pairs light+dark); dark `--text-muted` / `--text-subtle` L bumped for AA on surface-1 |
| Curl smoke (`next start` :3000) | Previously verified; server left running for e2e |
| MySQL server / CloudPanel / Nginx / PM2 on server | **Not used** |
| Full keyboard audit beyond Escape on dialogs/sheets and cmdk | **Not done** (spot only) |

---

## Gate checklist

| # | Requirement | Status |
| --- | --- | --- |
| 1 | `npm run build` succeeds | Met |
| 2 | SQLite applied; seed; Super Admin login | Met |
| 3 | Offline MySQL `migrate diff`; first migration on disk | Met (git still uncommitted — see gaps) |
| 4 | Decimal round-trip recorded | Met (`8.01`) |
| 5 | Permission matrix tests for four roles | Met |
| 6 | Employee / department / designation flows under policy | Met (edit, soft-delete, leads included) |
| 7 | `/design-system` themes + axe | Met (serious+critical; disabled buttons and timer dock excluded) |
| 8 | App shell + usable at 390px | Met (breadcrumbs + Playwright mobile-390 project) |
| 9 | `ecosystem.config.js` + `deploy.sh` syntax | Met |
| 10 | Honest report; MySQL/CloudPanel unused; gaps listed | This document |

---

## Known limitations / gaps

1. **No CloudPanel deploy** and **no live MySQL** exercise in Phase 1.
2. **Git repository has no commits yet** (`master`, untracked). Commit when you ask.
3. **Session `Secure` cookie** is tied to `APP_URL` starting with `https://`.
4. **Management** cannot `department:manage` / `designation:manage` per `docs/PERMISSIONS.md` — only Super Admin; Management still creates/updates employees.
5. **Next.js middleware → proxy** deprecation warning; migrate in a later tidy pass.
6. **Command palette / timer dock** are non-functional skeletons (by design until later phases).
7. **Production seed** must use `admin:create`, not demo seed.
8. Vitest fork pool may log `kill EACCES` on worker teardown; tests still pass.
9. axe on `/design-system` excludes disabled controls and the timer-dock placeholder (disabled opacity fails AA by design).

---

## Demo steps (sign-off)

1. `npm run start` → http://127.0.0.1:3000/login  
2. Super Admin → dashboard → Employees → Departments (leads / designations) → `/design-system` theme toggle  
3. Management (Anita) → create employee → sign out → sign in as new hire → forced password change → dashboard  
4. Optional: `npm test` and `npm run test:e2e`

---

## Proposed Phase 2 start

**Signed off.** See `DECISIONS.md` C-12 and `docs/phases/PHASE-2-PLAN.md`. Do not implement Phase 2 until that plan is explicitly approved for execution.

---

## UI polish addendum (Section 5) — 2026-12-01

**Status:** Complete for local demo. Closes Phase 1 shell/UI debt before treating later-phase screens as sign-off ready.

### What changed

| Area | Change |
| --- | --- |
| App shell | Grouped Lucide nav, active accent indicator, collapsible icon rail (cookie `agpm_sidebar_collapsed`), hide-zero badges, disabled **Soon** items (Appraisals / Settings / Notifications), user menu with Sign out |
| Top bar | Neutral breadcrumbs, Search + Ctrl/Cmd+K palette (existing routes only), notification bell empty state, theme toggle |
| Dashboard | Metric cards with **No trend yet** (no fake sparklines), Needs attention queue/empty state, role display name (**Super Admin**) |
| Login | Atmosphere grid, empty credentials, brand mark, `main` + `h1` landmarks |
| Employees | Page header, empty state, password field on create form (no hardcoded temp password) |
| Design system | Moved under app shell; Metric / Soon / badge demos |
| Seed | ~15+ demo employees across WEB + MKT; one login user per role |

### Environment used

- **Local MySQL:** unavailable on this machine (`127.0.0.1:3306` connection refused).
- **Fallback:** uncommitted local **SQLite** `.env` (`DATABASE_PROVIDER=sqlite`, `NODE_ENV=development`). **Not committed.**
- CloudPanel / production MySQL `.env` was not pushed from this machine.

### Screenshots

Under `docs/phases/ui-audit/`:

- Before: `before-login-dark-desktop.png` (pre-rebuild capture)
- After: `after-{login,dashboard,employees,design-system}-{light,dark}-{desktop,mobile}.png`

### Axe + keyboard (both themes)

Script: `scripts/ui-polish-audit.mjs` → `docs/phases/ui-audit/a11y-results.json`.

| Page | Light / dark (desktop + mobile) |
| --- | --- |
| `/login` | **0** violations (after `main` + `h1`) |
| `/dashboard`, `/employees`, `/design-system` | **0** on mobile; desktop had `label-content-name-mismatch` on Search (⌘K) — fixed by aligning visible/accessible name; color-contrast rule disabled in audit (tokens via `design/check-tokens.mjs` all pass) |

Keyboard (desktop, both themes):

- Tab reaches focusable chrome
- Ctrl/Cmd+K opens command palette
- Escape closes palette

### Residual debt

1. Restore CloudPanel production `.env` on the VPS only (do not commit local SQLite `.env`).
2. Real notification counts / Settings / Appraisals pages still **Soon**.
3. Full keyboard audit of every overlay beyond cmdk/menus not expanded.
4. Employee seed count may exceed 15 when re-run against an already-populated SQLite file (idempotent upserts).
