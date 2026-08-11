# MangroScan operational lifecycle

MangroScan enforces one ordered, database-backed workflow across the web and mobile applications. UI controls explain the state, while Supabase RPCs, constraints, revision checks, RLS, storage checks, unique event keys, and audit rows remain authoritative.

```mermaid
flowchart TD
  A[Researcher creates draft mission, flights, and objectives] --> B[Submit mission]
  B --> C{Specialist mission decision}
  C -->|Changes or reject| A
  C -->|Approve revision| D[Researcher submits each flight]
  D --> E{Specialist flight decision}
  E -->|Changes or reject| D
  E -->|Approve revision| F[Assigned operator notified]
  F --> G[Approved package downloaded and recorded]
  G --> H[Required preflight items pass]
  H --> I[Atomic automatic flight start]
  I --> J[Authorized operator completes active flight]
  J --> K[Mobile uploads object and registers media]
  K --> L{Lifecycle and storage readiness}
  L -->|Blocked| M[Specific blocking code and message]
  L -->|Ready| N[Researcher notified and starts AI]
  N --> O[Canonical results and insights persisted]
  O --> P[Researcher notified and validation task created]
  P --> Q[Environmental Specialists notified]
  Q --> R[Ground truth, related corrections, accuracy]
  R --> S[Validation completed and Researcher notified]
  S --> T[Validated analytics and reports]
```

## State domains

Mission status is `draft → pending_approval → approved → in_progress → completed`, with `rejected`, `changes_requested`, and `cancelled` branches. A material edit increments `revision`, clears `approved_revision`, and returns approved planning work to approval.

Flight approval is held separately in `review_status`: `draft → pending_approval → approved`, with `rejected` and `changes_requested`. Execution status is `draft → available_for_download → downloaded → in_progress → completed`, with `rejected`, `cancelled`, and `failed` branches.

Checklist records retain `passed`, `conditional`, or `failed`. A preflight completes only when every server-template item marked `required` has a `pass` response.

Media upload and AI processing remain separate. Mobile uses `queued`, `uploading`, `uploaded`, and `upload_failed`; the server uses `not_ready`/`blocked`, `ready_for_processing`, `queued`, `processing`, `completed`, `failed`, `needs_review`, and `validated`.

Validation sessions retain `planned`, `in_progress`, `completed`, and `cancelled` and add `validation_state`: `not_requested`, `pending`, `in_progress`, `validated`, `correction_required`, or `rejected`.

## Approval and revision rules

Mission submission requires its site, scientific objective, schedule, Researcher and Drone Operator assignments, at least one flight, and an objective for every flight. Flight submission additionally requires an approved parent mission, schedule, pilot, drone, altitude, route, mission sensor, and mission battery.

Only an Environmental Specialist with the matching permission can decide a pending item. Creators/pilots cannot approve their own work. Rejections and change requests require notes. Every submission and decision writes `workflow_approval_history` with states, actors, timestamps, revision, notes, and an idempotent event key.

Critical mission, team, resource, coverage, or flight-plan changes increment revisions. An approved mission becomes pending again. An approved flight loses its prior approval/download eligibility. The invalidation is recorded as a new approval-history submission and audit event; reviewers and affected mobile users receive one durable reapproval/fresh-download notification.

## Mobile authorization and offline behavior

`get_mobile_assigned_mission_packages` returns a package only when mission and flight revisions are approved, the caller is the assigned pilot, and the flight is downloadable/downloaded/active/completed. Matching RLS helpers protect direct reads. Operators have no direct flight-update or checklist-write policy.

`record_mobile_mission_download` persists who downloaded each flight, when, and both revisions. Local SQLite refresh preserves unsynchronized rows. The web-compatible path uses normal asynchronous transactions because exclusive Expo SQLite transactions are unsupported on web.

Offline preflight save queues the checklist first and derived start mutation second. The server revalidates both. A passed required preflight atomically and conditionally changes `downloaded → in_progress`, preserves the first `started_at`, and creates one start audit. Lost responses and duplicate sync are idempotent.

Completion enters `transition_mobile_flight`. It requires the assigned user, approved current revisions, a passed preflight, and current `in_progress`. It records `ended_at`, `completed_by`, duration, notes, and audit evidence. When the final non-cancelled field flight completes, an idempotent trigger closes the parent mission and records its actual end.

## Media readiness

`get_media_processing_readiness` verifies:

1. The media row exists and belongs to accessible work.
2. The mission revision is approved and operational.
3. The flight revision is approved.
4. Required preflight passed.
5. Flight completion includes end/completer metadata.
6. Upload status is `uploaded`.
7. Required media metadata is present.
8. The private storage object exists.

Failure stores `processing_status=blocked`, a stable `readiness_block_code`, and message. Success stores `ready_for_processing` and creates one durable Researcher notification per event. The Edge Function runs the same readiness RPC before creating a job.

## Notifications

`notifications` is recipient-scoped by RLS and Realtime-enabled. `(recipient_user_id,event_key)` prevents retry duplicates. Events cover mission/flight submission and decisions, downloadable work, genuine media readiness, processing completion/failure, validation availability, and validation completion/corrections. Routes open the related mission, media, or validation task. Email/push is not added because no provider is configured.

## Processing, insights, and validation

Combined analysis remains a pipeline over exactly two model families: tree detection and species classification. Successful inference persists canonical processing jobs, model runs, observations, classifications, confidence, summaries, timing, and annotated output.

`finalize_processing_lifecycle` is service-role-only. It creates one validation session per processing job and notifies both roles. Researcher and specialist views read the same canonical result tables.

Validation decisions remain related rows in `validation_matches`; `original_prediction` preserves detector/classifier evidence. Corrections, false positives/negatives, accepted values, validator, timestamps, evidence, and notes never destructively overwrite the original result. Completion updates derived validation state, observation/media state, audit rows, and Researcher notifications.

Video frame totals are detections across processed frames, not guaranteed unique physical-tree counts.

## Errors, migrations, and verification

Stable error prefixes include `mission_not_approved`, `flight_not_approved`, `flight_objectives_missing`, `preflight_incomplete`, `flight_not_in_progress`, `flight_not_completed`, `media_upload_incomplete`, `media_not_ready`, `validation_not_available`, `unauthorized_transition`, and `revision_conflict`.

Required migrations:

- `20260729000300_operational_lifecycle_core.sql`
- `20260729000400_mobile_execution_and_media_readiness.sql`
- `20260729000500_validation_notifications_dashboard.sql`
- `20260729000600_tree_processing_provenance.sql`
- `20260729000700_repair_processing_provenance_joins.sql`
- `20260729000800_refresh_legacy_lifecycle_read_models.sql`
- `20260729000900_material_revision_notifications.sql`
- `20260729001000_complete_field_mission.sql`

Web verification:

```bash
npm run test:lifecycle
npm run typecheck
npm run lint
npm test
```

Mobile verification:

```bash
npm run typecheck
npm run lint
npm test
```

No new environment variables are required. Supabase service-role credentials and FastAPI keys remain server-side.
