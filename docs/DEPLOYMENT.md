# Deployment (CloudPanel)

**Status (2026-12-01, Phase 8 hardening):** Local MySQL stand-in verified. Scripts (`deploy.sh`, `ecosystem.config.js`, `scripts/backup.sh`, `scripts/restore.sh`, `db:bootstrap`, `admin:create`) exist in-repo. **CloudPanel VPS not inspected** — replace every `<LIKE_THIS>` with values from [`ENVIRONMENT.md`](ENVIRONMENT.md) §3 before live cutover.

Local stand-in facts (this PC): Node 24.22.0, MySQL 8.0.46, app root `/home/starter/Desktop/Codewala/agpm`, bind `127.0.0.1:3000`, DB `agpm` on `127.0.0.1:3306`, uploads `./.data/uploads`, backups `./.data/backups`.

## 1. Target

| Item | Value |
| --- | --- |
| Host | A VPS managed by CloudPanel, site type "Node.js" |
| Web process | `next start`, bound to `127.0.0.1` on the app port set in CloudPanel |
| Worker process | One Node.js process running background jobs |
| Process manager | PM2, running as the site user |
| Reverse proxy | Nginx, vhost managed by CloudPanel |
| Database | MySQL (or MariaDB, whichever CloudPanel installed) |
| Uploads | A folder outside the site root |
| This PC | Development only. Nothing is served or deployed from it. |

## 2. Two databases

| | Local | Production |
| --- | --- | --- |
| Database | SQLite file `prisma/dev.db` | MySQL |
| `DATABASE_PROVIDER` | `sqlite` | `mysql` |
| Prisma config | `prisma.sqlite.config.ts` | `prisma.config.ts` |
| Schema | `prisma/sqlite/schema.prisma` (generated) | `prisma/schema.prisma` (source of truth) |
| Schema applied by | `prisma db push` | `prisma migrate deploy` |
| Driver | `@prisma/adapter-better-sqlite3` | `@prisma/adapter-mariadb` |
| Demo data | `npm run db:seed` | Never. `npm run admin:create` makes the first Super Admin. |

The app refuses to start with `DATABASE_PROVIDER=sqlite` when `NODE_ENV=production`.

## 3. Prisma configuration

Prisma 7 keeps the database URL in a config file, not in the schema, and does not read `.env` by itself.

`prisma.config.ts` (MySQL):

```ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
```

`prisma.sqlite.config.ts` (local):

```ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/sqlite/schema.prisma",
  migrations: {
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
```

Schema header (`prisma/schema.prisma`):

```prisma
generator client {
  provider = "prisma-client"
  output   = "../generated/prisma"
}

datasource db {
  provider = "mysql"
}
```

Package scripts. Every Prisma command names its config file.

| Script | Command | Where |
| --- | --- | --- |
| `db:schema:sqlite` | `tsx scripts/make-sqlite-schema.ts` | Local |
| `db:push` | `npm run db:schema:sqlite && prisma db push --config prisma.sqlite.config.ts` | Local |
| `db:generate` | `prisma generate --config prisma.sqlite.config.ts` | Local |
| `db:seed` | `prisma db seed --config prisma.sqlite.config.ts` | Local |
| `db:migration:new` | `tsx scripts/new-mysql-migration.ts <name>` | Local |
| `db:generate:prod` | `prisma generate --config prisma.config.ts` | Server |
| `db:migrate:deploy` | `prisma migrate deploy --config prisma.config.ts` | Server |
| `admin:create` | `node --env-file=.env dist/scripts/admin-create.mjs` | Server |

`db:migration:new` writes a new folder under `prisma/migrations/` containing the SQL that takes the last committed schema snapshot to the current `prisma/schema.prisma`, using `prisma migrate diff --from-schema <snapshot> --to-schema prisma/schema.prisma --script`. It then updates the snapshot.

To verify in Phase 1, before anything depends on it:

- That `migrate diff` between two schema files runs with no MySQL server reachable.
- That the generated client works with both adapters from one `lib/prisma.ts`.
- The exact constructor arguments of each adapter, from the adapter's own docs.

## 4. Environment variables

One committed template: `.env.example`. A single real `.env` is used (never committed). There is no `.env.production` / `.env.local`.

CloudPanel target for this project: domain `workspace.aarambhgrow.tech`, app port `9595`, site user `workspace`, MySQL database `wsdb`.

