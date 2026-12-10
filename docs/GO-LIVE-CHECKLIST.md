# Go-live checklist & rollback

CloudPanel cutover. Replace `<LIKE_THIS>` after inspecting the VPS ([ENVIRONMENT.md](ENVIRONMENT.md) §3). Local MySQL stand-in drills do **not** count as public go-live.

## Pre-flight

- [ ] Node ≥ 22.12 on site user; `npm -v` recorded
- [ ] MySQL/MariaDB version recorded; DB + user created
- [ ] `.env` from `.env.example`: `DATABASE_PROVIDER=mysql`, https `APP_URL`, absolute `UPLOAD_DIR`/`BACKUP_DIR`, `chmod 600 .env`
- [ ] `npm run db:bootstrap` (no demo data)
- [ ] `npm run admin:create -- <email> <password>` (forced password change)
- [ ] TLS certificate issued in CloudPanel
- [ ] Nginx vhost: `client_max_body_size 25m; proxy_read_timeout 120s; proxy_buffering off;`
- [ ] PM2 installed for site user; `pm2 startup` + `pm2 save`
- [ ] Cron: `30 20 * * * cd <APP_DIR> && ./scripts/backup.sh >> <LOG>`
- [ ] Restore drill into scratch DB succeeded once ([DEPLOYMENT.md](DEPLOYMENT.md) §9)
- [ ] `npm audit --omit=dev` reviewed; secret scan clean
- [ ] Employee CSV import dry-run on real staff file

## Cutover

1. Announce maintenance window.
2. Final `./scripts/backup.sh`.
3. `./deploy.sh` (migrate → build → `pm2 startOrReload` → health).
4. Smoke: login, change password, My Day / Command Center, one report export, health JSON includes `worker`.

## Rollback

1. `pm2 stop agpm-web agpm-worker`
2. Restore previous DB: `gunzip -c <BACKUP>.sql.gz | mysql --defaults-extra-file=<CNF> <DB_NAME>`
3. Restore uploads tarball into `UPLOAD_DIR` if needed
4. Check out previous release tag / copy previous `.next` if retained
5. `pm2 start ecosystem.config.js --update-env` (or prior ecosystem)
6. `curl -fsS http://127.0.0.1:<PORT>/api/health`

Migrations must stay forward-compatible (add-then-remove) so old code can run briefly after a failed reload.
