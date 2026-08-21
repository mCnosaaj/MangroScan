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
| `AUTH-01..03`, `AUTH-05..08` | AVAILABLE | Integrated | Login, session, logout, password, permissions | Laravel is authoritative for the bearer session and effective access. Password reset/change enforce the documented payloads. |
| `AUTH-04` | BLOCKED / UNDER CONSTRUCTION | Under Construction | Token refresh | No request is sent. Expired or rejected sessions are cleared and the user must sign in again. |
| `ORG-01..04`, `USR-01..05`, `RBAC-01..04` | AVAILABLE | Integrated | Administration and access control | Organization, managed-user lifecycle, role assignment, and role-permission replacement use Laravel. Unsupported role/permission creation controls were removed. |
| `SITE-01..04`, `BOUND-01..03`, `PLOT-01..02` | AVAILABLE | Integrated | Survey planning and site workspaces | GeoJSON remains SRID 4326 with `[longitude, latitude]` ordering; list/detail/create/update and spatial editors use Laravel. |
| `SITE-05`, `PLOT-03`, `PERMIT-01..02` | UNDER CONSTRUCTION | Under Construction | Site archive, plot update, permits | No requests or fallback writes are sent; permit routes display explicit unavailable UI. |
| `DRONE-01..03`, `SENSOR-01` | AVAILABLE | Integrated | Hardware registry | Drone list/register/detail and sensor attachment use Laravel. |
| `DRONE-04`, `SENSOR-02`, `CAL-01`, `BAT-01..02` | UNDER CONSTRUCTION | Under Construction | Hardware mutations and batteries | Update, calibration, and battery controls are unavailable with no API or mock fallback. |
| `MSN-01..04`, `TEAM-01`, `MSN-06..08` | AVAILABLE | Integrated | Mission planning and lifecycle | Mission lists, detail, creation, planning updates, atomic team assignment, approval, start, and completion use explicit Laravel actions. |
| `MSN-05` | UNDER CONSTRUCTION | Under Construction | Mission archive | Delete controls are removed; no request or Supabase fallback is sent. |
| `FLT-01..07`, `CHK-01`, `WPT-01` | AVAILABLE | Integrated | Flights, checklists, waypoints | Flight planning, detail, updates, readiness checks, lifecycle actions, and SRID 4326 routes use Laravel workflow states. |
| `ENV-01`, `BAT-03` | UNDER CONSTRUCTION | Under Construction | Environment and battery-use logging | Environment and battery-use controls are explicitly unavailable with no fallback write. |
| `SYNC-01..05` | Mixed | Not Applicable to Web | Mobile offline synchronization | Evaluated and intentionally excluded from React web integration. |
| `MEDIA-01..04`, `MEDIA-06`, `SDS-01..02` | AVAILABLE | Integrated | Media metadata, upload, QC, sensor datasets | Initiation and finalization use idempotency keys; bytes go only to the issued private storage URL. Sensor payloads preserve `EPSG:4326`. |
| `MEDIA-05`, `MEDIA-07` | Mixed unavailable | Under Construction | Private download and media deletion | Detail is metadata-only; no signed-URL, delete control, storage path exposure, or Supabase fallback. |
| `AISVC-01..04`, `MODEL-01..02` | AVAILABLE | Integrated | AI administration and model registry | Registration, health testing, synchronization, model lists, and version detail communicate only with Laravel; secrets are never returned. |
| `AISVC-05`, `MODEL-03` | UNDER CONSTRUCTION | Under Construction | Credential rotation and deployment | Rotation and deployment controls are unavailable and send no requests. |
| `JOB-01..04` | AVAILABLE | Integrated | Processing jobs | Queue and retry use idempotency keys; `202` jobs are polled through detail instead of treated as immediate AI results. |
| `JOB-05` | UNDER CONSTRUCTION | Under Construction | Job cancellation | Cancellation controls are unavailable and send no request. |
| `TREE-01..03`, `COUNT-01`, `RESULT-01..03`, `LAYER-01` | AVAILABLE | Integrated | Result analysis, maps, provenance | Canonical observations, detail provenance, counts, result histories, and layer metadata use Laravel; `TREE-03` is parsed as a top-level GeoJSON FeatureCollection with longitude-first coordinates. |
| `LAYER-02` | BLOCKED / UNDER CONSTRUCTION | Under Construction | Layer build | Build and refresh controls are unavailable and send no request. |
| `CONF-01..02`, `VAL-01..05`, `GT-01`, `MATCH-01`, `ACC-01` | BLOCKED / UNDER CONSTRUCTION | Under Construction | Confidence and validation | Routes show explicit unavailable states; no Supabase reads or writes run, and original predictions remain unchanged. |
| `RPT-01` | AVAILABLE | Integrated | Report registry | Read-only Laravel API list with explicit action limitations. |
| `RPT-02..06`, `EXP-01..03` | BLOCKED / UNDER CONSTRUCTION | Under Construction | Report actions and exports | Read-only UI; unavailable actions make no backend calls. |
| `DASH-01..02` | BLOCKED / UNDER CONSTRUCTION | Under Construction | Aggregate dashboards | Dashboard routes show explicit unavailable states; role home redirects lead to implemented primary workflows. |
| `VIEW-01..04` | UNDER CONSTRUCTION | Under Construction | Saved views and sharing | Saved-view and public-sharing routes show unavailable states and issue no requests. |
| `NOTIF-01..03` | AVAILABLE | Integrated | Notifications | Durable list, unread count, and mark-one-read use Laravel API; no undocumented realtime subscription. |
| `NOTIF-04`, `AUD-02` | UNDER CONSTRUCTION | Under Construction | Read-all and audit detail | Explicitly unavailable and makes no backend call. |
| `SET-01..02` | UNDER CONSTRUCTION | Under Construction | Managed settings and reference catalogs | Settings and unmanaged reference routes do not persist browser-local or Supabase-backed production state. |
| `AUD-01` | AVAILABLE | Integrated | Audit log search/list | Administrator read-only Laravel API integration. |
| `DATASET-01..03`, `ANN-01..04` | UNDER CONSTRUCTION | Under Construction | Training datasets and annotation | Routes are unavailable and startup loaders return empty state without Supabase or mock data. |
