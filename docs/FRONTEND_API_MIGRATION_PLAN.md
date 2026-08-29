# Frontend Laravel API migration plan

## Scope and authority

This plan covers the React web frontend only. The target application boundary is:

```text
React web frontend -> MangroScan Laravel API -> PostgreSQL/PostGIS and backend services
```

`docs/FRONTEND_API_MANUAL.md` is the API contract. The endpoint tracker is the
delivery inventory. Existing UX, workflow, GIS, provenance, and evidence-preservation
requirements remain applicable, but older instructions to call Supabase directly are
superseded for the web frontend.

The AGENTS-listed `docs/MangroScan Modules.md`, `docs/ROLE_PERMISSION_MATRIX.md`, and
`docs/DATABASE_WORKFLOW.md` are not present in this checkout. `Capstone Code-Blooded.md`
exists at the repository root rather than under `docs/`. No remote Supabase project or
live data is part of this migration.

## Repository and Git state at audit

- Branch: `integration/laravel-api`.
- Existing staged work is being preserved: additions of the API manual and endpoint
  tracker, and deletions of two Supabase setup/cutover documents.
- Those staged changes predate this migration task and must not be included in focused
  implementation commits.
- Package manager: npm (`package-lock.json`).
- Validation scripts: `typecheck`, `lint`, `build`, `test`, and focused verification
  scripts under `scripts/`.

## Current Supabase architecture

The browser currently uses one shared `src/services/supabaseClient.ts` for:

- Supabase Auth session creation, restoration, refresh events, password updates, and
  logout;
- direct PostgREST table reads and mutations;
- PostgreSQL RPC calls that assemble dashboards, maps, mission workspaces, validation
  workspaces, and analysis payloads;
- private Storage uploads, signed URLs, and report/dataset downloads;
- Realtime notifications and drone telemetry;
- Supabase Edge Functions for user invitation and AI orchestration.

`AppContext` eagerly loads most application domains in parallel after authentication.
Failures are often converted to empty arrays, so several pages can look empty instead
of showing a contract-aware API error. Some report/export and dataset paths also return
local or demo records when Supabase is unavailable; those are not valid production
fallbacks.

Audit counts at the start of migration:

- 49 `src/` files contain Supabase/config references.
- 37 `src/` files directly import the Supabase client or Supabase SDK types.
- 35 source files perform or wrap direct database/RPC operations.
- 5 source files use Supabase Storage.
- 3 source files use Supabase Realtime or auth event subscriptions.
- 44 current Supabase migrations and 6 legacy migrations are checked in.
- 5 Supabase Function source files and 20 ordered seed files are checked in.

## Current authentication flow

1. `AuthProvider` calls `supabase.auth.getSession()`.
2. `onAuthStateChange` keeps the browser session synchronized.
3. `profilesService.getById()` calls `get_current_authorization`, with a direct
   `profiles` table fallback.
4. Protected routes use the resulting profile and the legacy frontend permission
   catalog.
5. Login uses `signInWithPassword`; password setup uses `updateUser`; logout uses
   `signOut`.

Target flow:

1. `AUTH-01` returns the Laravel Sanctum token, expiry, user, roles, and permissions.
2. A centralized token store supplies the bearer token to the API client.
3. `AUTH-02` restores and validates the current identity.
4. `AUTH-08` may refresh effective permissions without refreshing the token.
5. `AUTH-03` revokes the current token. Token refresh remains unavailable, so expiry
   returns the user to login without a refresh loop.

## Current data-access and storage inventory

