# MangroScan Capstone Defense Evidence

## Architecture Snapshot

- Frontend: React, TypeScript, Vite, React Router, Leaflet, client-side exports.
- Backend: Supabase Auth, Postgres, Row Level Security, Storage, Realtime, Edge Functions.
- Security boundary: browser uses only the Supabase anon key; PlantNet and device secrets stay in Edge Functions.
- Data ownership: `created_by`, profile labels, and audit rows are assigned by database triggers.

## Evidence To Demonstrate

1. Sign in as a System Administrator and create or invite a user.
2. Change a non-admin user's role and status from Users & Role-Based Access.
3. Sign in as a Viewer / Guest and verify write actions are hidden.
4. Attempt a write as Viewer / Guest and confirm Supabase RLS rejects it.
5. Upload a captured dataset with valid `latitude, longitude` metadata.
6. Start an AI processing job with a plant image under 10 MB.
7. Review the persisted top candidate summary on the AI Processing page.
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
- PlantNet API keys are never placed in `VITE_` variables.
- Drone telemetry uses a device secret and validates telemetry ranges before database writes.
- Table writes are role-gated through Supabase RLS helper functions.
- Annotation projects, labels, reviews, field truth, and export records are
  role-gated and audited through Supabase triggers.
- Audit rows are written by database triggers instead of trusting client-supplied audit data.
- Suspended or disabled profiles are blocked from protected routes after profile load.

## AI Limitations

The current classifier is an interim integration with Pl@ntNet. It is useful for workflow validation and candidate suggestions, but it is not a mangrove-specific trained model. Field validation, confidence review, annotation review, and future model training remain part of the research scope.

## Known Improvement Backlog

- Add authenticated integration tests against a dedicated Supabase test project.
- Store flight paths as GeoJSON/PostGIS geometry instead of text fields.
- Replace in-browser file retry state with resumable upload sessions if large survey files become common.
- Add confusion matrix exports once a larger ground-truth validation dataset exists.
