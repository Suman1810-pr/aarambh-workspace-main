# Phase 8 prep — CloudPanel / live MySQL

**Status:** Superseded by `PHASE-8-PLAN.md` / `PHASE-8-REPORT.md`. Local prep is complete; live deploy remains blocked without CloudPanel access.

## Already on disk (from Phase 1)

- `ecosystem.config.js`, `deploy.sh`, single `.env` / `.env.example`
- Offline MySQL migrations under `prisma/migrations/`
- Dual Prisma configs

## Added in continuous cadence

- `scripts/backup.sh` — SQLite copy locally; prints mysqldump guidance for MySQL

## Still required on the server

1. Inspect CloudPanel site user, Node 24+, MySQL database
2. `prisma migrate deploy` against production MySQL
3. Re-run integration suite against MySQL
4. Nightly cron calling backup + restore drill into scratch DB
5. Perf budgets (LCP/CLS) on mid-range device
6. Harden audit grants (no UPDATE/DELETE on AuditLog) if MySQL permits

Do not claim Phase 8 complete until those steps are executed on the server.
