# Master Prompt Phase 7 — Dashboards, reports, notifications (MySQL)

**Date:** 2026-12-01  
**Note:** Repo Phase 7 already shipped attendance/leave (`PHASE-7-REPORT.md`). This delivery is tracked separately as dashboards/reports/notifications.

## Schema / permissions

- Migration `20261201230000_phase_dashboards_notif_outbox`: `NotificationOutbox` + indexes on Notification, Task, Timesheet, LeaveApplication.
- Permissions: `notification:manage_self`, `report:performance` (Mgmt/TL); `notification:read` retained for inbox.

## Command Center + My Day

- Service `services/dashboard/command-center.ts`: sticky URL filters, metric strip + sparklines, needs-attention queue, department comparison, workload heatmap, project health, published performers / needing support (+ live KPI for mgmt).
- TL hard-scoped to `ledDepartmentIds`.
- `/dashboard` role-routes Mgmt/TL → `/command-center`, Employee → `/my-day`.
- My Day: check-in/out, priority tasks + start timer, daily ring, upcoming deadlines, pending requests.

## Reports (13) + exports

- Hub `/reports` + routes for performance, kpi, department, tasks, deadlines, quality, time, attendance, leave, projects, workload, estimation.
- Shared builder `services/reports/build.ts`; Excel/PDF via `lib/export/*`.
- API: `/api/reports/[key]/export?format=xlsx|pdf`, `/api/appraisals/[id]/pdf`.

## Notifications + worker

- `/notifications` + `/notifications/preferences`; unread badge from DB.
- Emitters on assign, review/rework, timesheet approve/reject, leave decide, appraisal publish; deadline/outbox/appraisal jobs in worker.
- Outbox: `in_app` delivered immediately; `email`/`whatsapp` stub adapters.

## Settings hub

- `/settings` links attendance policy, leave types CRUD, time categories, KPI settings, notification preferences.
- Nav: Settings + Notifications no longer `soon`.

## Tests

- Unit: notification idempotency / preference skip / outbox drain.
- Integration: export totals match aggregates; employee IDOR on mgmt report; command-center query budget vs ~15–18 employees.
- Playwright: CC filters, export download, notifications + settings hub.

## Verification

- `prisma migrate deploy` (MySQL) + seed
- `npm run build`
- `npm test` / `npm run test:e2e` (chromium)

**Status:** Waiting for approval before further phase execute.
