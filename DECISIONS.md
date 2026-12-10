# Decisions

Living record of architecture choices, assumptions, and trade-offs for AarambhGrow Performance OS.
Newest entries are added at the bottom of each section. Nothing here is deleted; a reversed decision gets a new entry that names the one it replaces.

Status values:

- **Confirmed** — you chose this.
- **Assumed** — my default. It stands until you change it.
- **Verified** — checked against the registry, the docs, or this machine.
- **To verify** — depends on something that can only be checked in a later phase.

## 1. Confirmed by you

| ID | Decision | Detail |
| --- | --- | --- |
| C-01 | Company timezone | `Asia/Kolkata`. All timestamps are stored in UTC and rendered in this zone. |
| C-02 | Working week | Monday to Saturday, 09:30 to 18:00. Working days are a setting: the attendance policy stores the set of weekdays, and a special working day can add an extra date. |
| C-03 | Target scoring | Delivering exactly the approved task target scores 100 on task target achievement. Output above target is shown (up to 120%) and does not raise the score. |
| C-04 | No local deployment | This PC is for development only. Production is CloudPanel with MySQL. |
| C-05 | Local database | A SQLite file (`prisma/dev.db`), used only because the dev server and tests need a database. |
| C-06 | Timesheet approval | Management only. Team Leaders view and comment. (From the brief.) |
| C-07 | No self-approval | Nobody approves their own timesheet, leave, task proposal, target, or appraisal. (From the brief.) |
| C-08 | Live KPI visibility | Management and Super Admin only. Team Leaders see operational metrics. Employees see only published appraisals. (From the brief.) |
| C-09 | Phase 0 signed off | 2026-12-01. You instructed implementation of the Phase 0 status plan through to the Phase 1 Foundation plan. Feature code may start in Phase 1. |
| C-10 | V-04 confirmed | Employee-caused rework hour rate uses share-adjusted estimate of tasks reviewed in the month as the denominator, not productive hours. |
| C-11 | V-05 confirmed | A review cycle score is the average of criterion stars × 20, kept to 2 decimals (for example 4.25 → 85.00), not snapped to whole-star buckets. |
| C-12 | Phase 1 signed off | 2026-12-01. Foundation and design system (including the completion pass) accepted. Phase 2 plan may be written; Phase 2 feature code waits for separate execute approval of `docs/phases/PHASE-2-PLAN.md`. |
| C-13 | Phase 2 signed off | 2026-12-01. Projects and tasks foundation accepted. Phase 3 plan may be written; Phase 3 feature code waits for separate execute approval of `docs/phases/PHASE-3-PLAN.md`. |
| C-14 | Phase 3 signed off | 2026-12-01. Timers and draft timesheet entries accepted. Continuous cadence through Phase 7 approved; Phase 4+ plans execute in-stream. Phase 8 remains CloudPanel-blocked without server access. |
| C-15 | Phases 4–7 complete (local) | 2026-12-01. Timesheets/evidence, quality review, KPI maths foundation, attendance/leave/Command Center lite delivered locally. Phase 8 live CloudPanel deploy still blocked. |
| C-16 | Project locally complete | 2026-12-01. Phases 0–7 feature gates + Phase 8 local prep (deploy/backup/restore scripts, offline MySQL migrations) accepted for local/demo use. Live CloudPanel go-live is a separate ops task when server access exists. |

## 2. Assumptions awaiting your confirmation

These answer the open questions in Section 15 of the brief, plus gaps the brief leaves open.

