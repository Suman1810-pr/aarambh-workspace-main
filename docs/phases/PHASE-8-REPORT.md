# Phase 8 report — Hardening & deployment (Master Prompt §§10 & 13)

**Date:** 2026-12-01  
**Status:** Local MySQL stand-in hardening **complete**. CloudPanel VPS **not** inspected / not go-live.

## Verified on this host

| Check | Result |
| --- | --- |
| Facts | Node 24.22.0, MySQL 8.0.46 active, app `/home/starter/Desktop/Codewala/agpm`, `127.0.0.1:3000` — [`ENVIRONMENT.md`](../ENVIRONMENT.md) |
| Permission matrix | Generated Vitest: every role × permission (`permissions-matrix.generated.test.ts`) — 260 tests with IDOR suite |
| IDOR sweep | Tasks, timesheets, leave docs, unpublished KPI, reports, TL out-of-dept |
| Security headers / Origin | Middleware CSP + nosniff / frame / referrer / permissions-policy; mutating Origin check |
| Login throttle | Account lockout + per-IP failure window |
| Uploads | Magic bytes + sharp re-encode path + opaque storage keys |
| `npm run audit:secrets` | OK (287 files) |
| `npm run audit:deps` | Recorded `docs/phases/perf/npm-audit.json` (review highs; no force-fix applied) |
| Backup / restore drill | `scripts/backup.sh` → restore to `agpm_restore_scratch`; counts matched User 7 / Employee 18 / Task 10 |
| Health | `/api/health` returns `db` + informational `worker` |
| Bootstrap | `npm run db:bootstrap` (no demo); `admin:create` forces password change |
| Employee CSV | `/employees/import` + `services/employee/import.ts` |
| Guides | `docs/guides/{super-admin,management,team-leader,employee}.md` |
| Go-live | [`GO-LIVE-CHECKLIST.md`](../GO-LIVE-CHECKLIST.md) + rollback |
| A11y | `audit:a11y` (light/dark); tokens contrast bumped; notes in `PHASE-8-A11Y.md` |
| Lighthouse | Soft budgets: CLS 0 OK; LCP ~2.5–2.7s on cold headless (over 2.0s soft target) — `docs/phases/perf/lighthouse-summary.json` |
| Production build | `NODE_ENV=production npm run build` OK |

## Indexes / query budget

- Dashboards migration indexes retained (`Task` dept+status+deadline, `Timesheet` status+weekStart, `LeaveApplication` status+startDate, `Notification` user+readAt, `NotificationOutbox`).
- Command-center service remains batched (prior budget test).

## CloudPanel live gate (blocked)

See checklist — needs SSH, absolute data paths, PM2 on VPS, Nginx UI snippet, cron, TLS. Do **not** claim public go-live until that list is checked.

## Waiting for approval

Before further execute / live deploy credentials.
