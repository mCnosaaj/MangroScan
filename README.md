# MANGROSCAN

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
- PlantNet classifier Edge Function so the API key is never shipped to the
  browser bundle

## Local Setup

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Fill `.env.local` with values from Supabase `Project Settings -> API`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
VITE_ENABLE_PUBLIC_SIGNUP=false
```

`VITE_ENABLE_PUBLIC_SIGNUP=false` is the recommended default. For production
or grading, also disable public signup in Supabase Authentication settings so
new users are created or invited by an administrator.

## Supabase Setup

Run these SQL files in order in the Supabase SQL editor:

```text
supabase/schema.sql
supabase/schema-v2.sql
supabase/drone-telemetry.sql
supabase/security-hardening.sql
supabase/ai-results-persistence.sql
supabase/migrations/20260706000100_capstone_hardening.sql
supabase/migrations/20260707000100_annotation_workflow.sql
supabase/seed.sql
supabase/seed-v2.sql
```

If your first admin account already existed before the trigger was installed,
edit `supabase/bootstrap-admin.sql`, replace `admin@example.com`, and run it
once.

After applying SQL, test with at least two accounts:

- `System Administrator`: can manage roles and audit logs.
- `Viewer / Guest`: can sign in and read data, but cannot create, update, or
  delete operational records.

## Edge Functions

### PlantNet Classification

Create a Supabase Edge Function secret named `PLANTNET_API_KEY`, then deploy:

```sh
supabase functions deploy plantnet-classify
```

Do not create `VITE_PLANTNET_API_KEY`. Vite variables are public in the browser
bundle.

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

`npm run test` is a Playwright smoke test for the current auth-gated app. It
checks protected-route redirect, the admin-managed signup flow, mobile auth
layout overflow, browser console errors, and capstone hardening markers.

## Notes For Reviewers

Dashboard numbers are derived from Supabase records. Demo tree observations and
AI jobs come from `supabase/seed-v2.sql`, so a fresh project has visible data
without hardcoded dashboard fiction. The Data Annotation workspace adds
human-editable labels, review decisions, field ground-truth records, and
training exports for the active annotation project.

For defense walkthroughs, see `docs/capstone/defense-evidence.md`.
