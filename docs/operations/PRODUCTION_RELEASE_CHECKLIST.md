# PTLens Production Release Checklist

- [ ] `POSTGRES_PASSWORD` aligned with production PostgreSQL 16 volume; `python manage.py migrate` applied cleanly.
- [ ] Docker images rebuilt (`docker compose up -d --build`) with `openpyxl==3.1.5`.
- [ ] `DEBUG=False`, strong random `DJANGO_SECRET_KEY`, strict `CORS_ALLOWED_ORIGINS` & `CSRF_TRUSTED_ORIGINS`.
- [ ] Database (`5432`) and Redis (`6379`) closed to public internet.
- [ ] TLS/HTTPS certificate issued with auto-renewal; HTTP → HTTPS redirect active.
- [ ] Live Stripe keys & webhook secret configured; webhook URL registered.
- [ ] Transactional SMTP/SES credentials configured and verified.
- [ ] Sentry DSN & uptime monitor active.
- [ ] Automated daily PostgreSQL backup cron enabled & staging restore drill verified.
- [ ] Client release approval obtained.
- [ ] Post-deployment smoke tests run across all 5 roles.
