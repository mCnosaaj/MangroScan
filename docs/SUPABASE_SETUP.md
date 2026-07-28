# Supabase setup for a developer-owned project

MangroScan's checked-in migration history is a clean rebuild. It does not connect to, pull from, or copy the previously configured project.

## 1. Create the project

In the Supabase Dashboard, select an organization you own, create a project in an appropriate region, and save the generated database password in a password manager. Record the project reference, project URL, and browser-safe publishable key. Obtain a server secret only for trusted scripts and Edge Functions. Configure the Auth site URL and the `/set-password` redirect URL for each deployed application origin.

## 2. Install and initialize tooling

Use Node.js 20 or later and Docker Desktop:

```bash
npm install
npm install --save-dev supabase
npx supabase --version
npx supabase start
npx supabase db reset
```

`supabase/config.toml` is already initialized. A successful reset applies every file in `supabase/migrations` and then `supabase/seeds` in lexical order. Do not use the SQL files directly under `supabase/`; those are retained legacy references.

## 3. Link only the new project

```bash
npx supabase login
npx supabase projects list
npx supabase link --project-ref NEW_PROJECT_REF
npx supabase migration list
npx supabase db push --dry-run
```

Verify that `NEW_PROJECT_REF` belongs to you and review the dry run. Then deploy:

```bash
npx supabase db push
```

For a disposable development or staging database only:

```bash
npx supabase db push --include-seed
```

Never run `db reset --linked` against a non-disposable remote database.

## 4. Generate types and configure the application

```bash
npx supabase gen types typescript --linked > src/types/database.types.ts
```

Copy `.env.example` to `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, and restart Vite. Never prefix a secret key with `VITE_`.

| Variable | Scope | Environment | Purpose | Dashboard source |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | Browser | all | Project API URL | Project Settings → API |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser | all | RLS-constrained client key | Project Settings → API |
| `SUPABASE_URL` | Server | bootstrap | Auth Admin target | Project Settings → API |
| `SUPABASE_SECRET_KEY` | Server only | bootstrap/functions | Trusted administrative calls | Project Settings → API |
| `PLANTNET_API_KEY` | Server only | Edge Function | Plant classification | Provider account |
| `ROBOFLOW_API_KEY` | Server only | Edge Function | Object detection | Provider account |
| `DRONE_TELEMETRY_KEY` | Server only | Edge Function | Device authentication | Locally generated secret |

## 5. Bootstrap optional development accounts

Set temporary shell environment variables without writing them to a file:

```text
DEV_ADMIN_PASSWORD
DEV_RESEARCHER_PASSWORD
DEV_SPECIALIST_PASSWORD
SUPABASE_URL
SUPABASE_SECRET_KEY
SUPABASE_BOOTSTRAP_APPROVED_PROJECT_REF
```

The approval reference must exactly match a remote target. Then run:

```bash
npm run supabase:bootstrap-users
```

The idempotent script creates or locates `admin@example.test`, `researcher@example.test`, and `specialist@example.test`, assigns the three canonical roles, and never logs passwords.

## 6. Deploy functions

Review function secrets and then deploy only to the verified new reference:

```bash
npx supabase functions deploy invite-user
npx supabase functions deploy plantnet-classify
npx supabase functions deploy roboflow-detect
npx supabase functions deploy drone-telemetry --no-verify-jwt
```

Storage buckets are private and are created by the security migration. Database migration does not copy old Storage objects.

## Migration manifest

| Migration | Purpose | Dependencies | Safe for empty project | Existing project |
|---|---|---|---|---|
| `20260727000100_enterprise_baseline.sql` | PostGIS, RBAC, GIS and workflow tables | Supabase Auth/Storage schemas | Yes | Review required |
| `20260727000200_security_functions_indexes.sql` | Auth helpers, audit, RPCs, indexes, buckets | baseline | Yes | Review required |
| `20260727000300_seed_roles_permissions.sql` | Three roles and permission matrix | security helpers | Yes | Idempotent |
| `20260727000400_rls_and_public_share.sql` | Permission RLS, Storage policies, share resolver | preceding migrations | Yes | Review policy conflicts |
| `20260727000500_admin_ai_readiness.sql` | Training datasets, model metrics, audit hooks, admin dashboard RPC | preceding migrations | Yes | Review policy conflicts |

Legacy migrations were moved to `supabase/legacy-migrations` and are not part of reset or deployment.

Optional fictional development data is applied from `supabase/seeds` in lexical order. The
`55_demo_ai_datasets.sql` seed supplies deterministic dashboard/readiness records only; it
does not create Auth users. Bootstrap the first development accounts with
`npm run supabase:bootstrap-users` after configuring the server-only secret key.

## Storage model

| Bucket | Access | Limit | Content |
|---|---|---:|---|
| `media-assets` | Private | 50 MB | JPEG, PNG, TIFF |
| `validation-photos` | Private, validation permissions | 25 MB | JPEG, PNG |
| `report-exports` | Private, export permissions | 100 MB | PDF, CSV, GeoJSON, KML, XLSX |
| `ai-model-artifacts` | Private, AI-version permissions | 1 GB | binary and ZIP artifacts |

Use organization and mission identifiers as folder prefixes. Generate signed download URLs in trusted code; never make these buckets public.
