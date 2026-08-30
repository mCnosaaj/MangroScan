# Frontend API integration status

API contract: `docs/FRONTEND_API_MANUAL.md`

This tracker records frontend delivery only. It does not change backend endpoint
status. `Pending` means the endpoint family has been evaluated but its owning frontend
task has not been completed. Endpoint-specific rows replace grouped rows as integration
work is committed.

| Endpoint ID | Backend Status | Frontend Status | View/Feature | Notes |
| --- | --- | --- | --- | --- |
| Shared API client | N/A | Integrated | All API-backed web features | Environment base URL, bearer injection, request IDs, idempotency, timeout, 204/JSON/GeoJSON parsing, Laravel error normalization, and expiring session-token storage. |
| Browser Supabase runtime | N/A | Removed | Frontend dependency and bundle | No client, environment variables, package dependency, direct database calls, realtime subscription, or production bundle chunk remains. Legacy repository references are not runtime code. |
| `SYS-01..02` | AVAILABLE | Integrated | API readiness and capabilities | Public startup check exposes degraded API state with retry; capabilities are retained in platform context. |
| `AUTH-01..03`, `AUTH-05..08` | AVAILABLE | Integrated | Login, session, logout, password, permissions | Laravel is authoritative for the bearer session and effective access. Login reuses the returned role/permission payload; AUTH-02 is coalesced and used only for token-backed session restoration. Default web-role routing is centralized. |
| `AUTH-04` | BLOCKED / UNDER CONSTRUCTION | Under Construction | Token refresh | No request is sent. Expired or rejected sessions are cleared and the user must sign in again. |
| `ORG-01..04`, `USR-01..05`, `RBAC-01..03` | AVAILABLE | Integrated | Administration and access control | Organization, managed-user lifecycle, and user-role assignment use Laravel. Unsupported role/permission creation controls were removed. |
| `RBAC-04..05` | AVAILABLE | Integrated | Role-permission editor | RBAC-05 preloads the complete current set. Mutable organization roles use explicit edit/cancel state, an added/removed/unchanged confirmation, RBAC-04 full-set replacement, and RBAC-05 read-back. Protected system roles remain read-only. |
| `SITE-01..04`, `BOUND-01..03`, `PLOT-01..02` | AVAILABLE | Integrated | Survey planning and site workspaces | GeoJSON remains SRID 4326 with `[longitude, latitude]` ordering; list/detail/create/update and spatial editors use Laravel. |
| `SITE-05`, `PLOT-03`, `PERMIT-01..02` | UNDER CONSTRUCTION | Under Construction | Site archive, plot update, permits | No requests or fallback writes are sent; permit routes display explicit unavailable UI. |
| `DRONE-01..03`, `SENSOR-01` | AVAILABLE | Integrated | Hardware registry | Drone list/register/detail and sensor attachment use Laravel. |
| `DRONE-04`, `SENSOR-02`, `CAL-01`, `BAT-02` | UNDER CONSTRUCTION | Under Construction | Hardware mutations and batteries | Update, calibration, and battery controls are unavailable with no API or mock fallback. |
| `BAT-01` | Working / implementation review | Unavailable | Battery registry | The manual does not authorize frontend integration yet; no request is sent. |
| `MSN-01..04`, `TEAM-01`, `MSN-06..08` | AVAILABLE | Integrated | Mission planning and lifecycle | Mission lists, detail, creation, planning updates, atomic team assignment, approval, start, and completion use explicit Laravel actions. Environmental Specialist list/detail routes require `missions.read`, remain read-oriented apart from the documented `missions.approve` decision, and do not request SITE endpoints without `sites.read`. |
| `MSN-05` | UNDER CONSTRUCTION | Under Construction | Mission archive | Delete controls are removed; no request or Supabase fallback is sent. |
| `FLT-01..07`, `CHK-01`, `WPT-01` | AVAILABLE | Integrated | Flights, checklists, waypoints | Flight planning, detail, updates, readiness checks, lifecycle actions, and SRID 4326 routes use Laravel workflow states. |
| `ENV-01`, `BAT-03` | UNDER CONSTRUCTION | Under Construction | Environment and battery-use logging | Environment and battery-use controls are explicitly unavailable with no fallback write. |
| `SYNC-01..05` | Mixed | Not Applicable to Web | Mobile offline synchronization | Evaluated and intentionally excluded from React web integration. |
| `MEDIA-01..04`, `MEDIA-06`, `SDS-01..02` | AVAILABLE | Integrated | Media metadata, upload, QC, sensor datasets | Initiation and finalization use idempotency keys; bytes go only to the issued private storage URL. Sensor payloads preserve `EPSG:4326`. |
| `MEDIA-05`, `MEDIA-07` | Mixed unavailable | Under Construction | Private download and media deletion | Detail is metadata-only; no signed-URL, delete control, storage path exposure, or Supabase fallback. |
| `AISVC-01..05`, `MODEL-01..03` | AVAILABLE | Integrated | AI administration and model registry | Registration, health testing, synchronization, credential rotation, model/version detail, and deployment communicate only with Laravel; secrets are never returned. |
| `JOB-01..05` | AVAILABLE | Integrated | Processing jobs | Queue and retry use idempotency keys; `202` jobs are polled through detail, and authorized queued/running jobs support cancellation with an optional reason. |
| `TREE-01..03`, `COUNT-01`, `RESULT-01..03`, `LAYER-01` | AVAILABLE | Integrated | Result analysis, maps, provenance | Canonical observations, detail provenance, counts, result histories, and layer metadata use Laravel; `TREE-03` is parsed as a top-level GeoJSON FeatureCollection with longitude-first coordinates. |
| `LAYER-02`, `CONF-01..02` | AVAILABLE | Integrated | Layer build and confidence review | Researchers can queue selected mission-layer refreshes and review mission-scoped confidence results without overwriting original model scores or predictions. |
| `VAL-01..04` | AVAILABLE | Integrated | Validation scopes, sessions, and workspace | Mission/site/plot lineage comes from Laravel; workspace geometry uses EPSG:4326 and excludes private paths. |
| `GT-01`, `MATCH-01`, `ACC-01`, `VAL-05` | AVAILABLE | Integrated | Ground truth, decisions, accuracy, completion | Decision-specific payloads preserve original predictions; all six fresh metrics are required before final completion. |
| `RPT-01..06` | AVAILABLE | Integrated | Report registry and lifecycle | Draft, live source preview, edit/archive, idempotent PDF generation, and approval/rejection use Laravel. RPT-02/RPT-04 report prose round-trips the documented Markdown source contract through one shared editor and sanitized read-only renderer. |
| `EXP-01..03` | AVAILABLE | Integrated | Canonical result exports | Queueing, safe registry metadata, and audited temporary downloads expose no permanent storage path. |
| `DASH-01..02` | AVAILABLE | Integrated | Researcher/Specialist overview and mission analytics | Researcher and Environmental Specialist land on their DASH-01 overview when `results.read` is effective. The five overview groups and six mission-detail groups render only server-returned evidence. System Administrator does not probe DASH-01 because the seeded role intentionally lacks `results.read`; its dashboard uses the canonical AISVC-01 administration overview. |
| `VIEW-01..04` | UNDER CONSTRUCTION | Under Construction | Saved views and sharing | Saved-view and public-sharing routes show unavailable states and issue no requests. |
| `NOTIF-01..03` | AVAILABLE | Integrated | Notifications | The coalesced unread count loads for identities with `notifications.read`; the durable list loads when the notification panel opens, and mark-one-read uses Laravel. No undocumented realtime subscription is used. |
| `NOTIF-04` | UNDER CONSTRUCTION | Under Construction | Notification read-all | Explicitly unavailable and makes no backend call. |
| `SET-01..02` | UNDER CONSTRUCTION | Under Construction | Managed settings and reference catalogs | Settings and unmanaged reference routes do not persist browser-local or Supabase-backed production state. |
| `AUD-01..02` | AVAILABLE | Integrated | Audit log search and detail | Administrators can inspect immutable event context and before/after snapshots through read-only Laravel calls. |
| `DATASET-01..03`, `ANN-01..04` | AVAILABLE | Integrated | Training datasets and annotation | The admin workspace lists and creates dataset/project metadata, attaches labeled samples, replaces complete item object sets transactionally, and creates private exports without exposing storage keys. |

