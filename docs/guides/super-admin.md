# Super Admin guide

## First login

1. After `npm run db:bootstrap` and `npm run admin:create`, sign in.
2. Change password when prompted (`mustChangePassword`).
3. Open **Settings** → attendance policy, leave types, time categories, KPI.

## Daily

- **Employees** — create or **Import CSV**; link users with forced password change, or update any employee's password on their detail page.
- **Settings → User accounts & passwords** (`/settings/users`) — update/reset passwords and unlock accounts for any role (`super_admin`, `management`, `team_leader`, `employee`) and create logins for unlinked employees.
- **Settings → Change password** (`/settings/password`) — update your own password anytime (available from the user menu for all roles).
- **Departments** — codes and designations before imports.
- **Command Center** / **Reports** — org-wide operational view.
- **Appraisals** — calculate, adjust, approve, publish.
- Never use demo seed on production.

## Ops pointers

- Health: `GET /api/health`
- Deploy: `./deploy.sh`
- Backup: `./scripts/backup.sh`
- See [DEPLOYMENT.md](../DEPLOYMENT.md) and [GO-LIVE-CHECKLIST.md](../GO-LIVE-CHECKLIST.md).
