# Phase 8 plan — Production deploy (CloudPanel)

**Status:** Hardening gate complete on local MySQL stand-in (2026-12-01). Live CloudPanel still blocked.  
**Date:** 2026-12-01  
**Depends on:** Phases 0–7 + dashboards locally complete.

## Local gate (done without CloudPanel)

- Security headers/CSP, Origin checks, IP throttle, upload re-encode, audits
- Generated permission matrix + IDOR sweep; TESTING.md
- MySQL backup/restore + retention; restore drill; `db:bootstrap`; CSV import; role guides; GO-LIVE checklist
- Lighthouse/a11y scripts; `deploy.sh` / `ecosystem.config.js`
- See `PHASE-8-REPORT.md`

## Live gate (requires CloudPanel)

1. Provision Node.js site + MySQL; fill single `.env` from `.env.example` (domain `workspace.aarambhgrow.tech`, port `9595`)
2. `npm ci && npm run db:migrate:deploy && npm run build`
3. `pm2 start ecosystem.config.js` (web + worker)
4. Health check; re-run integration suite against MySQL
5. Cron: nightly `backup.sh`; quarterly restore drill into scratch DB
6. Optional: revoke UPDATE/DELETE on `AuditLog` for app DB user

## Non-goals without credentials

Claiming production go-live, measuring LCP/CLS on the real host, or applying migrations to a live MySQL that this environment cannot reach.