| Concern | Current files | Current mechanism | Migration disposition |
| --- | --- | --- | --- |
| Auth/profile | `AuthContext`, `profilesService`, login/password pages | Supabase Auth, RPC, direct table fallback | Replace with `AUTH-*` adapters and Laravel identity types. |
| Shared CRUD | `crudService`, `AppContext`, `workspaceData` | Generic direct table access and eager global loading | Retire generic database CRUD; use domain API adapters and explicit view states. |
| Admin/RBAC | `AdminRegistry`, `adminManagementService`, `profilesService` | Generic tables and admin RPC | Replace with `ORG-*`, `USR-*`, and `RBAC-*`. |
| Sites/GIS | `surveySitesService`, `researcherWorkflowService`, map RPC services | Tables and GIS RPCs | Replace with `SITE-*`, `BOUND-*`, and `PLOT-*`; preserve GeoJSON lon/lat order. |
| Missions/flights | `missionsService`, `flightSessionsService`, `workflowService`, `operationalLifecycleService` | Tables plus workflow RPCs | Replace with explicit `MSN-*`, `TEAM-01`, `FLT-*`, `CHK-01`, and `WPT-01` lifecycle calls. |
| Media | `capturedAssetsService`, `researcherMediaService`, `aiSourceMediaRepository` | Storage upload/signed URL plus tables | Replace with `MEDIA-*`/`SDS-*` upload sessions. No download fallback while `MEDIA-05` is blocked. |
| AI administration | `fastApiClient`, `aiServiceRepository`, AI management page | Supabase Edge Function | Replace with Laravel `AISVC-*`/`MODEL-*`; never call FastAPI or expose its key outside the authorized registration request. |
| Processing/results | processing, analytics, map, and workflow services | Edge Function, tables, aggregate RPCs | Replace with `JOB-*`, `TREE-*`, `COUNT-01`, `RESULT-*`, and `LAYER-01`; compose frontend views from verified responses. |
| Validation | `validationWorkflowService`, validation/confidence pages | Supabase RPCs and tables | Remove calls and render professional Under construction states because all corresponding APIs are blocked. |
| Reports/exports | report services, exporters, export registry | Direct tables, Storage, browser-generated files | Integrate read-only `RPT-01`; disable draft/generate/approve/export/download actions pending `RPT-02..06` and `EXP-*`. |
| Dashboard | dashboard RPC services and `AppContext` data | Aggregate RPCs/local aggregation | Show Under construction for backend KPI sections because `DASH-*` is blocked; do not synthesize production metrics. |
| Notifications | `notificationService` | Direct table, RPC, Realtime | Replace list/count/mark-one with `NOTIF-01..03`; no read-all call or invented realtime. |
| Audit/settings | audit and settings services | Direct tables | Use `AUD-01..02` for immutable list/detail inspection. Keep personal visual preferences locally, while backend-managed `SET-*` remains unavailable. |
| Dataset/annotation | annotation and mangrove dataset services/pages | Direct tables, Storage, mock fallback | Under construction; all `DATASET-*` and `ANN-*` endpoints are unavailable. |
| Share links | share pages and public resolver | Direct tables/RPC | Under construction because the Laravel manual defines no share-link API. |
| Telemetry | `droneTelemetryService`, header | Direct table and Realtime | Remove browser Supabase access; no web telemetry API is documented. |

Storage is currently used for captured assets, researcher media previews, report/export
artifacts, and mangrove training datasets. Laravel upload sessions replace only the
available media and sensor-dataset flows. Private media download, exports, and training
dataset storage must not retain signed-URL fallbacks when their APIs are unavailable.

## Page-to-endpoint migration map

