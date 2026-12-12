# Verification evidence

## Functional and database tests

| Area | Verified evidence |
| --- | --- |
| Institutional applications | Laravel PostGIS and SQLite application and activation suite, 7 tests and 76 assertions on each. Chrome covered staged submission and recovery from validation and duplicate errors. |
| Membership | Laravel covers eligibility, duplicate requests, approval, rejection, tenant and role restrictions, and account access. Chrome exercised organization search and the organization-scoped administrator review. |
| Sites and missions | Chrome tested perimeter drawing and editing and manual and autonomous plans. The Laravel mission and flight suites passed 137 tests with 788 assertions on SQLite and 796 on PostGIS. |
| Drone operator | Flight and Media feature suites previously passed 124 tests with 943 assertions and one skip. Chrome checked Web readiness and abort. Expo typecheck, lint and Web export passed, and the browser checked the confirmed flight sequence and signed upload. |
| E57 | Laravel E57 feature tests passed 5 tests with 59 assertions. Browser verification uses the authoritative Site 001 data behind Laravel HTTP fixtures. It checks the SHA-256 identity, 14 scans and panoramas, 5,673,634 source points, 472,803 preview points and 24 active tree segments. The earlier real upload is recorded in the AI repository. |
| AI and spatial acceptance | The AI suite previously passed all 82 tests with `SPATIAL_BROWSER_ACCEPTANCE=1`. A repeat during concurrent workloads produced 79 passes and three Chrome timeouts. All four cases in `tests/test_spatial_browser.py` passed on the targeted rerun with numerical-library threads limited to two. |
| Specialist decisions | Focused PostGIS validation, dashboard and read-model cases passed 106 tests with 967 assertions. SQLite validation passed 82 with 791 assertions and three skips. Regression evidence follows the original measurement, correction, reviewed geometry, current counts, export, materialized view refresh and final readback. |
| Full Laravel SQLite | `php artisan test --compact` passed 959 tests and 6,798 assertions, with 15 skips. |
| Full Laravel PostgreSQL/PostGIS | `php vendor/phpunit/phpunit/phpunit -c phpunit.pgsql.xml --do-not-cache-result` passed 974 tests and 6,861 assertions. The first isolated setup installed PostGIS under the application schema and failed the public schema test. A fresh cluster provisioned with PostGIS in `public` passed the complete run. The accuracy-view migration rolled back and reapplied on that isolated database. |
| Full Web | `npm test` passed the production build, lint, role and focus browser checks, adapter and routing regressions, and the 142-endpoint cutover check. Vite reported its existing optimized vendor chunk size warning. |

## Browser and accessibility evidence

The primary captures cover 360, 390, 768, 1024, 1440 and 1920 px. Some mutation checks use 390 and 1440 px, and the Expo field flight and file picker use 390 and 768 px. Verify the viewport-specific captures in the OS temporary `mangroscan-ui-refinement` directory.

The browser checks cover labels and accessible names, visible keyboard focus, active modal focus, search and keyboard selection where exercised, width and overflow, permission-gated actions, sign-in rejection recovery, form submission, map and viewport interaction, and saved progress on reload. The role test checks that a read-only specialist lacks mutation controls. The browser tests are targeted checks. A screen-reader test or formal WCAG conformance audit would require a separate pass.

The sampled shared colors exceed the WCAG AA minimum of 4.5:1 for ordinary text. White on forest green is 12.02:1, muted text on white is 6.01:1, body text on the page background is 15.49:1, and white on danger and success backgrounds is 6.54:1 and 5.95:1, respectively. [W3C contrast criteria](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C focus criteria](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html)

The current specialist browser script uses Laravel-shaped fixture responses. The old `verify-researcher-validation-ui.mjs` uses retired Supabase RPCs and destructive fixture cleanup. Current coverage is in `verify-specialist-review-browser.mjs`, `verify-role-ui-browser.mjs`, and the Laravel validation feature suites.

Expo native behavior was reviewed in the existing implementation. No device or emulator was attached. The Chrome tests exercise real browser inputs and media file selection with fixture account, transfer and completion responses. Reports, export files and test imagery stayed local.

`verify-specialist-review-browser.mjs` also checks the accepted values after reload, disables completion until review is resolved, shows unavailable zero-sample age accuracy, and confirms and reloads the finished review. `verify-spatial-workspace-browser.mjs` covers opening a selected tree directly from its E57 URL, with the live point-cloud viewer ready.

The Laravel and AI suites cover image inference integration and deduplicated video tracking, including stable observation IDs on reprocessing and exclusion of rejected observations from active outputs. The earlier video and E57 integration handovers contain the reference inputs and observed processing lineage.
