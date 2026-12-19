# Development Setup & Deployment Guide

## 1. Configure Environment Variables

```bash
cp .env.example .env
```

Never commit `.env` to Git. Set a strong random `DJANGO_SECRET_KEY` and `POSTGRES_PASSWORD`.

## 2. Build & Start Containers

```bash
docker compose up --build -d
```

## 3. Run Database Migrations

The backend entrypoint automatically waits for PostgreSQL, runs `python manage.py migrate`, and runs `python manage.py seed_roles` when `RUN_MIGRATIONS=true`. You can also invoke them manually:

```bash
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_roles
```

## 4. Create a Superuser

```bash
docker compose exec backend python manage.py createsuperuser
```

## 5. Run Backend Tests

```bash
docker compose exec backend pytest
```

## 6. Run Frontend Checks

```bash
cd frontend
npm install
npm run typecheck
npm run lint
npm run build
```

## 7. View Application Logs

```bash
docker compose logs -f backend
docker compose logs -f celery_worker
docker compose logs -f frontend
```

## 8. Staging & Production Deployment Process (Future Phases)

1. Push to `develop` (staging) or `main` (production) after PR review and green GitHub Actions CI (`backend`, `frontend`, and `docker` jobs).
2. Provision managed PostgreSQL, managed Redis, SMTP provider, TLS certificates, and secret manager entries (e.g., AWS Secrets Manager / GCP Secret Manager).
3. Run `DJANGO_SETTINGS_MODULE=config.settings.production` with `AUTH_COOKIE_SECURE=true`, `SESSION_COOKIE_SECURE=true`, and `CSRF_COOKIE_SECURE=true`.
4. Serve Django via Gunicorn behind Nginx with HTTPS termination, and serve the compiled `frontend/dist` bundle via Nginx or CDN.
5. Run database migrations as a dedicated release step prior to shifting traffic.