| ID | Assumption | Why this default |
| --- | --- | --- |
| A-01 | Break is 30 minutes, so expected daily hours are 8.00 (09:30 to 18:00 is 8.5 hours). | You gave the hours, not the break. 8.00 keeps the arithmetic simple. |
| A-02 | Grace period 15 minutes (late after 09:45). Under 4.00 worked hours is a Half Day. | Common practice; both are settings. |
| A-03 | Leave types: Casual 12, Sick 8 (document after 2 consecutive days), Earned 15 (accrued monthly, carry-forward capped at 30), Unpaid, 2 optional holidays. | Typical for a small Indian agency. |
| A-04 | Leave and attendance corrections are approved by the Team Leader of the department or by Management. A Team Leader's own requests go to Management. | The brief does not say who approves these. |
| A-05 | Attendance policy, leave policy, and the holiday calendar are managed by Super Admin and Management. | The brief gives system configuration to Super Admin and KPI configuration to Management; these sit between the two. |
| A-06 | Team Leaders do not see their team members' published appraisals. | Privacy by default. Easy to open up later; hard to take back. |
| A-07 | Complexity multipliers: S 0.75, M 1.00, L 1.50, XL 2.00. | Middle value is neutral; the spread is small enough that estimates still dominate. |
| A-08 | A task counts in the month of its final approval. | Matches the brief's default. Stored as the setting `kpi.creditMonth`. |
| A-09 | One Team Leader per department in the demo data. The model allows one person to lead several departments. | Fewest moving parts until you say otherwise. |
| A-10 | Managers mostly use desktops. Employees use phones for timer, check-in, leave, and task updates. | Matches Section 5.6 of the brief. |
| A-11 | Product name "AarambhGrow Performance OS", accent electric indigo, no logo (wordmark in type). | No brand assets were supplied. |
| A-12 | Backups stay on the server until you name an off-site location. | Nothing else is available yet. A server-only backup does not survive loss of the server. |
| A-13 | Employee records are kept for 7 years after exit, by soft deletion. | A placeholder, not legal advice. Confirm with whoever handles compliance. |
| A-14 | Audit log is readable by Super Admin and Management. | The brief does not say. |
| A-15 | Each user has exactly one role. | Keeps the permission matrix small and fully testable. |
| A-16 | The monthly task target is expressed in weighted hours (estimated hours times complexity). | It is the unit the achievement formula produces. |
| A-17 | Coverage below 70% flags an appraisal for manual review. Quality, deadline adherence, estimation accuracy, and rework each need at least 3 tasks. | The brief gives 3 as an example and leaves the threshold open. |
| A-18 | After a leave has started, only Management can cancel it. | The brief covers cancellation before the start date only. |

## 3. Technical decisions

| ID | Decision | Reason | Status |
| --- | --- | --- | --- |
| T-01 | Next.js 16.4.6 (App Router), React 19.3.1, Node.js 24. | Current stable on the registry on 2026-12-01. Next needs Node 20.9 or later. | Verified |
| T-02 | Prisma is pinned to 7.10.1 for both `prisma` and `@prisma/client`. | The `latest` tag of the CLI is 8.0.0-rc.36, a release candidate. 7.10.1 is the last stable pair. | Verified |
| T-03 | TypeScript is pinned to 6.0.3, not 7.0.2. | `typescript-eslint` 8.74.0 accepts TypeScript below 6.1.0 only. Prisma needs 5.4 or later. | Verified |
| T-04 | Two Prisma schema files carrying one set of models: MySQL is the source of truth, the SQLite copy is generated. | A Prisma schema is tied to one database type. See `docs/ARCHITECTURE.md`. | To verify (Phase 1) |
| T-05 | `better-sqlite3` is pinned to 12.11.1 and listed as an optional dependency. | `@prisma/adapter-better-sqlite3` 7.10.1 needs `^12.6.0`; 13.x is outside that range. Optional so a failed native build on the server cannot break the install. | Verified |
| T-06 | MySQL connections use `@prisma/adapter-mariadb` 7.10.1 (which pins `mariadb` 3.5.4). | It is Prisma's driver for both MySQL and MariaDB, so it works whichever CloudPanel installed. | To verify on the server |
| T-07 | Background jobs use a database `Job` table and a separate PM2 worker. No Redis, no BullMQ. | Redis is not installed here and is not confirmed on the server. | Verified locally |
| T-08 | Jobs are claimed with a conditional update, not row locks. | Works the same on SQLite and MySQL. | To verify (Phase 1) |
| T-09 | The worker is bundled to plain JavaScript at build time and run by `node`. | Avoids a TypeScript runtime in production. | To verify (Phase 1) |
| T-10 | Primary keys are ULID strings. | Sortable by creation time, safe to expose, no sequence to guess. | — |
| T-11 | Hours are `Decimal(7,2)`, scores `Decimal(5,2)`, rounded half-up to 2 places before every write. | SQLite does not enforce decimal precision, so the application must. | — |
| T-12 | One active timer per employee uses a nullable `activeSlot` column with a unique key on `(employeeId, activeSlot)`. | MySQL has no partial unique index. Both databases allow many NULLs in a unique index. | To verify (Phase 1) |
| T-13 | PDF export uses PDFKit 0.21.0. Excel uses ExcelJS 4.4.0. | Neither needs headless Chrome. | Verified (versions) |
| T-14 | Sessions are database rows; the cookie holds a random token and the database holds its hash. | A stolen database dump cannot be replayed as a session. | — |
| T-15 | `package.json` does not set `"type": "module"`, so `ecosystem.config.js` stays CommonJS. | You asked for that file name; PM2 loads it with `require`. | — |
| T-16 | Themes are switched with a `data-theme` attribute on the root element. | Works with `next-themes`, and avoids the CSS `light-dark()` function, which older phone browsers do not support. | — |
| T-17 | Every Prisma command in `package.json` passes `--config` explicitly. | Prisma 7.10 names the generated config `prisma7.config.ts`; not relying on auto-discovery avoids the naming question. | Verified (docs) |