| Variable | CloudPanel / production `.env` | Rule in production |
| --- | --- | --- |
| `NODE_ENV` | `production` | Must be `production`. |
| `APP_URL` | `https://workspace.aarambhgrow.tech` | Must start with `https://`. |
| `HOST` | `127.0.0.1` | Loopback only; Nginx is the public face. |
| `PORT` | `9595` | The app port set for the site in CloudPanel. |
| `DATABASE_PROVIDER` | `mysql` | Must be `mysql`. |
| `DB_HOST` / `DB_PORT` / `DB_NAME` / `DB_USER` / `DB_PASSWORD` | discrete MySQL fields | `deploy.sh` rewrites `DATABASE_URL` from these (URL-encodes the password). |
| `DATABASE_URL` | `mysql://…@127.0.0.1:3306/wsdb` | Kept in sync by deploy; password URL-encoded. |
| `AUTH_SECRET` | generated | At least 32 characters. `openssl rand -base64 48`. |
| `APP_TIMEZONE` | `Asia/Kolkata` | A valid IANA zone. |
| `UPLOAD_DIR` | `/home/workspace/agpm-data/uploads` | Absolute, outside the app folder. |
| `MAX_UPLOAD_MB` | `20` | Must not exceed the Nginx limit. |
| `BACKUP_DIR` | `/home/workspace/agpm-data/backups` | Absolute, outside the app folder. |
| `BACKUP_RETENTION_DAYS` | `14` | Whole number. |
| `LOG_LEVEL` | `info` | |

`lib/env.ts` validates these with Zod at startup and stops the app with a readable message when one is missing or wrong. `ecosystem.config.js` reads `HOST` and `PORT` from the same `.env`.

## 5. `ecosystem.config.js`

Draft. Not yet run.

```js
// PM2 process file for CloudPanel. Run as the site user from the app folder.
const fs = require("node:fs");
const path = require("node:path");
const { parseEnv } = require("node:util");

const appDir = __dirname;
const env = parseEnv(fs.readFileSync(path.join(appDir, ".env"), "utf8"));
const host = env.HOST || "127.0.0.1";
const port = env.PORT || "3000";

module.exports = {
  apps: [
    {
      name: "agpm-web",
      cwd: appDir,
      script: "node_modules/next/dist/bin/next",
      args: `start --hostname ${host} --port ${port}`,
      exec_mode: "fork",
      instances: 1,
      env: { NODE_ENV: "production" },
      max_memory_restart: "600M",
      kill_timeout: 10000,
      listen_timeout: 15000,
      time: true,
    },
    {
      name: "agpm-worker",
      cwd: appDir,
      script: "dist/worker/index.mjs",
      node_args: "--env-file=.env",
      exec_mode: "fork",
      instances: 1,
      env: { NODE_ENV: "production" },
      max_memory_restart: "300M",
      kill_timeout: 30000,
      restart_delay: 5000,
      time: true,
    },
  ],
};
```

Notes:

- No server path is written in the file. `cwd` is the folder the file sits in.
- The port and host are passed on the command line because the web server binds before Next reads `.env`.
- The worker runs one instance. Two would be safe (jobs are claimed atomically) but there is no need.
- `kill_timeout` on the worker is long so a running job can finish before the process stops.
- The memory limits are starting values. They are set from the server's real RAM.
- With one web process, a reload is a restart with a gap of a few seconds. Running two in PM2 cluster mode removes the gap and roughly doubles the memory; that is decided once the server's RAM is known.

Log rotation, once per server:

```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 14
pm2 set pm2-logrotate:compress true
```

## 6. `deploy.sh`

Draft. Not yet run. Run as the site user from the app folder: `./deploy.sh`.