| Frontend feature/routes | Current dependency | Laravel endpoint IDs | Availability | Action |
| --- | --- | --- | --- | --- |
| Login, session, password | Supabase Auth/profile RPC | `AUTH-01..03`, `AUTH-05..08`; `AUTH-04` | Available except refresh | **MIGRATE** available flows; re-login on expiry; no refresh call. |
| Admin users, organizations, access control | Admin RPC/generic tables | `ORG-01..04`, `USR-01..05`, `RBAC-01..04` | Available | **MIGRATE** and use effective API permissions. |
| Admin dashboard | `get_admin_dashboard_snapshot` | `AISVC-01`, `MODEL-01`, `AUD-01` (composable); `DASH-*` | Mixed; dashboard endpoints blocked | **PARTIAL** API-backed admin inventories; do not fabricate KPI aggregates. |
| Survey sites and site workspace | Site tables/GIS RPCs | `SITE-01..04`, `BOUND-01..03`, `PLOT-01..02`; `SITE-05`, `PLOT-03`, `PERMIT-*` | Mixed | **MIGRATE** available sections; unavailable archive/plot-update/permit actions become restrained placeholders. |
| Hardware registry | Generic CRUD/admin RPC | `DRONE-01..03`, `SENSOR-01`; remaining hardware endpoints | Mixed | **MIGRATE** list/register/detail/attach; unsupported edits, calibration, and batteries are **PLACEHOLDER**. |
| Mission index/workspace/journey | Mission tables and workflow RPCs | `MSN-01..04`, `TEAM-01`, `MSN-06..08`; `MSN-05` | Available except archive | **MIGRATE** explicit lifecycle. Coverage/resource steps without a verified endpoint are partial/Under construction, not Supabase fallbacks. |
| Flight workspaces | Flight/checklist tables and RPCs | `FLT-01..07`, `CHK-01`, `WPT-01`; `ENV-01`, `BAT-03` | Mixed | **MIGRATE** core flight lifecycle; environment/battery logging is **PLACEHOLDER**. |
| Mobile sync | No dedicated web consumer | `SYNC-01..05` | Mixed | **NOT APPLICABLE TO WEB**; do not integrate mobile bootstrap/sync into React web. |
| Captured assets/media QC | Direct tables/Storage/Edge Function | `MEDIA-01..04`, `MEDIA-06`, `SDS-01..02`; `MEDIA-05`, `MEDIA-07` | Mixed | **MIGRATE** metadata/upload/QC; private preview/download and deletion are **PLACEHOLDER**. |
| AI services/models | Supabase Edge Function and direct media query | `AISVC-01..05`, `MODEL-01..03` | Available | **MIGRATE** all registry, credential-rotation, and deployment calls through Laravel. |
| Processing jobs | Edge Function/direct tables | `JOB-01..05` | Available | **MIGRATE** queue/poll/retry/cancel through Laravel. |
| Result analysis/maps/detail | Aggregate RPCs and direct tables | `TREE-01..03`, `COUNT-01`, `RESULT-01..03`, `LAYER-01..02` | Available | **MIGRATE** reads and layer-build actions; compose mission-aware maps/charts. |
| Confidence review | Supabase RPC/table | `CONF-01..02` | Available | **MIGRATE** mission-scoped queue and review mutations through Laravel. |
| Validation/accuracy | Supabase RPC/tables | `VAL-01..05`, `GT-01`, `MATCH-01`, `ACC-01` | Blocked | **PLACEHOLDER** entire workflow; preserve route structure and original-result messaging. |
| Reports and exports | Direct tables/Storage/browser exporters | `RPT-01`; `RPT-02..06`, `EXP-01..03` | List only available | **PARTIAL** report registry; all create/generate/approve/export/download actions are **PLACEHOLDER**. |
| Research/environment dashboards | Aggregate RPCs/local data | `DASH-01..02` | Blocked | **PLACEHOLDER** backend KPI sections; no live-looking Supabase or mock metrics. |
| Saved views | Direct/local behavior | `VIEW-01..04` | Under construction | **PLACEHOLDER** if exposed. |
| Notifications | Table/RPC/Realtime | `NOTIF-01..03`; `NOTIF-04` | Mixed | **MIGRATE** list/count/mark-one; disable mark-all; no invented realtime. |
| Settings/species references | Direct tables | `SET-01..02` (no species endpoint) | Under construction | **KEEP** only browser-local visual preferences; managed settings/species administration is **PLACEHOLDER**. |
| Audit logs | Direct table | `AUD-01..02` | Available | **MIGRATE** read-only list/search/detail through Laravel. |
| Training datasets/annotation | Direct tables/Storage/mock fallback | `DATASET-01..03`, `ANN-01..04` | Available | **MIGRATE** the bounded dataset and annotation lifecycle through Laravel; never expose private storage keys. |
| Share links/public share | Direct table/RPC | No endpoint family in manual | Unavailable | **PLACEHOLDER**; no Supabase public resolver. |
| Drone telemetry | Supabase Realtime | No web endpoint in manual | Unavailable | **REMOVE** direct subscription and show neutral unavailable/offline state where needed. |

## Endpoint inventory and web applicability

The manual contains 141 endpoints: 85 available, 31 under construction, 25 blocked,
and none in testing. The three implemented `SYNC-*` endpoints are mobile-oriented and
are not web integration targets. Every other available endpoint must be evaluated in
its owning web feature; evaluation does not imply that a page needs every endpoint when
the feature is not exposed to the web roles.

## Supabase artifacts

