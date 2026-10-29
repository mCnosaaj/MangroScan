# MangroScan Data-Fetching Developer Guide

**Audience:** All Frontend & Full-Stack Engineers contributing to MangroScan  
**Version:** 1.0 (Post-Optimization)  
**Standard:** React Query + Laravel Eager Relationship Loading  

---

## 1. Principles of Data Fetching in MangroScan

1. **Never Fetch in Loops (Eliminate Client-Side N+1s):**
   - Never call an API inside an `array.map()`, `forEach()`, or sequential `for` loop to look up related items (e.g., looking up species for each tree, or roles for each user).
   - If an index endpoint lacks related data, expand the endpoint using the `include` parameter (e.g., `/api/v1/users?include=roles,organization` or `/api/v1/missions?include=site`).

2. **Always Use React Query Hooks for Server State:**
   - Never fetch raw data inside ad-hoc `useEffect()` without React Query.
   - React Query handles caching, background revalidation, in-flight request deduplication, and component unmount safety automatically.

3. **In-Flight Request Deduplication:**
   - Multiple components on the same page (e.g., page header, table, sidebar) that need the same data MUST use the same query hook or query key. React Query coalesces them into a single in-flight HTTP request.

4. **Honor Stale Times (`STALE_TIME`):**
   - Always pass an appropriate `staleTime` constant from `src/lib/queryKeys.ts`:
     - `STALE_TIME.DYNAMIC` (15s): Active status, jobs, notifications.
     - `STALE_TIME.STANDARD` (60s): Missions, reports, flight sessions.
     - `STALE_TIME.REFERENCE` (5min): Sites, drones, batteries, species, models.
     - `STALE_TIME.STATIC` (15min): User identity, tenant settings, roles, permissions.

---

## 2. Query Key Conventions & Invalidation Rules

Query keys are defined centrally in `src/lib/queryKeys.ts` using hierarchical tuples:

```ts
import { queryKeys } from "@/lib/queryKeys";

// Examples:
queryKeys.missions.all                // ['missions']
queryKeys.missions.list({ status })   // ['missions', 'list', { status }]
queryKeys.missions.detail(id)         // ['missions', 'detail', id]
queryKeys.missions.flights(id)        // ['missions', 'detail', id, 'flights']
```

### Mutation Invalidation Rules
When mutating state (e.g. creating a mission or uploading media), invalidate only the specific query hierarchy:

```ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";

export function useCreateMissionMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: MissionInput) => missionsApi.create(data),
    onSuccess: (newMission) => {
      // Invalidate the mission lists so tables refresh
      queryClient.invalidateQueries({ queryKey: queryKeys.missions.lists() });
      // Pre-seed the cache for the detail page
      queryClient.setQueryData(queryKeys.missions.detail(newMission.mission_id), newMission);
    },
  });
}
```

---

## 3. Using Domain Query Hooks

All domain hooks are organized under `src/hooks/queries/`:

| Domain | Hook File | Primary Exports |
| :--- | :--- | :--- |
| **Missions** | `useMissionQueries.ts` | `useMissionsQuery`, `useMissionDetailQuery`, `useMissionFlightsQuery` |
| **Sites & Lookups** | `useSiteQueries.ts` | `useSitesQuery`, `useSiteBoundariesQuery`, `useSitePlotsQuery` |
| **Reports** | `useReportsQueries.ts` | `useReportsQuery`, `useReportDetailQuery`, `useExportedFilesQuery` |
| **Dashboard** | `useDashboardQueries.ts` | `useDashboardOverviewQuery`, `useAdminOverviewQuery` |
| **Media & Flights** | `useMediaQueries.ts` | `useFlightMediaQuery`, `useFlightSessionQuery` |
| **AI & Validation**| `useAiQueries.ts` | `useAiServicesQuery`, `useAiModelsQuery` |

### Example Component Implementation

```tsx
import { useMissionsQuery } from "@/hooks/queries/useMissionQueries";

export function MissionsList() {
  const { data: missions, isLoading, error } = useMissionsQuery({ per_page: 25 });

  if (isLoading) return <LoadingSpinner />;
  if (error) return <ErrorMessage error={error} />;

  return (
    <table>
      {missions?.map(m => (
        <tr key={m.mission_id}>
          <td>{m.mission_title}</td>
          <td>{m.site?.site_name}</td> {/* Embedded relationship - 0 extra requests! */}
        </tr>
      ))}
    </table>
  );
}
```

---

## 4. Backend Relationship Inclusion (`?include=...`)

The Laravel REST API supports eager relationship loading on reference endpoints to eliminate client roundtrips:

### Supported Endpoints & Includes:

1. **`GET /api/v1/users`**
   - `?include=roles,organization`
   - Returns each user with `roles: [...]` and `organization: {...}` embedded.

2. **`GET /api/v1/missions`**
   - `?include=site,flights_count`
   - Returns missions with `site: {...}`, `site_name: string`, and `flights_count: int` embedded.

3. **`GET /api/v1/sites`**
   - `?include=boundaries,plots`
   - Returns sites with full GeoJSON `boundaries: [...]` and `plots: [...]` embedded.

4. **`GET /api/v1/tree-observations`**
   - `?include=species_predictions`
   - Embeds top ranked species predictions and confidence scores without per-tree lookups.

5. **`GET /api/v1/lookups` (Consolidated Reference Endpoint)**
   - Returns `{ sites, drones, sensors, batteries, ai_models, team_candidates }` in **1 single HTTP request** for wizard and survey planning screens.
   - Automatically returns HTTP `304 Not Modified` when requested with `If-None-Match`.

---

## 5. Detecting Anti-Patterns in Development

In development mode (`import.meta.env.DEV`), the core HTTP client (`src/api/clientCore.ts`) tracks in-flight GET requests. If a duplicate GET is launched before the previous identical request finishes, a console warning is emitted:

```
[Duplicate In-Flight GET Detected] An identical request was dispatched while one is already pending: GET /api/v1/users
```

If you see this warning in your browser console:
1. Identify the multiple components initiating the call.
2. Replace raw fetches with the corresponding `use*Query()` hook so React Query coalesces the requests into one.