```bash
#!/usr/bin/env bash
# Deploys AarambhGrow Performance OS on CloudPanel.
# Stops at the first failure. The running app is reloaded only after the
# build and the database migration have both succeeded.
set -Eeuo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

CURRENT_STEP="start"
RELOADED="no"
CNF=""

step() { CURRENT_STEP="$1"; printf '\n==> %s\n' "$1"; }
die()  { printf 'ERROR: %s\n' "$1" >&2; exit 1; }
cleanup() { [ -n "$CNF" ] && rm -f "$CNF"; return 0; }
on_error() {
  printf '\nDEPLOY FAILED at step: %s\n' "$CURRENT_STEP" >&2
  if [ "$RELOADED" = "no" ]; then
    printf 'The running app was not reloaded.\n' >&2
  else
    printf 'The app was reloaded but did not pass the health check. See: pm2 logs agpm-web\n' >&2
  fi
}
trap on_error ERR
trap cleanup EXIT

envget() { node --env-file=.env -p "process.env['$1'] ?? ''"; }

step "Preflight"
[ -f .env ] || die ".env is missing. Create .env from .env.example and fill CloudPanel values."
command -v node >/dev/null || die "node is not on PATH."
command -v pm2  >/dev/null || die "pm2 is not on PATH. Install it for this user: npm i -g pm2"
command -v mysqldump >/dev/null || die "mysqldump is not on PATH."

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 22 ] || die "Node.js 22.12 or later is required. Found $(node -v)."

[ "$(envget NODE_ENV)" = "production" ]     || die "NODE_ENV must be production."
[ "$(envget DATABASE_PROVIDER)" = "mysql" ] || die "DATABASE_PROVIDER must be mysql on the server."

PORT="$(envget PORT)"
UPLOAD_DIR="$(envget UPLOAD_DIR)"
BACKUP_DIR="$(envget BACKUP_DIR)"
RETENTION="$(envget BACKUP_RETENTION_DAYS)"
[ -n "$PORT" ]       || die "PORT is not set."
[ -n "$UPLOAD_DIR" ] || die "UPLOAD_DIR is not set."
[ -n "$BACKUP_DIR" ] || die "BACKUP_DIR is not set."

mkdir -p "$UPLOAD_DIR" "$BACKUP_DIR"
[ -w "$UPLOAD_DIR" ] || die "UPLOAD_DIR is not writable: $UPLOAD_DIR"
[ -w "$BACKUP_DIR" ] || die "BACKUP_DIR is not writable: $BACKUP_DIR"
chmod 750 "$UPLOAD_DIR" "$BACKUP_DIR"

# Database credentials go into a private temp file, not onto the command line.
CNF="$(mktemp)"
chmod 600 "$CNF"
node --env-file=.env -e '
  const u = new URL(process.env.DATABASE_URL);
  process.stdout.write([
    "[client]",
    "user=" + decodeURIComponent(u.username),
    "password=\"" + decodeURIComponent(u.password).replace(/"/g, "\\\"") + "\"",
    "host=" + u.hostname,
    "port=" + (u.port || "3306"),
    ""
  ].join("\n"));
' > "$CNF"
DB_NAME="$(node --env-file=.env -p 'new URL(process.env.DATABASE_URL).pathname.slice(1)')"

printf 'Node %s, database server %s\n' "$(node -v)" \
  "$(mysql --defaults-extra-file="$CNF" -N -e 'SELECT VERSION();')"

if [ -d .git ]; then
  step "Fetch code"
  if git rev-parse --abbrev-ref '@{upstream}' >/dev/null 2>&1; then
    git pull --ff-only
  else
    printf 'No upstream set; skipping git pull (using files on disk).\n'
  fi
fi

step "Install dependencies"
npm ci --include=dev

step "Generate Prisma client"
npm run db:generate:prod

step "Build"
npm run build

step "Back up database"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mysqldump --defaults-extra-file="$CNF" --single-transaction --routines --triggers \
  --no-tablespaces "$DB_NAME" | gzip > "$BACKUP_DIR/agpm-$STAMP.sql.gz"
if [ -n "$RETENTION" ]; then
  find "$BACKUP_DIR" -name 'agpm-*.sql.gz' -mtime +"$RETENTION" -delete
fi

step "Apply database migrations"
npm run db:migrate:deploy

step "Reload processes"
pm2 startOrReload ecosystem.config.js --update-env
RELOADED="yes"
pm2 save

step "Health check"
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null; then
    printf 'Healthy. Deploy complete.\n'
    exit 0
  fi
  sleep 1
done
die "The app did not answer on /api/health within 30 seconds."
```

Order, and why:

1. **Preflight.** Fails early on a missing `.env`, a wrong database type, or an unwritable folder.
2. **Install, generate, build.** A failure here leaves the database untouched.
3. **Backup, then migrate.** Every migration is preceded by a dump.
4. **Reload, then health check.** The app is reloaded only after everything before it succeeded.

Known weaknesses of this draft:

- **The build is in place.** `next build` writes into the `.next` folder the running app reads from. During the build, and after a failed build, the running app may serve errors. Deploy outside office hours. Building into a separate folder and swapping it in is tested in Phase 8.
- **Build memory.** On a small VPS `next build` may run out of memory. The fix is swap, or building elsewhere and uploading the result. Decided once the server's RAM is known.
- **Migration after a failed reload.** If the health check fails, the database is already migrated. Migrations are therefore written so the previous version of the code still works against the new schema (add first, remove in a later release).
- **First run.** `npm run admin:create` is run once by hand after the first successful deploy.

