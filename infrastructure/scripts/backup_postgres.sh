#!/usr/bin/env bash
set -euo pipefail

# PTLens automated PostgreSQL backup script
# Usage: POSTGRES_DB=ptlens_prod POSTGRES_USER=ptlens_user ./backup_postgres.sh /var/backups/ptlens

BACKUP_DIR="${1:-/var/backups/ptlens}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
DB_NAME="${POSTGRES_DB:-ptlens_dev}"
DB_USER="${POSTGRES_USER:-ptlens_user}"
DB_HOST="${POSTGRES_HOST:-localhost}"
DB_PORT="${POSTGRES_PORT:-5432}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/ptlens_${DB_NAME}_${TIMESTAMP}.sql.gz"

pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
  --format=plain --no-owner --no-acl | gzip > "$OUT_FILE"

sha256sum "$OUT_FILE" > "${OUT_FILE}.sha256"

# Retain last N days of backups
find "$BACKUP_DIR" -type f -name "ptlens_${DB_NAME}_*.sql.gz*" -mtime +"$RETENTION_DAYS" -delete

echo "Backup completed: ${OUT_FILE}"
