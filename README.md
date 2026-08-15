# MangroScan Web

MangroScan Web is a React, TypeScript, and Vite client for the versioned
MangroScan Laravel API. It supports role-gated survey planning, mission and
flight operations, captured-media workflows, AI processing, canonical results,
reports, notifications, and administration.

The frontend API contract is [docs/FRONTEND_API_MANUAL.md](docs/FRONTEND_API_MANUAL.md).
The delivery audit is
[docs/FRONTEND_API_INTEGRATION_STATUS.md](docs/FRONTEND_API_INTEGRATION_STATUS.md),
and the mission lifecycle is documented in
[docs/OPERATIONAL_LIFECYCLE.md](docs/OPERATIONAL_LIFECYCLE.md).

## Runtime architecture

- The browser communicates only with `VITE_API_BASE_URL`.
- Laravel bearer authentication and effective permissions are authoritative.
- Browser code contains no Supabase client, credentials, or direct database
  access.
- PostGIS geometry remains GeoJSON in SRID 4326 with longitude-first
  coordinates.
- AI results retain mission, flight, source-media, model-run, and prediction
  provenance.
- Backend endpoints marked blocked or under construction render explicit
  unavailable states and do not use mock or legacy fallbacks.

The checked-in `supabase/` tree and Supabase-oriented historical scripts are
legacy implementation references. They are not imported by, bundled into, or
used by the React runtime.

## Local setup

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Configure the versioned Laravel base URL in `.env.local`:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
VITE_ENABLE_PUBLIC_SIGNUP=false
```

Do not place database credentials, Laravel application secrets, AI-service
keys, or storage secrets in `VITE_` variables. Values exposed through Vite are
public to the browser.

## Verification

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

`npm test` builds and lints the application, then runs focused contract checks
for the shared client, authentication, platform readiness, administration,
survey planning, hardware, operations, media, AI, results, reports,
notifications, and audit logging.

## Available and unavailable workflows

The API manual is the source of truth. Available endpoint families are wired
through adapters in `src/api`. Unavailable endpoint families are tracked in the
integration-status document and deliberately make no undocumented requests.
This includes validation and confidence review, aggregate dashboards, saved
views, managed references, training datasets and annotations, and report/export
mutations until their Laravel endpoints are implemented.
