# Institutional workflows refinement

The goal covers institutional and individual registration, survey geometry, manual and autonomous mission planning, the E57 workspace, operator Web and Expo workflows, and specialist review through PostgreSQL-backed results, dashboards, and exports. Maintain the existing Laravel and FastAPI contracts across the independent repositories and push verified milestones to feature branches.

## Baseline and interface direction

- Web is React 19, Vite and TypeScript. Laravel 12 owns identity, tenancy, workflow and writes to PostgreSQL/PostGIS. The Python service is FastAPI and owns inference and E57 processing behavior. Mobile is Expo SDK 57 with React Native. Preserve its Laravel-backed authentication and upload workflows.
- Used `charles-unslop` to render login and both registration routes, identify redundant cards and copy, select the existing coastal imagery as the sign-in visual, and apply the spacing, typography, and control passes. The design uses a single forest-green primary action, Inter, the existing wordmark, quiet opaque surfaces, and thin borders. Operational routes prioritize their data and active task.
- Local baseline screenshots at 390 and 1440 px are in the OS temporary directory under `mangroscan-ui-refinement/before`. The mocked AI health response was missing in that baseline and caused the displayed service banner. The screenshots contain no real applicant data. Registration placed the first input below the initial mobile viewport, and login displayed static achievement numbers that were removed.
- The Web branch is `feature/institutional-workflows`. Existing local-only `build-qa-audit-baseline/` and AI `datasets/` were excluded from the work.

## Initial verification

- Baseline `npm test` passed in Web. After the shared control and sign-in changes, `npm test` passed again. `node scripts/verify-access-workflows.mjs` verified 360, 390, 768, 1024, 1440 and 1920 px, password visibility, keyboard focus, and credential-error recovery. Screenshots are under `mangroscan-ui-refinement/after`.
- Laravel baseline `php artisan test --compact` passed 949 tests with 14 skipped. AI `SPATIAL_BROWSER_ACCEPTANCE=1 python -m pytest -ra` passed 82 tests. Expo baseline `npm run typecheck` passed. Expo lint reported 15 errors and 8 warnings in the existing field client, including effect state updates and render-time refs. Take this into account during the mobile milestone.

## Completed and pushed

- Web shared controls and sign-in `7327a2f` on `feature/institutional-workflows`. This includes the access shell and browser check.
- API institutional requests `f52ea81` on `feature/earljohn/institutional-workflows`. Pending and existing organization names are checked case-insensitively under one PostgreSQL transaction lock. Approval rechecks the locked request and rejection only updates a pending request. Both institutional routes retain their existing success payloads, and duplicates return `409`. The organization request and activation suite passed on SQLite and isolated PostgreSQL/PostGIS (7 tests, 76 assertions on each).
- The Web institutional application `4e194a9` groups institution, contact details, survey intent, staffing, and review. It preserves both regulatory acknowledgements and the existing data shape. The browser check filled and reviewed the full application, recovered from a field validation response and duplicate-name conflict, checked the receipt, and inspected the layout at all six widths.
- API membership `d623959` adds bounded active-organization search and searchable administrator queues. Laravel rechecks eligibility and permissions, serializes duplicate submissions on PostgreSQL, and handles repeated review decisions without provisioning twice. The registration and activation tests passed on SQLite and PostgreSQL (11 tests, 138 assertions on each).
- The Web membership flow `7ca2c97` supports debounced search and keyboard selection, a pending receipt, and a status-filtered review queue. The administrator can approve a role and department or provide a rejection reason. The full Web suite passed. The Chrome scripts `verify-access-workflows.mjs` and `verify-membership-admin-browser.mjs` covered public form submission, review and role restrictions using API fixtures. Laravel tests exercised sign-in with provisioned accounts. Before-and-after administration screenshots are in the temporary evidence directory.
- Applied `charles-design-laws` for survey registration and editing. Researchers should locate the survey, draw or enter a perimeter, review its geometry and computed area, then save it. Keep this flow distinct from monitoring plot sampling and mission-specific coverage.
- API survey geometry `d0c4a58` adds optional `initial_boundary` to site creation and `site_boundary_id` to plot writes. Site, derived center and first survey area are committed together. Laravel validates polygon geometry and plot containment in PostGIS, and exposes measured boundary area. The site feature suite passed with 77 tests on SQLite and PostGIS. No migration was needed.

## Survey editor verification

