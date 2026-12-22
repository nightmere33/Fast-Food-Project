# Verification log • 2026-12-17

M0 inspection and linked reference review completed first. No previous app or tests. Unavailable reference pages and device limitations are listed in design-research.md.

M1 local Windows run with Python 3.14.0, Django 6.1, DRF 3.18.0, psycopg 3.3.4, PostgreSQL 17.4 on isolated loopback port 55391, Node 24.16.0 and Chrome 159. Used installed third-party packages offline. No other project's application code or database was used. See README for repeatable commands.

| Check | Observed |
|---|---|
| manage.py migrate, check, makemigrations --check | Applied, clean, no drift |
| seed_demo twice, python -m pytest -q | 3 passed. Upsert, live decimal price, negative constraint, seed guard, CSRF, staff and logout |
| python -m ruff check . | Passed after import sorting |
| npm.cmd ci --dry-run --offline --no-audit | Dependency graph dry run only |
| npm.cmd run lint, npm.cmd run typecheck, npm.cmd run build | Passed |
| npm.cmd test | 2 passed. Schema defaults and rejection boundaries, media presence, price types |
| CHROME_CHANNEL=chrome npm.cmd run e2e with disposable staff | 4 passed per preset on ports 3000 and 3001. API, 20 products, filter, keyboard dialog, empty search, RTL at 320/390/768, reduced motion, guest denial and session lifecycle. Test user removed |

13 passing executions, 9 distinct tests. Desktop and mobile Chrome screenshots reviewed. Node's built-in runner covers schema logic and Playwright exercises rendered components in place of a separate Vitest/Testing Library installation during this offline milestone. No automated backend static typing yet.

Registry connections blocked. npm lock pruned from locally available registry metadata. Local Django 6.1 predates requirements.lock target 6.1.4. No claim about fresh installs or security patch verification. Docker unavailable. Compose and workflow YAML parsed locally, execution, dependency audit and Linux compatibility pending. Base images track maintained minor/major tags. Pin reviewed digests before release. Validate real devices, screen readers, throttled performance, proxy hardening, backups and physical printers in later gates. No production deployment.
Six additional live response validations passed against the OpenAPI schemas for catalog, health and session on both origins. Backend tests also passed from an isolated local virtual environment.

## Backend additions • 2026-12-22

Ran ruff check, ruff format --check, makemigrations --check and python -m pytest -q on Linux with Python 3.14.6 and PostgreSQL 16. 36 tests passed, 11 of them new. They cover staff orders and roles, customer cancellation, stock under two real concurrent checkouts, stock return, search, overview, error codes and photo-less products. The existing frontend was built against this API. Lint, typecheck, 2 unit tests and 9 Playwright tests passed on the demo preset. The second preset, SMTP and a physical printer were not tested.

## Ordering and operations API checkpoint

Ran python manage.py migrate, seed_demo, check, makemigrations --check, ruff check . and python -m pytest -q against PostgreSQL 17.4. 25 tests passed including the original foundation coverage. No schema drift. Parallel submissions and accepts use two real database connections. Further tests cover combinations, zone boundaries, closures, quote expiry, ownership, role separation, CSRF, failed print/retry, cash, downloadable receipts, upload decoding, mail retry and account recovery with an in-memory mailer. The running Next proxy returned a signed 850.00 DZD pickup quote, staff summary and branch report. No real order or external notification was needed. See [remaining gates](backend.md).
After the API changes, all eight existing Playwright executions passed across both presets. Temp smoke staff removed.
