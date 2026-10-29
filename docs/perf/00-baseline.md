# Performance Audit & Baseline Report (Phase 0)

**Date:** October 2026  
**Branch:** `perf/api-call-reduction`  
**Stack:** React 19 SPA -> Laravel 12 REST API (`/api/v1/...`) -> PostgreSQL 16 with PostGIS  
**Environment:** Local development (`php artisan serve` with 4 workers, Vite dev server, PostgreSQL on port 5432)

---

## 1. Executive Summary

A comprehensive, read-only audit of the MangroScan frontend SPA and Laravel REST API was conducted to determine why initial page loads fire dozens to hundreds of requests, causing server latency and connection exhaustion.

### Key Audit Conclusions:
1. **The Primary Bottleneck is Client Architecture, Not Database Query Execution:**
   - Profiling with `DB::listen` and `Model::preventLazyLoading(true)` reveals that individual Laravel endpoints are fast and lightweight (typical database execution time is **2 ms to 15 ms**, total endpoint runtime is **5 ms to 30 ms**).
   - The server becomes overwhelmed because the client performs **per-item waterfall request loops**, lacks **request deduplication**, and has **no shared client-side cache** across components or page navigations.
2. **React StrictMode Multiplier:**
   - React 19 `StrictMode` is enabled in `src/main.tsx`. Because data fetching is triggered inside raw `useEffect` hooks across uncoordinated components without caching or cancellation, every network cascade runs twice in development, turning a 90-request waterfall into 180+ concurrent calls.
3. **The `WorkspaceDataGate` Anti-Pattern:**
   - A global wrapper (`WorkspaceDataGate`) wraps major route families (`/admin/survey-sites/*`, `/admin/hardware/*`, `/research/reports/*`, `/research/missions/:id/team`, etc.). On mount, it executes `Promise.all` across **14 distinct API endpoints simultaneously**, irrespective of which resource the active route actually requires.
4. **Per-Item Fetch Loops in Services:**
   - `treeObservationsService.list()` loops over every tree observation and issues `GET /tree-observations/{id}/species`.
   - `capturedAssetsService.list()` and `researcherMediaService.list()` loop over every visible mission, then every flight, and then every media asset (`Missions -> Flights -> Media Assets`).
   - `profilesService.list()` loops over every user and issues `GET /users/{id}` because `GET /users` does not embed user roles.
   - `researcherWorkflowService.planningOptions()` loops over every survey site to fetch boundaries and plots, and every drone to fetch drone details.
5. **Database Bottleneck Identified:**
   - `GET /api/v1/dashboard/overview` executes `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_dashboard_mission_metrics` synchronously inside the HTTP GET controller handler. This single command takes ~31 ms (70% of endpoint time) and creates severe lock contention under concurrent dashboard requests.

---

## 2. Page-Level Request Baseline

The table below summarizes request activity on initial cold load for each of the target routes before optimization.

