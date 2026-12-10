#!/usr/bin/env bash
# Database + uploads backup with retention.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="${BACKUP_DIR:-$ROOT/.data/backups}"
RETENTION="${BACKUP_RETENTION_DAYS:-14}"
mkdir -p "$OUT_DIR"

PROVIDER="${DATABASE_PROVIDER:-sqlite}"

backup_sqlite() {
  local DB_FILE="${DATABASE_URL:-file:./prisma/dev.db}"
  DB_FILE="${DB_FILE#file:}"
  if [[ "$DB_FILE" != /* ]]; then
    DB_FILE="$ROOT/$DB_FILE"
  fi
  local DEST="$OUT_DIR/sqlite-$STAMP.db"
  cp "$DB_FILE" "$DEST"
  echo "Wrote $DEST"
}

backup_mysql() {
  local DEST="$OUT_DIR/mysql-$STAMP.sql.gz"
  local CNF
  CNF="$(mktemp)"
  chmod 600 "$CNF"
  cat >"$CNF" <<EOF
[client]
host=${DB_HOST:-127.0.0.1}
port=${DB_PORT:-3306}
user=${DB_USER}
password=${DB_PASSWORD}
EOF
  mysqldump --defaults-extra-file="$CNF" --single-transaction --routines --triggers \
    "${DB_NAME}" | gzip -c >"$DEST"
  rm -f "$CNF"
  echo "Wrote $DEST"
}

backup_uploads() {
  local UP="${UPLOAD_DIR:-$ROOT/.data/uploads}"
  if [[ "$UP" != /* ]]; then
    UP="$ROOT/$UP"
  fi
  if [[ -d "$UP" ]]; then
    local DEST="$OUT_DIR/uploads-$STAMP.tar.gz"
    tar -czf "$DEST" -C "$(dirname "$UP")" "$(basename "$UP")"
    echo "Wrote $DEST"
  else
    echo "UPLOAD_DIR missing ($UP) — skipped"
  fi
}

prune() {
  find "$OUT_DIR" -type f \( -name 'mysql-*.sql.gz' -o -name 'sqlite-*.db' -o -name 'uploads-*.tar.gz' \) \
    -mtime "+$RETENTION" -print -delete || true
}

if [[ "$PROVIDER" == "mysql" ]]; then
  backup_mysql
else
  backup_sqlite
fi
backup_uploads
prune
echo "Backup complete (retention ${RETENTION}d)."