- Web survey geometry `bfd5caf` was confirmed on `origin/feature/institutional-workflows`.
- Web registration now sends a confirmed perimeter in the site creation request. The editor supports touch and mouse drawing, drag or coordinate entry, undo, removal and closure. Existing boundary edits preserve interior rings. The map preview uses a spherical approximation and saved values come from Laravel/PostGIS. Location lookup accepts WGS 84 coordinates and avoids an external geocoder.
- `node scripts/verify-survey-geometry-browser.mjs` passed overflow checks at 360, 390, 768, 1024, 1440 and 1920 px. At 390 and 1440 it verified tap or click, undo, invalid coordinates, self-intersection, confirmed site creation, measured-area readback, boundary editing and monitoring plot registration through HTTP fixtures. Before and after images are in the temporary `mangroscan-ui-refinement` directory. The Web regression suite passed for 142 documented endpoint contracts.

## Mission planning

- The earlier planner asked for a route and altitude in both modes. Laravel accepted target hectares but the client discarded the reviewed polygon. Applied `charles-design-laws` to group mode-specific fields with the map. Manual is the initial option and uses the mission coverage. Autonomous planning adds ordered waypoints and altitude with optional speed. Returning to autonomous restores the route draft. The flight workspace reads back the saved mode and route and allows authorized edits while the flight is planned.
- API `4f5d6e6` was confirmed on `origin/feature/earljohn/institutional-workflows`. It stores optional mission coverage as WGS 84 GeoJSON in `survey_missions.planned_coverage`, with one nullable-column migration and no backfill. PostGIS checks complete route legs against the polygon and recorded no-fly zones. New autonomous plans use the same transaction for the flight and its ordered route. The API still supports legacy staged flight and waypoint requests. The migration and API relationship diagram are described in the API Kanban appendix.
- The API mission and flight suites passed 137 tests with 788 assertions on SQLite and 796 on PostgreSQL/PostGIS. The Web production build, lint and 142-route regression suite passed. Browser evidence uses a fixture organization with no real flight data and the earlier planner was captured at 390 and 1440 px.
- `node scripts/verify-flight-planning-browser.mjs` passed manual and autonomous plan creation, a required route check, draft preservation on mode switches, waypoint speed and order, and saved flight mode and route editing after reloading. The Chrome test ran at 390 and 1440 px.
- Web mission planning `8fa730b` was confirmed on `origin/feature/institutional-workflows`.

## E57 spatial workstation

- Applied `charles-unslop` after rendering the standalone reference and the earlier Web workstation. The compact header and scan navigation keep the real visualization in the first screen. The selected tree inspector shows measured height and diameter with methodology, species evidence and qualitative confidence, and the illustrative and scientific age fields. Dataset totals and provenance are available immediately below the viewer. Full screen keeps the active viewing controls accessible.
- `node scripts/verify-spatial-workspace-browser.mjs` uses live `site-001` FastAPI responses and real cubemap and point-cloud assets behind the browser's Laravel HTTP fixture. It verified panorama and point-cloud loading, scan navigation, selected measurements, disclosed age, the SHA-256 and source count, full screen, and overflow at 360, 390, 768, 1024, 1440 and 1920 px. The reference reports 14 scans and panoramas, 5,673,634 source points, 472,803 preview points, and 24 active tree segments. Baseline and updated Chrome images are in the ignored temporary evidence directory.
- Laravel `SpatialE57ProcessingIntegrationTest` passed 5 tests and 59 assertions. The Python suite with `SPATIAL_BROWSER_ACCEPTANCE=1` passed 82 tests. The browser fixture does not upload a new E57 or replace the earlier real-upload audit. See the AI repository's `docs/spatial/E57_INTEGRATION_HANDOVER.md` for that test and deployment procedure.
- Web E57 workstation `3b725e7` was confirmed on `origin/feature/institutional-workflows`.

## Drone operator Web

- Applied `charles-design-laws` to make the selected assignment, flight, checklist and capture actions visible. The dashboard fetches the selected flight's actual checklist, aircraft, sensors and capture processing rather than deriving totals from one flight. Survey coverage and recorded no-fly zones use the saved geometry. The operator upload opens the existing uploader with the selected mission and flight. Flight readiness follows the latest checklist, matching Laravel, and abort requires a reason and confirmation.
- `node scripts/verify-operator-workspace-browser.mjs` passed at six widths. At 390 and 1440 it covered selecting a second mission, aircraft and sensor readback, an older passed checklist superseded by a failure, eligibility for the upload modal, and canceling then confirming an abort. The Chrome test uses assignment and upload-entry fixtures. Before and after screenshots are in `mangroscan-ui-refinement`. Web build and lint passed. Laravel Flight and Media suites passed 124 tests and 943 assertions, with one skipped test.
- Web operator milestone `847a4f8` was confirmed on `origin/feature/institutional-workflows`.

