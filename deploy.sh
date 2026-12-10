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

step "Sync DATABASE_URL from DB_* credentials"
# Rebuild DATABASE_URL in .env when discrete DB_* fields are present (URL-encodes password).
node <<'SYNC_DB_URL'
const fs = require("node:fs");
const path = ".env";
const raw = fs.readFileSync(path, "utf8");
const map = Object.create(null);
for (const line of raw.split(/\n/)) {
  if (!line || line.trim().startsWith("#")) continue;
  const i = line.indexOf("=");
  if (i === -1) continue;
  map[line.slice(0, i)] = line.slice(i + 1);
}
const user = map.DB_USER;
const pass = map.DB_PASSWORD;
const name = map.DB_NAME;
if (!user || !pass || !name) {
  if (!map.DATABASE_URL) {
    console.error("Set DB_USER, DB_PASSWORD, DB_NAME (or DATABASE_URL) in .env");
    process.exit(1);
  }
  console.log("WARN: DB_USER/DB_PASSWORD/DB_NAME incomplete; leaving existing DATABASE_URL");
  process.exit(0);
}
const host = map.DB_HOST || "127.0.0.1";
const port = map.DB_PORT || "3306";
const url =
  "mysql://" +
  encodeURIComponent(user) +
  ":" +
  encodeURIComponent(pass) +
  "@" +
  host +
  ":" +
  port +
  "/" +
  encodeURIComponent(name);
let out;
if (/^DATABASE_URL=/m.test(raw)) {
  out = raw.replace(/^DATABASE_URL=.*$/m, "DATABASE_URL=" + url);
} else {
  out = raw.replace(/\s*$/, "\n") + "DATABASE_URL=" + url + "\n";
}
fs.writeFileSync(path, out);
console.log("Updated DATABASE_URL for " + user + "@" + host + ":" + port + "/" + name);
SYNC_DB_URL

[ "$(envget NODE_ENV)" = "production" ] || die "NODE_ENV must be production in .env (local SQLite/dev .env was probably copied to the server). Set NODE_ENV=production, DATABASE_PROVIDER=mysql, DB_*, PORT=9595, and absolute UPLOAD_DIR/BACKUP_DIR."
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
  # Only pull when this branch tracks a remote. CloudPanel uploads / local-only
  # clones often have .git with no upstream — deploy the files already on disk.
  if git rev-parse --abbrev-ref '@{upstream}' >/dev/null 2>&1; then
    git pull --ff-only
  else
    printf 'No upstream set for this branch; skipping git pull (using files on disk).\n'
    printf 'To enable pull later: git remote add origin <url> && git branch -u origin/<branch>\n'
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
  body="$(curl -fsS "http://127.0.0.1:$PORT/api/health" 2>/dev/null)" || {
    sleep 1
    continue
  }
  if printf '%s' "$body" | grep -q '"status":"ok"'; then
    printf 'Healthy. Deploy complete.\n'
    exit 0
  fi
  sleep 1
done
die "The app did not answer healthy on /api/health within 30 seconds."