| Route / Page | Requests on Load | Unique Endpoints | Duplicate Concurrent Requests | Observed Total Time | Primary Culprits |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **`/research/reports`** (and `/exports`) | **~190** | 18 | ~95 (StrictMode 2x) | ~40–45 s | `WorkspaceDataGate` (14 endpoints) + per-tree `/tree-observations/{id}/species` (60 trees x 2) + `visibleFlights` waterfall |
| **Dashboard** (`/research/dashboard`, `/environment/dashboard`, `/operator/dashboard`) | **10–12** | 5 | 5–6 (StrictMode 2x) | ~2.5–3.8 s | Synchronous `REFRESH MATERIALIZED VIEW` in `/dashboard/overview` + uncoordinated `/missions?per_page=8`, `/auth/me`, `/settings`, `/notifications` |
| **Admin Dashboard** (`/admin/dashboard`) | **8–10** | 4 | 4–5 | ~1.8–2.4 s | Independent AI overview + health polling + auth + notifications |
| **Site Boundaries** (`/research/sites/boundaries`, `/sites/:id/boundaries`) | **36–42** | 8 | 18–21 | ~8–12 s | `planningOptions()` loops: `/sites` -> per-site `/boundaries` + `/plots` -> `/drones` -> per-drone `/drones/{id}` -> `/candidates` |
| **Monitoring Plots** (`/research/sites/plots`, `/sites/:id/plots`) | **36–42** | 8 | 18–21 | ~8–12 s | Identical to site boundaries (`planningOptions()` waterfall) |
| **`/missions` Index** (`/research/missions`, `/operator/missions`) | **6–8** | 3 | 3–4 | ~1.2–2.0 s | `loadMissionDirectory()` fetches `/missions` AND `/sites` in parallel to manually join site names |
| **`/missions/:id` Workspace** (`/research/missions/:missionId`) | **10–14** | 5 | 5–7 | ~2.8–4.2 s | Waterfall: `/missions/{id}` -> `/sites/{id}` + `/sites/{id}/plots` + `/missions/{id}/flights` |
| **`/missions/new` Planning Wizard** (`/research/missions/new`) | **36–42** | 8 | 18–21 | ~8–12 s | Calls `planningOptions()` on mount; repeats per-site and per-drone fetch cascades |
| **`/captured-assets`** (`/research/captured-assets`) | **45–65** | 6 | ~30 | ~12–18 s | `contexts()` waterfall: `/missions` -> per-mission `/flights` -> per-flight `/media` |
| **`/tree-detection` Analysis** (`/research/analysis/tree-detection`) | **40–80** | 9 | ~35 | ~15–22 s | `getResearcherAnalysisScopes()` fetches all models, all model details, all missions, all mission flights, and all mission trees, followed by per-tree prediction calls |
| **`/admin/survey-sites/*`** | **28–32** | 14 | ~14 | ~6–9 s | Wrapped in `WorkspaceDataGate` (fires 14 unneeded endpoints) + client-side pagination |
| **`/admin/users` Directory** | **45–105+** | 3 | ~50+ | Crashes / Timeouts | `profilesService.list()` fetches `/users` and `/organizations`, then loops `GET /users/{id}` for every user in the database |

---

## 3. Endpoint-Level Query & Duration Baseline

Measured on `mangroscan-api` using `DB::listen` with `Model::preventLazyLoading(true)` enabled against the standard local PostgreSQL/PostGIS dataset.

| Endpoint | Method | DB Query Count | DB Execution Time | Total API Latency | Lazy Loading Violation? | Slowest / Predominant Queries |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `/api/v1/auth/me` | GET | 3 | 10.6 ms | 43.0 ms | None | Permission view join (`v_user_effective_permissions`) |
| `/api/v1/dashboard/overview` | GET | 6 | 35.3 ms | 49.4 ms | None | `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_dashboard_mission_metrics` (31.1 ms) |
| `/api/v1/sites` | GET | 5 | 4.1 ms | 13.0 ms | None | Uncached PostgreSQL schema introspection + `ST_AsGeoJSON` |
| `/api/v1/sites/{id}` | GET | 11 | 14.8 ms | 18.6 ms | None | Multi-table boundary/plot counts and permissions |
| `/api/v1/sites/{id}/boundaries` | GET | 5 | 4.1 ms | 9.4 ms | None | Geometry deserialization |
| `/api/v1/sites/{id}/plots` | GET | 5 | 4.1 ms | 9.2 ms | None | Geometry deserialization |
| `/api/v1/missions` | GET | 8 | 6.3 ms | 13.3 ms | None | Tenant site exists subquery + ordering by planned start |
| `/api/v1/missions/{id}` | GET | 9 | 8.0 ms | 14.7 ms | None | Team member relations + mission details |
| `/api/v1/missions/{id}/flights` | GET | 9 | 6.9 ms | 12.5 ms | None | Flight sessions in mission |
| `/api/v1/flights/{id}` | GET | 15 | 16.8 ms | 23.8 ms | None | Flight details, waypoint check, sensor checks |
| `/api/v1/flights/{id}/media` | GET | 10 | 6.6 ms | 12.0 ms | None | Media assets with capture location geojson |
| `/api/v1/tree-observations` | GET | 5 | 4.8 ms | 15.3 ms | None | PostGIS Point geometry geojson serialization |
| `/api/v1/tree-observations/{id}` | GET | 15 | 20.0 ms | 29.7 ms | None | 5 queries for species, heights, ages, source media, model run |
| `/api/v1/tree-observations/{id}/species` | GET | 5 | 4.0 ms | 7.3 ms | None | Rank-ordered species classification results |
| `/api/v1/tree-observations/{id}/heights` | GET | 5 | 4.2 ms | 7.8 ms | None | Canopy height estimation records |
| `/api/v1/tree-observations/{id}/ages` | GET | 5 | 4.1 ms | 7.8 ms | None | Age approximation records |
| `/api/v1/drones` | GET | 5 | 5.0 ms | 9.4 ms | None | Drone fleet listing |
| `/api/v1/drones/{id}` | GET | 5 | 6.3 ms | 10.8 ms | None | Drone detail with attached sensor payloads |
| `/api/v1/batteries` | GET | 3 | 4.6 ms | 8.9 ms | None | Battery fleet listing |
| `/api/v1/mission-team-candidates` | GET | 3 | 2.0 ms | 6.9 ms | None | Organization users with role mappings |
| `/api/v1/reports` | GET | 6 | 5.8 ms | 10.6 ms | None | Tenant reports listing |
| `/api/v1/reports/{id}` | GET | 6 | 7.1 ms | 12.3 ms | None | Report draft and source evidence summary |
| `/api/v1/users` | GET | 5 | 2.4 ms | 8.0 ms | None | User directory listing (missing embedded roles) |
| `/api/v1/users/{id}` | GET | 4 | 2.6 ms | 7.4 ms | None | User detail with assigned roles |
| `/api/v1/ai-models` | GET | 2 | 1.5 ms | 5.3 ms | None | Registered AI model list |
| `/api/v1/ai-models/{id}` | GET | 3 | 4.1 ms | 8.4 ms | None | AI model with version history |

