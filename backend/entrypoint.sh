#!/bin/sh
set -e

if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
  echo "Waiting for PostgreSQL..."
  python - <<'EOF'
import os, time, psycopg
dsn = (
    f"dbname={os.getenv('POSTGRES_DB', 'ptlens_dev')} "
    f"user={os.getenv('POSTGRES_USER', 'ptlens_user')} "
    f"password={os.getenv('POSTGRES_PASSWORD', '')} "
    f"host={os.getenv('POSTGRES_HOST', 'db')} "
    f"port={os.getenv('POSTGRES_PORT', '5432')}"
)
for attempt in range(30):
    try:
        with psycopg.connect(dsn, connect_timeout=3) as conn:
            conn.execute("SELECT 1")
        break
    except Exception:
        time.sleep(1)
else:
    raise SystemExit("PostgreSQL did not become ready in time.")
EOF
  python manage.py migrate --noinput
  python manage.py seed_roles
fi

exec "$@"