## Drone operator Expo

- Applied `charles-unslop` to the Web-branded sign-in and the assigned flight screens. Expo uses the existing app authentication and selected flight. The workflow records pre-flight checks, confirmed takeoff, confirmed landing, post-flight checks, and signed capture upload in that order. The latest Laravel status and checklist govern available actions.
- Expo typecheck, lint, and static Web export passed. The browser script checked six sign-in widths and exercised rejection recovery, the visible confirmation steps, native browser file selection, signed PUT and finalization at 390 and 768 px using API fixtures. The device list was empty. Evidence is under the temporary `mangroscan-ui-refinement` directory.
- Expo `5136bea` and `9ff1bc6` were pushed to `origin/feature/institutional-workflows`, with the remote head verified at `9ff1bc6aab502f57ea2fa251fef267c70b892c42`.

## Specialist review workspace

- Applied `charles-unslop` after capturing the previous workspace. The observation queue, source result details, current values and decision controls share a single workspace. Search and filters preserve the selected review until the specialist switches trees. The optional map and field-record entry are available below the review. Linked E57 records open the source dataset and selected segment where the identifiers exist.
- `node scripts/verify-specialist-review-browser.mjs` uses an environmental specialist fixture. It checked six viewport widths and, at 390 and 1440 px, filtered the queue, read the original model height, kept a draft through the discard dialog, saved a correction, and verified the saved decision after reload. The preceding and updated Chrome screenshots are under `mangroscan-ui-refinement`. Laravel persistence and downstream regression follow in the next milestone.
- Web specialist workspace `f84e6f4` was confirmed on `origin/feature/institutional-workflows`.

## Scientific review persistence

- API `4acb6a8` was confirmed on `origin/feature/earljohn/institutional-workflows`. The server persists original model evidence and accepted values on the decision, retains the original baseline in a later review, filters PostGIS sample-plot observations, and checks the remaining reviews and current metrics before completion. The read-model migration changes zero-sample accuracy values to unavailable. Dashboard, map, count, report and export consumers use the saved results with separate rejected counts.
- The focused PostgreSQL/PostGIS validation, dashboard and read-model run passed 106 tests with 967 assertions. The focused SQLite run passed 82 tests with 791 assertions and three PostGIS-only skips. [Validation data flow](VALIDATION_DATA_FLOW.md)
- The Web workspace reads the saved accepted values, presents unavailable zero-sample accuracy and gates completion on the remaining reviews. Chrome confirmed correction, recovery, recomputation, completion and post-completion reload. The Web full suite and the live E57 viewer test passed, including selection from the tree URL. The full SQLite run passed 959 tests with 6,798 assertions and 15 skips.
- Web completion and data-flow documentation `baa0056` were confirmed on `origin/feature/institutional-workflows`. The standalone AI Chrome rerun passed all four spatial browser cases. [Test results](TEST_RESULTS.md)

## Regression and handover

- Full PostgreSQL/PostGIS verification passed 974 tests with 6,861 assertions. The isolated test database accepted rollback and reapplication of the accuracy-view migration. Full SQLite, Web, and Expo browser checks passed as detailed in [test results](TEST_RESULTS.md).
- The verified Web application head is `baa0056`, Laravel is `4acb6a8`, and Expo is `9ff1bc6` on their respective remote feature branches. The verified Python reference checkout is `bdfa77c`. [Repository and operational handover](HANDOVER.md)
- Browser screenshots are local. Native device and screen-reader verification were unavailable. The E57 browser test uses real Site 001 artifacts with fixture Laravel responses, and the real upload proof is in the preceding E57 audit.

## Workflow milestones

1. Shared Web controls and sign-in. Keep sign-in routing, credential requests, password reset, and public registration navigation. Verify keyboard focus, error recovery, responsive render and login behavior.
2. Institutional application. Guide input, review and administrator approval using existing tables and routes.
3. Individual and administrator membership. Verify eligible organization search, approved role assignment, rejection and subsequent account access.
4. Survey sites, mission flight planning and E57 workspace. Verify geometry, mode-specific validation, data lineage and authoritative E57 analytical parity.
5. Operator Web and Expo. Verify the actual field workflow and responsive accessibility.
6. Specialist review and persistence. Trace original predictions and reviewed values through validation decisions, metrics, reports and exports. Add the implemented data-flow diagram.