## 7. First-time server setup

Done once, by hand, after reading the server facts listed in `ENVIRONMENT.md`.

1. In CloudPanel, create a **Node.js** site for `<DOMAIN>`. Note the site user and the app port.
2. In CloudPanel, create the database and its user. Note the name, user, and password.
3. Issue the TLS certificate for the domain in CloudPanel.
4. Sign in over SSH as the site user.
5. Confirm Node.js is 22.12 or later. If not, install a newer version for this user.
6. Install PM2 for this user: `npm i -g pm2`.
7. Put the code in the site root (clone the repository, or upload it).
8. Copy `.env.example` to `.env`, fill CloudPanel values (port `9595`, MySQL `wsdb` / `wsuser`, absolute upload/backup paths under `/home/workspace/agpm-data`), and run `chmod 600 .env`.
9. Run `./deploy.sh` (it syncs `DATABASE_URL` from `DB_*` then migrate/build/reload).
10. Run `npm run admin:create` and follow the prompts.
11. Make PM2 start on boot: run `pm2 startup`, then run the one command it prints (needs root), then `pm2 save`.
12. Add the Nginx settings from section 8.
13. Add the backup schedule from section 9.

## 8. Nginx

CloudPanel's Node.js vhost already proxies the domain to `127.0.0.1` on the app port. The site user cannot edit Nginx from the shell, so these lines are added in **CloudPanel → Sites → `<DOMAIN>` → Vhost**, inside the `server` block that listens on 443:

```nginx
client_max_body_size 25m;
proxy_read_timeout 120s;
proxy_buffering off;
```

- `client_max_body_size` must be larger than `MAX_UPLOAD_MB`.
- `proxy_buffering off` lets pages stream.
- Security headers, including the Content Security Policy, are sent by the app, not by Nginx, so they are defined in one place.
- The upload folder is outside the site root, so Nginx cannot serve it. Files are reached only through the app's download route.

The exact template CloudPanel generated is read from the server before these lines are added.

## 9. Backups

`scripts/backup.sh` dumps MySQL (`mysqldump --single-transaction` → `.sql.gz`), tars `UPLOAD_DIR`, and prunes files older than `BACKUP_RETENTION_DAYS` (default 14).

Local stand-in restore drill (2026-12-01): backup wrote `.data/backups/mysql-*.sql.gz`; `./scripts/restore.sh <dump> agpm_restore_scratch` matched User/Employee/Task counts (7/18/10).

```cron
30 20 * * * cd <APP_DIR> && ./scripts/backup.sh >> <SITE_HOME>/agpm-data/backup.log 2>&1
```

`30 20` UTC is 02:00 IST (confirm server TZ).

Scratch restore (prefer before go-live; already run on stand-in):

```bash
./scripts/restore.sh "$BACKUP_DIR/mysql-<STAMP>.sql.gz" agpm_restore_scratch
```

Production rollback restore:

```bash
pm2 stop agpm-web agpm-worker
gunzip -c <BACKUP_FILE>.sql.gz | mysql --defaults-extra-file=<CNF> <DB_NAME>
# optional: tar -xzf uploads-….tar.gz -C "$(dirname "$UPLOAD_DIR")"
pm2 start agpm-web agpm-worker
curl -fsS http://127.0.0.1:<APP_PORT>/api/health
```

**On-box backups only.** Off-site copy is decision A-12.

### Production bootstrap (no demo data)

```bash
npm run db:migrate:deploy
npm run db:bootstrap
npm run admin:create -- <email> '<password>'
```

Never run `npm run db:seed` on production (demo passwords).

## 10. Routine operations

| Task | Command |
| --- | --- |
| Deploy a new version | `./deploy.sh` |
| See process state | `pm2 status` |
| Tail logs | `pm2 logs agpm-web` or `pm2 logs agpm-worker` |
| Restart the worker only | `pm2 restart agpm-worker` |
| Check health | `curl -fsS http://127.0.0.1:<APP_PORT>/api/health` |

## 11. Still unknown

Read from the server before the first deploy:

- Node.js version and how it is installed.
- MySQL or MariaDB, and the version.
- RAM and swap.
- Site user, home folder, site root, and app port.
- Whether build tools for native modules are present.
- The server clock's timezone.
