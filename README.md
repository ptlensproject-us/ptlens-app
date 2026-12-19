# PTLens — Commercial MVP (Phase 1 Foundation)

PTLens is a professional online assessment and diagnostic platform designed for candidates preparing for professional licensure examinations and the editorial and operational teams who manage content and candidate support.

This repository currently implements **Phase 1: Architecture, Authentication & Database Foundation**.

## Stack

- **Backend:** Python 3.12, Django 5.1, Django REST Framework 3.15, SimpleJWT (HttpOnly refresh cookie + in-memory access token), drf-spectacular (OpenAPI 3 / Swagger), Celery 5.4
- **Frontend:** React 19, TypeScript, Vite, Bootstrap 5, Axios, React Router 7, React Hook Form, Zod, Lucide Icons
- **Data & Infrastructure:** PostgreSQL 16, Redis 7, Docker & Docker Compose, Nginx, GitHub Actions

## Repository Structure

```text
ptlens/
├── backend/
│   ├── config/                # Split settings, URLs, WSGI/ASGI, Celery app
│   ├── apps/
│   │   ├── common/            # UUID base model, error envelope, health check, Celery task
│   │   ├── accounts/          # Custom User (UUID + email), Profile, Consent, JWT auth
│   │   ├── candidates/        # Candidate onboarding foundation model
│   │   ├── roles/             # 5 system roles, permissions, RBAC guards & admin APIs
│   │   ├── audit/             # Immutable append-only audit log
│   │   └── assessment_events/ # Append-only event-capture PoC with idempotency
│   ├── tests/                 # Automated pytest suite
│   ├── requirements/
│   ├── Dockerfile
│   └── entrypoint.sh
├── frontend/
│   ├── src/
│   │   ├── app/               # AuthContext (in-memory token), ToastContext
│   │   ├── components/        # Reusable accessible form fields, logo, error pages
│   │   ├── layouts/           # AuthLayout (split clinical folio), AppLayout (shell)
│   │   ├── features/
│   │   │   ├── authentication/
│   │   │   ├── administration/
│   │   │   └── profile/
│   │   ├── routes/            # ProtectedRoute & AppRouter
│   │   ├── services/          # Axios client + refresh queue + typed endpoints
│   │   ├── types/
│   │   └── styles/            # Design tokens & responsive theme CSS
│   └── Dockerfile
├── infrastructure/
│   └── nginx/                 # Reverse proxy foundation
├── docs/
│   ├── architecture/          # System architecture & Mermaid diagram
│   ├── database/              # ERD & future-ready domain roadmap
│   ├── api/                   # REST API & Swagger guide
│   └── development/           # Local Docker setup & CI/CD deployment guide
├── .github/workflows/ci.yml   # Backend, Frontend & Docker CI pipeline
├── docker-compose.yml
└── .env.example
```

## Quick Start (Docker Compose)

1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```
   Update `DJANGO_SECRET_KEY` and `POSTGRES_PASSWORD` in `.env` before running in shared environments.

2. Build and start all services:
   ```bash
   docker compose up --build -d
   ```

3. Verify the running services:
   - Frontend: `http://localhost:5173`
   - Backend API Health: `http://localhost:8000/api/v1/health/`
   - Swagger UI: `http://localhost:8000/api/docs/`
   - ReDoc: `http://localhost:8000/api/redoc/`
   - OpenAPI Schema: `http://localhost:8000/api/schema/`
   - Nginx Reverse Proxy: `http://localhost/`

4. Create a superuser and assign the `ADMINISTRATOR` role:
   ```bash
   docker compose exec backend python manage.py createsuperuser
   docker compose exec backend python manage.py seed_roles
   ```

5. Run backend tests:
   ```bash
   docker compose exec backend pytest
   ```

6. Run frontend checks and production build:
   ```bash
   cd frontend
   npm run typecheck
   npm run lint
   npm run build
   ```

## Documentation Index

- [Architecture Overview](docs/architecture/overview.md)
- [Database Schema & Future Domains](docs/database/schema.md)
- [API Endpoints & Swagger](docs/api/endpoints.md)
- [Development Setup & Deployment Process](docs/development/setup.md)

## Known Phase 1 Scope & Limitations

- Development uses Django's console email backend (`django.core.mail.backends.console.EmailBackend`). Verification and password reset links are logged to the backend console until SMTP credentials are supplied in `.env`.
- Full Question Bank, Assessment Builder, Timed Exam Player, Scoring Engine, Diagnostic Report Engine, Payments, and full Admin/Candidate Dashboards are intentionally **out of scope** for Phase 1.
