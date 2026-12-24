# Database Backup and Restore Guide

Scripts created:
- [backup_postgres.sh](file:///d:/ptlens/infrastructure/scripts/backup_postgres.sh)
- [restore_postgres.sh](file:///d:/ptlens/infrastructure/scripts/restore_postgres.sh)

## Daily Automated Backup (Cron)
```bash
0 2 * * * POSTGRES_DB=ptlens_prod POSTGRES_USER=ptlens_user /opt/ptlens/infrastructure/scripts/backup_postgres.sh /var/backups/ptlens >> /var/log/ptlens_backup.log 2>&1
```

## Restore Verification (Staging Only)
```bash
POSTGRES_USER=ptlens_user /opt/ptlens/infrastructure/scripts/restore_postgres.sh \
  /var/backups/ptlens/ptlens_ptlens_prod_YYYYMMDDTHHMMSSZ.sql.gz \
  ptlens_staging_restore_check
```

## Recommended Targets (Confirm with Client)
- **Retention:** 14 days local + encrypted off-site copy (S3/B2/R2).
- **Restore Drills:** Monthly restore into an isolated staging DB + `python manage.py migrate --check`.
- **Never** overwrite production during a restore drill.
