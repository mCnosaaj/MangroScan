# MangroScan Capstone Defense Evidence

## Architecture Snapshot

- Frontend: React, TypeScript, Vite, React Router, Leaflet, client-side exports.
- Backend: Supabase Auth, Postgres, Row Level Security, Storage, Realtime, Edge Functions.
- Security boundary: the browser uses only the Supabase publishable key; FastAPI credentials are encrypted and used only by the trusted Edge Function, while device secrets remain server-side.
- Data ownership: `created_by`, profile labels, and audit rows are assigned by database triggers.

## Evidence To Demonstrate

1. Sign in as a System Administrator and create or invite a user.
2. Change a non-admin user's role and status from Users & Role-Based Access.
3. Sign in as a Viewer / Guest and verify write actions are hidden.
4. Attempt a write as Viewer / Guest and confirm Supabase RLS rejects it.
5. Upload a captured dataset with valid `latitude, longitude` metadata.
6. As a System Administrator, register the FastAPI origin and `X-API-Key`, then verify health and synchronized detector/classifier metadata.
7. As a Researcher or Environmental Specialist, select a mission and approved flight, run a detection/classification/combined image or video job, and review its request ID, results, and annotated output.
8. Open Data Annotation, create or select an annotation project, draw a box,
   approve/correct it for Avicennia marina, Bruguiera gymnorhiza, Rhizophora
   apiculata, or Sonneratia alba, and export COCO or YOLO labels.
9. Open Audit Logs and confirm database-triggered activity appears.
10. Export CSV, GeoJSON, KML, PDF, Excel, COCO, YOLO, and annotation CSV
    reports.

## Verification Commands

```bash
npm run lint
npm run build
npm run test
```

`npm run test` builds the app, runs the browser smoke test, and checks capstone hardening markers such as RLS SQL, Edge Function validation, lazy routes, migrations, and account lifecycle controls.

## Security Claims

- Public signup is disabled by default in `.env.example`.
- FastAPI API keys are never placed in `VITE_` variables, browser storage, or browser-readable database rows.
- Service registration, testing, synchronization, credential rotation, enable/disable actions, and inference runs require explicit permissions and produce audit records.
- Drone telemetry uses a device secret and validates telemetry ranges before database writes.
- Table writes are role-gated through Supabase RLS helper functions.
- Annotation projects, labels, reviews, field truth, and export records are
  role-gated and audited through Supabase triggers.
- Audit rows are written by database triggers instead of trusting client-supplied audit data.
- Suspended or disabled profiles are blocked from protected routes after profile load.

## AI Limitations

The deployed detector and species classifier are discovered from the registered MangroScan FastAPI service. Predictions remain AI-assisted evidence: field validation, confidence review, annotation review, and model-quality evaluation remain part of the research workflow.

## Known Improvement Backlog

- Add authenticated integration tests against a dedicated Supabase test project.
- Store flight paths as GeoJSON/PostGIS geometry instead of text fields.
- Replace in-browser file retry state with resumable upload sessions if large survey files become common.
- Add confusion matrix exports once a larger ground-truth validation dataset exists.
