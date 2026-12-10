#!/usr/bin/env bash
# Restore MySQL dump into a scratch database and compare approximate table counts.
# Usage: ./scripts/restore.sh <path-to-mysql-*.sql.gz> [scratch_db_name]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

DUMP="${1:-}"
SCRATCH="${2:-agpm_restore_scratch}"
if [[ -z "$DUMP" || ! -f "$DUMP" ]]; then
  echo "Usage: $0 <mysql-YYYYMMDD.sql.gz> [scratch_db]" >&2
  exit 1
fi

if [[ "${DATABASE_PROVIDER:-sqlite}" != "mysql" ]]; then
  echo "SQLite restore: copy dump over a stopped app DB, then restart." >&2
  echo "MySQL restore drill is the supported Phase 8 path." >&2
  exit 2
fi

CNF="$(mktemp)"
chmod 600 "$CNF"
cat >"$CNF" <<EOF
[client]
host=${DB_HOST:-127.0.0.1}
port=${DB_PORT:-3306}
user=${DB_USER}
password=${DB_PASSWORD}
EOF

mysql --defaults-extra-file="$CNF" -e "DROP DATABASE IF EXISTS \`$SCRATCH\`; CREATE DATABASE \`$SCRATCH\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
gunzip -c "$DUMP" | mysql --defaults-extra-file="$CNF" "$SCRATCH"

echo "Restored into $SCRATCH. Row counts (prod vs scratch):"
for T in User Employee Task Notification Job; do
  PROD=$(mysql --defaults-extra-file="$CNF" -N -e "SELECT COUNT(*) FROM \`${DB_NAME}\`.\`$T\`;" 2>/dev/null || echo "?")
  SCR=$(mysql --defaults-extra-file="$CNF" -N -e "SELECT COUNT(*) FROM \`$SCRATCH\`.\`$T\`;" 2>/dev/null || echo "?")
  echo "  $T: prod=$PROD scratch=$SCR"
done

rm -f "$CNF"
echo "Restore drill finished. Drop scratch when done: DROP DATABASE \`$SCRATCH\`;"