## Role landing and authenticated request sequence

The canonical default route resolver uses the authenticated role and effective permission array returned by Laravel. It does not infer a role by trying protected endpoints.

| Role | Default route | Initial role data request |
| --- | --- | --- |
| System Administrator | `/admin/dashboard` | `GET /api/v1/admin/ai-services` (`AISVC-01`) only when `ai_services.manage` is effective |
| Researcher | `/research/dashboard` | `GET /api/v1/dashboard/overview` (`DASH-01`) |
| Environmental Specialist | `/environment/dashboard` | `GET /api/v1/dashboard/overview` (`DASH-01`) |
| Drone Operator | `/operator/missions` | Existing field/mobile-oriented mission policy; no dashboard probing |

Expected fresh-login sequence is `POST /api/v1/auth/login`, one direct navigation to the authorized default route, the route-specific overview request, and a coalesced unread-notification count when `notifications.read` is present. The login response already supplies roles and permissions, so it does not trigger AUTH-02. AUTH-02 is reserved for restoring an existing bearer session.

The former request fan-out came from `AppProvider`, which loaded missions, sites, hardware, flights, checklists, validation, reports, species, media, annotation state, jobs, tree observations, exports, telemetry, and notifications for every authenticated route while blocking the outlet. Legacy context-backed screens now opt into a deferred workspace gate, and that loader skips resource families whose documented permission is absent. Dashboard routes therefore do not trigger the legacy bulk workspace loader.