---

## 4. Frontend Code Smells & Architectural Deficiencies

1. **No Data Layer Library:**
   - `MangroScan Web/package.json` contains zero caching data libraries (no `@tanstack/react-query`, `swr`, or `rtk-query`).
   - Every fetch request is initiated directly from ad-hoc service methods inside `useEffect` or button callbacks.
2. **Missing In-Flight Request Deduplication:**
   - Navigating between pages or rendering adjacent components (e.g., page header + sub-view) fires duplicate concurrent requests to identical URLs.
3. **No Stale-While-Revalidate Caching:**
   - Navigating from `/research/missions` to `/research/missions/new` refetches reference data (`sites`, `drones`, `batteries`, `candidates`) that was already loaded seconds earlier.
4. **Client-Side N+1 Iteration Loops:**
   - In `treeObservationsService.ts`:
     ```ts
     return Promise.all(trees.map(async (tree) => {
       const predictions = await resultsApi.getSpeciesResults(tree.tree_observation_id);
       ...
     }));
     ```
   - In `profilesService.ts`:
     ```ts
     const details = await Promise.all(users.map((user) => adminAccessApi.getUser(user.user_id)));
     ```
   - In `researcherMediaService.ts`:
     ```ts
     const flights = await visibleFlights(); // calls /missions then /missions/{id}/flights
     const mediaGroups = await Promise.all(flights.map((f) => mediaApi.listMedia(f.flight_session_id)));
     ```
5. **No AbortSignal Support in API Client:**
   - `clientCore.ts` does not accept or pass an `AbortSignal`, meaning unmounted components continue downloading abandoned data cascades.
6. **Client-Side Filtering & Pagination of Entire Datasets:**
   - `/admin/users` and `/admin/survey-sites` load the full collection (up to 100+ records) and paginate in memory, despite the backend having server-side pagination support.

---

## 5. Backend Deficiencies & Opportunities

1. **Materialized View Refresh in Controller:**
   - `DashboardOverviewController` executes `DB::statement('REFRESH MATERIALIZED VIEW CONCURRENTLY mv_dashboard_mission_metrics')` on every GET request. This must be moved to an asynchronous queued job or event listener upon mission/observation completion.
2. **Missing `include` Parameters on High-Frequency Endpoints:**
   - `GET /api/v1/tree-observations` needs optional `include=species` to embed top species predictions.
   - `GET /api/v1/missions` needs optional `include=site,flights_count`.
   - `GET /api/v1/missions/{id}` needs optional `include=flights.media`.
   - `GET /api/v1/users` needs optional `include=roles,organization`.
3. **Need for Composite Aggregate Endpoints:**
   - A single `GET /api/v1/lookups` endpoint returning role-scoped `{ sites, drones, batteries, mission_team_candidates, ai_models }` will replace 5 to 7 independent calls across `/missions/new`, `/sites/boundaries`, `/sites/plots`, and dashboards.
4. **Dev Server Guidance:**
   - `php artisan serve` with default settings runs single-threaded or low worker pool. Setting `PHP_CLI_SERVER_WORKERS=4` or running under Octane/PHP-FPM avoids worker starvation.

---

## 6. Next Step
Phase 0 audit is complete. A concrete, step-by-step implementation plan for Phases 1 through 6 has been formulated for user review and approval before any code modifications commence.
