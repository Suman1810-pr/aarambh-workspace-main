# Phase 0 report — Discovery, architecture, and design

**Date:** 2026-12-01  
**Status:** Signed off 2026-12-01 (C-09). V-04 and V-05 confirmed (C-10, C-11). Phase 1 may start.

This machine is Linux (bash). Your standing note about Windows commands was noted; Windows-only commands would fail here, so bash was used.

---

## What was built

Phase 0 produced architecture and design artefacts only. There is no application, no database schema on disk, no package install, and no git repository.

| Area | Deliverable |
| --- | --- |
| Decisions | Confirmed calendar and score-cap answers, SQLite-local / MySQL-production, assumptions, technical pins, deviations |
| Environment | Dev machine inspection and pinned library versions |
| Architecture | Layered shape, auth, RBAC, audit, jobs, two-database rules |
| Data model | Mermaid ERDs for all domains |
| Permissions | Role matrix and guards G1–G10 |
| Workflows | State machines for task, timer, timesheet, attendance, leave, KPI, appraisal, PIP, project, job |
| KPI | Formula v1 and eight hand-calculated fixtures (target = 100, Mon–Sat 09:30–18:00 IST) |
| Deployment | CloudPanel specification for Prisma, env, PM2, and `deploy.sh` (drafts only) |
| Design | OKLCH tokens, design-system notes, UI definition of done |
| Prototypes | Six static HTML screens plus an index, shared CSS/JS, light/dark toggle |

---

## Files added

### Root

- `DECISIONS.md`
- `CHANGELOG.md`

### Docs

- `docs/ENVIRONMENT.md`
- `docs/ARCHITECTURE.md`
- `docs/ERD.md`
- `docs/DEPLOYMENT.md`
- `docs/PERMISSIONS.md`
- `docs/STATE-MACHINES.md`
- `docs/KPI-SPEC.md`
- `docs/DESIGN-SYSTEM.md`
- `docs/UI-DEFINITION-OF-DONE.md`
- `docs/phases/PHASE-0-REPORT.md` (this file)

### Design

- `design/tokens.css`
- `design/check-tokens.mjs`
- `design/prototypes/index.html`
- `design/prototypes/prototype.css`
- `design/prototypes/prototype.js`
- `design/prototypes/command-center.html`
- `design/prototypes/my-day.html`
- `design/prototypes/task-drawer.html`
- `design/prototypes/review-workspace.html`
- `design/prototypes/score-anatomy.html`
- `design/prototypes/timesheet-week.html`

### Migrations

None. No Prisma schema was created in Phase 0.

---

## How to open the prototypes

From the project root:

```bash
python3 -m http.server 4173 --bind 127.0.0.1 --directory design
```

Then open:

- [http://127.0.0.1:4173/prototypes/](http://127.0.0.1:4173/prototypes/)
- Or any screen, for example [http://127.0.0.1:4173/prototypes/command-center.html](http://127.0.0.1:4173/prototypes/command-center.html)

Optional query: `?theme=light` or `?theme=dark`. The sun/moon control also toggles and stores the choice in `localStorage` under `agpm-theme`.

Check tokens:

```bash
node design/check-tokens.mjs
```

---

## Tests and checks actually run

| Check | Result |
| --- | --- |
| Application unit / integration / e2e tests | **Not run.** There is no app. |
| `node design/check-tokens.mjs` | Exit 0. All colours in sRGB. **58 of 58** contrast pairs pass in light and dark (56 base pairs plus 2 timeline-label pairs). Chart colour distances above the 0.06 OKLab threshold under normal / protan / deutan / tritan simulation. |
| `node --check design/prototypes/prototype.js` | Passed. |
| `bash -n` on the draft `deploy.sh` in `docs/DEPLOYMENT.md` | Passed earlier in Phase 0. |
| `node --check` on the draft `ecosystem.config.js` in `docs/DEPLOYMENT.md` | Passed earlier in Phase 0. |
| Mermaid diagrams in `docs/ERD.md` / state machines | **Not rendered.** Written as source only. |
| axe / Playwright | **Not run.** |
| MySQL / CloudPanel server | **Not inspected.** Local MySQL service state was not checked. |
| Package install / Next.js / Prisma generate | **Not done.** Pins are recorded only. |

### Prototype review (browser)

Served from `python3 -m http.server 4173 --bind 127.0.0.1 --directory design`. Reviewed in the Cursor browser.

| Screen | Light | Dark | Notes |
| --- | --- | --- | --- |
| Index | Yes | Yes | Theme toggle stores `agpm-theme`. |
| Command Center | Yes | Yes | Desktop ~1280px. Fixed empty grid cells in department bars; heat legend swatches; project card wrapping. |
| My Day | Yes | Yes | Desktop and **390×844**. No horizontal overflow. Touch targets raised to 44px on small screens. Dock pause/stop and FAB verified. Bottom padding so the last cards clear the dock. |
| Task drawer | Yes | Yes | Escape / scrim / close restore focus. Arrow keys move tabs. Time rows sum to 6.00 h. |
| Review Workspace | Yes | Yes | Keys 1–5 rate the active criterion and advance. Request rework shows reason fields. Sticky panel scrolls. |
| Score Anatomy | Yes | Yes | Fixture 7 numbers: contributions sum to **83.28**; adjustment +5.41 → **88.69**, grade A. |
| Timesheet week | Yes | Yes | Row totals, day columns, and unallocated (= at-work − logged) all check out. Day timeline block positions match 09:30–18:00. |

Fixes applied during review are in `design/prototypes/prototype.css`, the HTML pages, and the extra contrast pairs in `design/check-tokens.mjs`.

---

## Known limitations

1. **No feature code.** Phase 0 stopped before scaffolding.
2. **Prototypes are static and populated only.** No loading, empty, error, or permission-denied states.
3. **axe not run; full keyboard audit not done.** Spot checks only (drawer Escape/focus, tab arrows, review keys 1–5).
4. **Mermaid not validated** by a renderer.
5. **Deployment files are drafts in docs**, not created on disk. Syntax-checked only.
6. **Two-database approach** means the first real MySQL migrate runs on the server; Phase 8 must re-run integration tests on MySQL.
7. **Deviations still needing your confirmation** (see `DECISIONS.md`):
   - **V-04** — employee-caused rework hours ÷ share-adjusted estimate of tasks reviewed (not productive hours).
   - **V-05** — cycle score = mean stars × 20, unrounded until the final 2-decimal write.
8. **Assumptions** A-01–A-18 stand unless you change them (break length 30 min → 8.00 h day, leave quotas, TL appraisal visibility, complexity multipliers, etc.).
9. **CVD simulation** in the token checker is an approximation.
10. **Section 5.9 `/design-system` route** moved to Phase 1 (**V-01**) so Phase 0 stays free of feature code.

---

## Proposed next step

**Phase 1 — Foundation**, after you approve this report:

1. Initialise the Next.js App Router project with the pinned versions.
2. Create `prisma/schema.prisma` (MySQL) from `docs/ERD.md`, SQLite local path, adapters, env validation.
3. Create real `ecosystem.config.js` and `deploy.sh` from `docs/DEPLOYMENT.md`.
4. Seed roles/permissions, Argon2id auth, DB sessions.
5. Rebuild the design tokens and shell as React + shadcn/ui (including the deferred `/design-system` route).

**Signed off.** V-04 and V-05 confirmed. See `DECISIONS.md` C-09, C-10, C-11 and `docs/phases/PHASE-1-PLAN.md`.