The `supabase/` directory contains schema, migrations, functions, policies, patches,
and development seeds from the retired direct-backend architecture. None are safe to
delete during the audit. Removal requires proof that the Laravel backend owns the
equivalent schema and that no remaining repository tooling consumes the artifacts.
No remote migration, table drop, bucket deletion, or project decommissioning is
authorized.

Files expected to become removable after all dependent modules migrate include:

- `src/services/supabaseClient.ts`;
- `src/types/database.types.ts`;
- retired table/RPC/Storage service implementations;
- Supabase-specific verification/bootstrap scripts;
- the Supabase SDK and CLI dependencies;
- obsolete `VITE_SUPABASE_*` declarations and example configuration;
- safely retired `supabase/` repository artifacts after backend ownership is verified.

Until each owning feature is migrated or replaced with an unavailable state, these
files must temporarily remain to avoid breaking unrelated routes.

## Proposed migration order and focused commits

1. Central API client, token store, normalized errors, request IDs, idempotency, and
   safe environment configuration.
2. Laravel authentication and session restoration (`AUTH-01..03`, `AUTH-08`), followed
   by password flows (`AUTH-05..07`).
3. Permission catalog alignment and protected-route/navigation migration.
4. Organizations, users, and RBAC.
5. Sites, boundaries, and plots.
6. Drones and sensors, with unavailable hardware actions gated.
7. Missions, teams, flights, checklists, and waypoints.
8. Media/sensor upload sessions and quality review.
9. AI service/model administration and processing jobs.
10. Tree results, summaries, and GeoJSON layers.
11. Notifications, report listing, and audit listing.
12. Under construction conversions for validation, confidence, dashboard, exports,
    datasets/annotation, settings/species, shares, telemetry, and every unsupported
    sub-action on partially available pages.
13. Supabase runtime, dependency, environment, script, and proven artifact cleanup.
14. Route-by-route regression audit, documentation finalization, and full validation.

Each successfully completed task is tested, documented, diff-reviewed, and committed
before the next task. Existing staged groupmate files are excluded from these commits.

## Conflict risks

- **Permission namespace mismatch:** current routes use legacy codes such as
  `survey_sites.read`; Laravel returns codes such as `sites.read`. Auth and route guards
  must migrate together to avoid locking out valid users.
- **Data-shape mismatch:** current camel-case view models were built around legacy tables
  and aggregate RPCs. API resources use UUID-specific field names and `data/meta`
  envelopes. Mapping must be explicit and contract-tested.
- **Aggregate RPC loss:** dashboards, workspaces, and analysis pages currently receive
  large prejoined payloads. Available Laravel reads must be composed carefully; blocked
  aggregates must become unavailable states rather than client-side fake metrics.
- **Mission journey gaps:** available mission/team/flight/waypoint endpoints do not cover
  every legacy coverage, battery, sensor-assignment, priority, or note field. Unsupported
  steps must be clearly partial and must not send unknown fields.
- **Private media access:** metadata is available, but `MEDIA-05` is blocked. Existing
  signed previews must be removed until the backend issues authorized downloads.
- **Reports/validation/dashboard gaps:** much of the polished UI exists ahead of the API.
  It must remain navigable but non-submitting.
- **Legacy tests:** several verification scripts assert Supabase RPCs, migrations, Edge
  Functions, and strings. They must be retired or rewritten as the relevant module
  migrates; they are not evidence of Laravel integration.
- **Dirty index:** pre-existing staged documentation must remain untouched and excluded
  from focused task commits.

## Testing strategy

- Add contract-focused tests or static verifiers for the centralized client and each API
  adapter: method, path, headers, body/query mapping, success status, response envelope,
  204 handling, idempotency, and normalized error details.
- Mock `fetch`; ordinary frontend tests must not require a live Laravel or Supabase
  backend.
- Verify auth expiry, 401 clearing, 403 behavior, 409 conflicts, 422 field errors, 429,
  and 502/503 messages.
- Verify unavailable features render `Under construction` and make no API or Supabase
  request.
- Run targeted checks before each focused commit. Run `npm run lint`,
  `npm run typecheck`, `npm run test`, and `npm run build` before final completion.
- Re-run repository searches for Supabase, direct FastAPI/Edge calls, credentials,
  production mock fallbacks, and significant routes before declaring completion.
