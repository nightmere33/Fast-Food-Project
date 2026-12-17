# Origin Forge • Restaurant foundation

Milestones 0–1 plus the [ordering and operations backend](docs/backend.md). The UI remains a fictional menu browser and authenticated staff summary. See docs/backend.md for API testing and remaining gates. Read [architecture and ERD](docs/architecture.md), [design research](docs/design-research.md), [API](docs/api.md) and [verification](docs/testing.md).

## Run with Docker Compose v2

From the repository root with port 3000 free, create a local .env once. PowerShell example for a new checkout:

```powershell
if (!(Test-Path .env)) { "POSTGRES_PASSWORD=$([guid]::NewGuid().ToString('N'))" | Set-Content -Encoding ascii .env }
docker compose up --build
```

Open [French](http://localhost:3000/fr), [Arabic](http://localhost:3000/ar) or [staff](http://localhost:3000/admin). The API migrates and seeds an empty demo database on startup. Create a staff user from another terminal with `docker compose exec api python manage.py demo_staff operator` and enter a unique password of at least 12 characters. No default login.

Set RESTAURANT=second-demo in .env and run `docker compose up -d web` to switch to Jardin Club. Both presets use the same demonstration catalog. Use separate projects and credentials for independent instances. Restart with `docker compose down` then `docker compose up`. Only to erase this disposable demo including staff, verify project forge-demo and run `docker compose down -v` before rebuilding. Never use this reset with client data.

## Native development

Provide Node 24, Python 3.14 and a dedicated PostgreSQL 17 database. Provision a local role with database ownership and permission to create a disposable pytest database. Export PGHOST, PGPORT, PGDATABASE, PGUSER and PGPASSWORD for that database. Defaults are 127.0.0.1, 5432, forge and forge. Native processes read the environment directly.

```powershell
Set-Location apps/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.lock
$env:DEMO='1'
python manage.py migrate
python manage.py seed_demo
python manage.py demo_staff operator
python manage.py runserver 127.0.0.1:8000 --noreload
```

In a second terminal from the root:

```powershell
Set-Location apps/web
npm.cmd ci
npm.cmd run dev -- -H 127.0.0.1
```

Open http://127.0.0.1:3000/fr. Set $env:RESTAURANT='second-demo' before starting web for the alternative preset. Configure API_ORIGIN at build and runtime if changing the backend host. Demo-only server, localhost HTTP and synthetic data. No public exposure.

## Customize and test

Edit restaurants/*/brand.config.json within the v1 allowlist. Register further presets in apps/web/src/lib/brand.ts. Style tokens, layout variants and breakpoints live in src/app/store.css. Shared labels live in src/lib/messages.ts. The hero selects the first available featured product. The demo double burger has dedicated imagery. Update restaurants/demo/seed.json and rerun seed_demo to upsert by slug. It overwrites matching demo fields and preserves unrelated records. Never enable DEMO against client data.

From apps/backend run `python -m ruff check .`, `python manage.py check`, `python manage.py makemigrations --check` and `python -m pytest -q`. From apps/web run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm start`. Stop the dev server before building. Install Chromium with `npx playwright install chromium` and run `npm run e2e` against the seeded servers. For all four scenarios set E2E_PASSWORD to the same ephemeral random value in both test shells and run `python manage.py demo_staff smoke` on a fresh disposable database. Clear it after use. See .github/workflows/check.yml.
# Fast-Food-Project
# Fast-Food-Project
