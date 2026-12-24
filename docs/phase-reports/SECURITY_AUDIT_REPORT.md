# PTLens Security Audit Report

**Audit Date:** 2026-12-23

## Verified Security Controls
| Control | Status | Evidence |
| --- | --- | --- |
| Production `DEBUG = False` & mandatory secret key | **PASS** | `backend/config/settings/production.py` raises `ImproperlyConfigured` if default key used |
| HTTPS, HSTS (1 yr, preload), `nosniff`, `DENY` framing | **PASS** | `production.py` & `infrastructure/nginx/nginx.conf` |
| Secure HttpOnly refresh cookies & in-memory JWT access | **PASS** | `frontend/src/services/api.ts`, `backend/config/settings/base.py` |
| Refresh-token rotation & blacklisting | **PASS** | SimpleJWT config + `test_auth.py` |
| Rate limiting on auth endpoints | **PASS** | DRF throttle scopes (`auth_login`, `auth_register`, `auth_password`, `auth_verify`) |
| Server-side RBAC (5 roles, 22 permissions) | **PASS** | Verified in `test_rbac_and_db.py`, `test_phase2_completion.py`, `test_phase5_commerce_and_ops.py` |
| Answer-key protection (`is_correct` never leaked) | **PASS** | `AssessmentPreviewView`, `AttemptQuestionsView`, `CandidateAttemptResultsView` |
| IDOR prevention on attempts & notifications | **PASS** | Verified `404` on cross-user access (`test_phase3_attempts_and_telemetry.py`, `test_admin_analytics_and_notifications.py`) |
| Webhook HMAC-SHA256 verification & poisoning protection | **PASS** | Bad signatures rejected **before** writing `PaymentWebhookEvent.event_id` |
| Declarative diagnostic rules (no `eval()` / RCE) | **PASS** | `apps/scoring/services.py` (`_evaluate_declarative_condition`) |
| Append-only audit, events, revisions, snapshots | **PASS** | Model `save()`/`delete()` guards raise `PermissionDenied` |
| De-identified CSV exports | **PASS** | SHA-256 email redaction verified in `test_phase5_commerce_and_ops.py` |

## Open Hardening Items (Pre-Launch)
1. Configure real `DJANGO_SECRET_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and live SMTP credentials via host secret manager (never commit `.env`).
2. Terminate TLS (Let's Encrypt / Certbot) on Nginx for the client's production domain and restrict PostgreSQL (`5432`) / Redis (`6379`) to internal Docker network only in production Compose.
3. Run OWASP ZAP / `pip-audit` / `npm audit` against the staging environment prior to launch.