## 4. Deviations from the brief

| ID | Brief says | What is done | Why |
| --- | --- | --- | --- |
| V-01 | `/design-system` route is a Phase 0 deliverable (5.9). | It is the first screen of Phase 1. Phase 0 delivers tokens, the component inventory, and six static prototypes. | Section 14 says Phase 0 has no feature code, and the route needs the app. |
| V-02 | MySQL everywhere. | SQLite locally, MySQL in production. | Your instruction (C-04, C-05). Cost: MySQL is first exercised on the server. |
| V-03 | Achievement is capped at 120%. | The score is capped at 100 when the target is met. 120% is a display cap only. | Your choice (C-03). |
| V-04 | Rework hours are divided by productive hours. | Rework hours are divided by the share-adjusted estimate of the tasks reviewed in the month. | Confirmed as C-10. Productive hours as the denominator would let more logged hours raise the score. |
| V-05 | "The overall rating maps to 20, 40, 60, 80 or 100." | A review cycle's score is the average of its criterion stars times 20, kept to 2 decimals (4.25 stars is 85.00). | Confirmed as C-11. Whole-star buckets throw away the detail the reviewer entered. |
| V-06 | Missing KPIs are dropped and the rest renormalised. | The same rule is applied one level down: a slot with two sub-metrics keeps the one that has data. | Otherwise one missing sub-metric would drop a whole 15-point slot. |
| V-07 | Deployment files are prepared in Phase 8. | They are specified now in `docs/DEPLOYMENT.md` and created at the start of Phase 1. | Your instruction to configure for CloudPanel from the start. |
| V-08 | Entity list in Section 8. | Added: `DepartmentLead`, `ComplexityLevel`, `Skill`, `TimerSegment`, `ReworkAttribution`, `SpecialWorkingDay`, `KPIWeightItem`, `ManagerRating`, `EmployeeKRA`, `NotificationPreference`, `IdempotencyKey`, `SavedView`. | Each is needed by a rule in the brief. Reasons are in `docs/ERD.md`. |
| V-09 | Plan order in `deploy.sh`: migrate, then build. | Build first, then back up and migrate. | A failed build then leaves the database untouched. |

## 5. Known trade-offs

- **SQLite locally, MySQL in production.** Column length limits and MySQL locking under concurrent writes cannot be seen on SQLite. The integration suite is rerun against MySQL on the server in Phase 8. Until then every phase report says MySQL has not been run.
- **Original estimate drives output credit.** The brief says achievement uses original estimated hours. An approved, client-caused estimate increase therefore adds no output credit. It does protect deadline and estimation scores. Left as the brief states it.
- **Estimation accuracy is symmetric.** Finishing well under the estimate lowers accuracy as much as overrunning it. Total hours worked are not an input.
- **In-place production build.** `next build` writes into the folder the running app serves from. Deploy outside office hours. A release-folder scheme can be added in Phase 8 if needed.
