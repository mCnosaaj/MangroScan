# AI pipeline and Si-it development seed

## Scope

MangroScan models four connected analytical families: tree detection/counting, species
classification, canopy-height estimation, and age approximation. Age values are always
approximations and are never presented as exact biological age.

The corrective schema is in `20260727000600_complete_ai_pipeline.sql`. The connected
development records are in the ordered files under `supabase/seeds`.

## Seed provenance

| Category | Treatment |
|---|---|
| User-provided site facts | Site names, SIIT-MANGROVE-001, Si-it/Siaton/Negros Oriental/Philippines, coastal-estuarine context, and approximately six hectares |
| Publicly verifiable location facts | No precise conservation-walk result was found in the required web/OSM searches on 2026-07-27 |
| OpenStreetMap-derived values | None stored |
| Approximate development geometry | Center `9.0694, 123.1390` and polygons marked `seed_approximation` |
| Synthetic AI outputs | Models, versions, 100 observations, classifications, heights, approximate ages, and count summaries |
| Synthetic validation records | Ground truth, matches, corrections, errors, and metrics |

Searches performed: “Siit Mangrove Conservation Walk”, “Siit Mangrove Eco-Park”,
“Siit-Palinpinon Mangrove Conservation Walk”, “Tambobo Mangrove Conservation Walk”,
“Barangay Si-it, Siaton, Negros Oriental”, and “Tambobo Bay, Siaton, Negros Oriental”.
No exact OSM object identifier or verified boundary was found. The fallback is therefore
a provisional Barangay Si-it map center, not an exact boardwalk position.

Replace the development boundary with GPS, drone-survey, LGU, DENR, or verified GeoJSON
before field use. Maps using OpenStreetMap tiles must display “© OpenStreetMap contributors”.

## Development identities

Local reset seeds three `.example.test` accounts with password `MangroScan-Dev-2026!`.
They are explicitly local development identities. Do not apply `25_local_demo_users.sql`
to production or reuse its password outside a local Supabase stack.

## Verification limitation

`npx supabase db reset --local` requires Docker Desktop. If Docker is unavailable, frontend
build success does not prove migration or seed execution. Do not deploy the corrective
migration until a local reset and the spatial/count queries in the addendum pass.
