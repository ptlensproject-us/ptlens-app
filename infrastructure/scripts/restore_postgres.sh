#!/usr/bin/env bash
set -euo pipefail

# PTLens PostgreSQL restore script (staging/recovery verification)
# NEVER point this at a live production database without explicit release approval.

BACKUP_FILE="${1:?Usage: $0 <path-to-backup.sql.gz> <target-db-name>}"
TARGET_DB="${2:?Usage: $0 <path-to-backup.sql.gz> <target-db-name>}"
DB_USER="${POSTGRES_USER:-ptlens_user}"
DB_HOST="${POSTGRES_HOST:-localhost}"
DB_PORT="${POSTGRES_PORT:-5432}"

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

gunzip -c "$BACKUP_FILE" | psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$TARGET_DB" -v ON_ERROR_STOP=1
echo "Restore completed into database: ${TARGET_DB}"