Environmental Specialist mission access was a frontend composition defect rather than evidence of a Laravel MSN permission failure. `MissionIndexPage` previously combined MSN-01 and SITE-01 in one `Promise.all`; the seeded Specialist has `missions.read` but intentionally lacks `sites.read`, so SITE-01 returned 403 and discarded the successful mission response. Mission list/detail/map composition now requests each contextual family only when its effective permission is present. When site names are not authorized, mission records retain their canonical `site_id`; no alternate token, role endpoint, hidden 403, Supabase query, or mock mission data is used.

## Role-permission assignment workflow

RBAC-05 (`GET /api/v1/roles/{id}/permissions`) now supplies the complete current assignment set for a tenant-scoped role. The `/admin/access/roles` screen initializes checked state only from that response, merges any assigned resource omitted from the catalog into the visible complete set, and keeps view state read-only until the administrator explicitly enters edit mode.

Cancel restores the original server set. Review Changes compares that baseline with the complete draft and names added and removed permissions separately while reporting the unchanged count. Confirm Changes sends the intentional full set through RBAC-04, then reads RBAC-05 again before exiting edit mode. Laravel-protected system roles are inspectable but do not expose a mutation control.

## Shared modal form focus

The shared modal previously tied its focus-initialization effect to the `onClose` callback identity. Inline close handlers are recreated when a controlled field updates, so each keystroke cleaned up and restarted that effect; the first focusable header control then received focus. The modal now keeps the latest close callback separately while opening, trapping, restoring, and initial content focus only follow the `open` lifecycle. A headless-browser regression types full values, edits with keyboard controls, tabs between fields, closes by button and Escape, and verifies opener focus restoration across separate site and mission modal forms.

## Long-form content compatibility

The long-form field audit is recorded in `docs/LONG_FORM_EDITOR_AUDIT.md`. Laravel
now authorizes UTF-8 Markdown source only for RPT-02/RPT-04 `summary`,
`interpretation`, `limitations`, and `recommendations`, each limited to 20,000
source characters. Those fields use the shared Tiptap `RichTextEditor` and reopen
the Markdown returned by Laravel. Read-only rendering disables raw HTML, applies
an explicit element allowlist plus `rehype-sanitize`, and accepts only `http`,
`https`, and `mailto` links. Every other audited prose field stays plaintext and
ANN-03 remains structured JSON; no undocumented markup format was introduced.

## Authenticated browser QA environment

The production-build role harness (`npm run test:role-ui-browser`) exercises the actual login UI, route guards, role dashboards, navigation, safe RBAC blocker, Specialist mission directory, validation session/workspace, the complete available DATASET-01..03 and ANN-01..04 browser lifecycle, and mobile layout against contract-shaped API responses isolated inside Playwright. It rejects unexpected API traffic, verifies authenticated resource requests use the signed-in role token, proves that a Specialist with `missions.read` but no `sites.read` requests MSN-01 without probing SITE-01, checks mutation controls stay disabled without Specialist validation mutation permissions, and confirms ANN-04 private storage keys never render. These fixtures exist only at the browser-test network boundary; no production mock data or alternate runtime backend was added.

This isolated browser pass supplements but does not replace the live-Laravel suite or its authenticated integration evidence.

The live Laravel suite (`npm run test:ux-browser`) now passes with the backend's
verified canonical identities. It covers all three dashboard landings,
Dashboard-first navigation, a live RBAC-05 Specialist assignment read with
prechecked protected permissions, Specialist missions and validation sessions,
notifications, and desktop/laptop/tablet/mobile layouts. The recorded fresh-login
flows each contain one POST `/auth/login`, no AUTH-02 role probing, and one
role-appropriate overview request. Across the final run's 44 completed API
responses there were no 4xx/5xx responses, browser console errors, or
non-cancellation transport failures; eight settled-state screenshots were
produced. Laravel owns `MANGROSCAN_SEED_USER_PASSWORD`; the frontend runner
requires the same uncommitted value as process-only `UX_SEED_PASSWORD` and uses
canonical emails unless optional `UX_*_EMAIL` overrides are supplied.
