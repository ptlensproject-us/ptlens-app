"""Test Django settings for PTLens (uses SQLite in-memory fallback only if requested)."""
import os
from .base import *  # noqa: F401, F403

DEBUG = False
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
AUTH_COOKIE_SECURE = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "ptlens-test-cache",
    }
}

CELERY_TASK_ALWAYS_EAGER = True

if os.getenv("USE_SQLITE_FOR_TESTS", "false").lower() == "true":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": ":memory:",
        }
    }

REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_THROTTLE_RATES": {
        "anon": "1000/minute",
        "user": "1000/minute",
        "auth_login": "1000/minute",
        "auth_register": "1000/minute",
        "auth_password": "1000/minute",
        "auth_verify": "1000/minute",
    },
}
