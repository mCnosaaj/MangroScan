# MANGROSCAN

The enforced mission-to-validation workflow is documented in [docs/OPERATIONAL_LIFECYCLE.md](docs/OPERATIONAL_LIFECYCLE.md).

MangroScan is a React, TypeScript, Vite, and Supabase capstone app for mangrove
survey planning, drone flight records, captured data management, AI-assisted
species classification, field validation, reports, role-based access control,
and audit logging.

## Current Scope

- Authenticated operations dashboard backed by Supabase tables
- Role-gated mission, site, flight, upload, AI, validation, report, hardware,
  user, and reference-data workflows
- Supabase RLS policies that keep Viewer / Guest accounts read-only
- Database-owned audit logging through triggers
- Persisted AI processing jobs and tree observations
- Training-grade annotation projects, object labels, reviews, ground truth, and
  COCO / YOLO / GeoJSON / CSV exports
- Active species training classes: Avicennia marina, Bruguiera gymnorhiza,
  Rhizophora apiculata, and Sonneratia alba
- Private captured-assets bucket metadata
- Drone telemetry Edge Function with a device secret
- Registered MangroScan FastAPI inference services with encrypted server-side
  credentials, synchronized model metadata, and persisted processing results

## Local Setup

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Fill `.env.local` with values from Supabase `Project Settings -> API`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-browser-safe-publishable-key
VITE_ENABLE_PUBLIC_SIGNUP=false
```

`VITE_ENABLE_PUBLIC_SIGNUP=false` is the recommended default. For production
or grading, also disable public signup in Supabase Authentication settings so
new users are created or invited by an administrator.

## Supabase Setup

Use the checked-in Supabase migration history. A local reset applies
`supabase/migrations` and then `supabase/seeds` in lexical order:

```sh
npx supabase start
npx supabase db reset
```

The SQL files directly under `supabase/` and `supabase/legacy-migrations/` are
historical references and are not the active deployment path.

If your first admin account already existed before the trigger was installed,
edit `supabase/bootstrap-admin.sql`, replace `admin@example.com`, and run it
once.

After applying SQL, test with at least two accounts:

- `System Administrator`: can manage roles and audit logs.
- `Viewer / Guest`: can sign in and read data, but cannot create, update, or
  delete operational records.

## FastAPI AI Integration

Run the existing backend from the sibling `MangroScan AI Module` directory:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
# Replace API_KEYS in .env.
uvicorn main:app --host 0.0.0.0 --port 8000
```

The browser calls the authenticated `mangroscan-ai` Supabase Edge Function. The
Edge Function validates MangroScan permissions, decrypts the selected service
credential, reads mobile-synchronized media from private Supabase Storage,
forwards it to the versioned FastAPI endpoint, and persists the job, model runs,
domain results, request ID, annotated output, and audit events.

Configure and deploy the trusted layer:

```sh
supabase secrets set MANGROSCAN_AI_CREDENTIAL_ENCRYPTION_KEY=<at-least-32-random-characters>
supabase functions deploy mangroscan-ai
```

For a FastAPI service on a private development network only:

```sh
supabase secrets set MANGROSCAN_AI_ALLOW_PRIVATE_NETWORKS=true
```

The hosted Edge Function requires a network-reachable FastAPI origin; use HTTPS
for staging and production. Localhost is suitable only when the Edge Function
is also served locally.

Sign in as a System Administrator, open **AI Management → AI Services & Models**,
and register the service origin and `X-API-Key`. Registration calls
`/api/v1/health` and `/api/v1/models`; the key is encrypted by the Edge Function
and is never returned to the browser. Use **Synchronize** after deploying new
model versions.

Researchers run detection, isolated-tree classification, or combined analysis
from **Analysis â†’ Captured Assets**. Each source asset must belong to an
approved flight. The request ID is stored in `processing_jobs` and sent to
FastAPI as `X-Request-ID`. Annotated media is copied into the private
`ai-results` Supabase bucket and viewed through short-lived signed URLs.
Environmental Specialists retain read access to source evidence and validation
results but do not receive the media-processing permission.

See `docs/RESEARCHER_MEDIA_PROCESSING.md` for the canonical data flow, access
rules, failure and retry behavior, deployment steps, and verification checklist.

Roboflow and PlantNet are no longer active inference providers. Their browser
clients, Edge Functions, environment variables, and deployment steps were
removed.

### Drone Telemetry

Create a long random secret named `DRONE_TELEMETRY_KEY`, then deploy:

```sh
supabase functions deploy drone-telemetry --no-verify-jwt
```

See `docs/device-telemetry.md` for the device request format.

## Scripts

```bash
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
```

`npm run test` builds the app, runs the Playwright smoke test, checks capstone
hardening, and verifies the FastAPI integration contract and legacy-provider
removal.

## Notes For Reviewers

Dashboard numbers are derived from Supabase records. Optional demo tree
observations and AI records come from `supabase/seeds`, so a fresh project has visible data
without hardcoded dashboard fiction. The Data Annotation workspace adds
human-editable labels, review decisions, field ground-truth records, and
training exports for the active annotation project.

For defense walkthroughs, see `docs/capstone/defense-evidence.md`.
