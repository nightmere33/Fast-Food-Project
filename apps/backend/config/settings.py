import os
import secrets

DEMO = os.getenv("DEMO") == "1"
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY")
if not SECRET_KEY and DEMO:
    # Use a stable demo key across restarts for idempotent tracking links.
    from pathlib import Path

    key_file = Path(
        os.environ.get(
            "DEMO_KEY_FILE", Path(__file__).resolve().parent.parent / ".demo-key"
        )
    )
    if not key_file.exists():
        try:
            with key_file.open("x") as handle:
                handle.write(secrets.token_urlsafe(64))
        except FileExistsError:
            pass
    SECRET_KEY = key_file.read_text().strip()
if not SECRET_KEY:
    raise RuntimeError("Set DJANGO_SECRET_KEY")
DEBUG = False
ALLOWED_HOSTS = os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1,api").split(",")
CSRF_TRUSTED_ORIGINS = (
    ["http://localhost:3000", "http://127.0.0.1:3000", "http://127.0.0.1:3001"]
    if DEMO
    else []
)
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = not DEMO
SESSION_COOKIE_HTTPONLY = CSRF_COOKIE_HTTPONLY = True
SESSION_COOKIE_AGE = 28800
ROOT_URLCONF = "config.urls"
TIME_ZONE = "Africa/Algiers"
INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "django.contrib.sessions",
    "rest_framework",
    "catalog",
    "orders",
    "operations",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "HOST": os.getenv("PGHOST", "127.0.0.1"),
        "PORT": os.getenv("PGPORT", "5432"),
        "NAME": os.getenv("PGDATABASE", "forge"),
        "USER": os.getenv("PGUSER", "forge"),
        "PASSWORD": os.getenv("PGPASSWORD", ""),
    }
}
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication"
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAdminUser"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "EXCEPTION_HANDLER": "config.errors.handler",
    "NUM_PROXIES": 0,
    "DEFAULT_THROTTLE_RATES": {"login": "8/min"},
}
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 12},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
]

MAIL_ENABLED = os.getenv("MAIL_ENABLED") == "1" and not DEMO
MAILERS = {
    "default": {
        "BACKEND": "django.core.mail.backends.smtp.EmailBackend",
        "OPTIONS": {
            "host": os.getenv("EMAIL_HOST", "localhost"),
            "port": int(os.getenv("EMAIL_PORT", "587")),
            "use_tls": True,
            "timeout": 8,
            "username": os.getenv("EMAIL_HOST_USER", ""),
            "password": os.getenv("EMAIL_HOST_PASSWORD", ""),
        },
    }
    if MAIL_ENABLED
    else {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}
}
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL", "demo@example.invalid")
CUSTOMER_ACCOUNTS = os.getenv("CUSTOMER_ACCOUNTS", "1") == "1"
MEDIA_ROOT = os.path.join(os.path.dirname(os.path.dirname(__file__)), "media")
