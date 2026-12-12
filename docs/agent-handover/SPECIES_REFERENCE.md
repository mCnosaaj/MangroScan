# Species Reference handover

## Working tree

The current Web checkout contains Antigravity's local restoration of login and domain workflows. The initial dirty-state audit found changes in login, mission, operator, spatial, analytics and validation files. Species work lives in its route, navigation, page, form components, stylesheet and adapter. API changes use the existing species catalog and growth model.

The combined Web typecheck reports pre-existing errors in `OperatorDashboardPage.tsx` for `waypoint_location`, `SpatialDatasetWorkspacePage.tsx` for an unused `manifest`, and `analyticsService.ts` for an unexported `GrowthModelResource`. The isolated Species Reference build and lint passed using the committed base. Chrome ran the Species Reference against the Antigravity working tree as well.

## Direction and evidence

`charles-unslop` guided the field-guide layout. The catalog uses a compact search strip and the existing forest-green actions. Botanical notes, growth provenance and source photographs sit together on the profile. The module reuses the existing form controls, dialogs and sanitized Markdown renderer. The content path uses authenticated images and visible photographer, license and source links.

The role fixture at 390, 768 and 1440 px checked the specialist navigation, local-name search, empty and restored results, archived filters, safe scientific links, growth model detail, and page width. The desktop fixture exercised create, edit, archive, restore and confirmed deletion. Screenshots are stored in the OS temporary `mangroscan-species-reference` directory. The live PostgreSQL browser script uses a temporary local specialist session and test images, and records the imported Nypa photograph separately.

## Laravel milestones

- `ed3f71d` added the authenticated catalog and associated growth models.
- `0106a5d` added audited create, update, archive, restore and protected deletion.
- `0e0ccc3` added the authenticated photo gallery with locked UUID manifests.
- `2e102af` added the verified Philippine manifest and importer, and protected genus-level inference from the expanded species catalog. The before-and-after PostgreSQL schema snapshots were identical.
- `42e4540` expanded the verified gallery to ten original photographs, added safe cleanup for superseded photo files and confirmed PostgreSQL's protected-deletion response.
- `2f03979` added 23 iNaturalist research-grade photographs with individual license metadata. `25b9e9f` added three preserved Naturalis vouchers and published Visayas occurrence links to 31 profiles. The 36 researched profiles each have a verified photograph.
- The research import and schema proof are recorded in the [API Species Reference guide](../../../mangroscan-api/docs/SPECIES_REFERENCE.md).

The live PostgreSQL browser run loaded the imported Nypa profile and verified an actual image response and attribution at desktop and mobile widths. It exercised create, edit, archive, restore, permanent deletion, photo upload, photo replacement and removal against the local Laravel API. The temporary Browser verification record was removed. The standalone specialist fixture passed all three widths. The schema comparison and selected PostGIS regressions passed.

The gallery uses bearer authentication to fetch image bytes from the same Laravel API origin. Its adapter validates the UUID path and image content type, rejects redirects, and releases object URLs when the displayed file changes or unmounts. The cutover check permits this specific non-JSON request.

## Verification

- The isolated Web build, lint and full Web automated suite passed. The latest focused PostgreSQL/PostGIS run passed 22 tests and 263 assertions for the catalog, YOLO and E57. The AI tracking, spatial measurement and E57 test selection passed 15 tests with one skip.
- Live Chrome followed the Kew taxonomic link, searched scientific and common names, expanded the single existing growth model for `Avicennia spp.`, and captured the catalog, Nypa profile, growth panel and editing flows. A live specialist opened the species profile from a stored `Rhizophora mucronata` AI result. On an isolated PostgreSQL database, Chrome confirmed the 409 response and error message for an archived fixture referenced by a growth model, then completed the ordinary species and gallery lifecycle. The imported gallery remained available after restarting the isolated Laravel server with the same storage path.
- On the current Antigravity Web bundle, the access smoke covered six widths using the restored login labels, registration and organization join. Manual and autonomous flight-plan creation, stored waypoints, editing, and the specialist validation workflow passed.
- A live Researcher session rendered Mission Journey for the Zamboanguita mission. With the extended request allowance, the production bundle rendered 48 canopy-height records and the first 100 classification records for the selected mission. The live Drone Operator console also completed its overview load and received its mission list.
- The older operator smoke timed out on a mission or capture-row assertion. The spatial smoke reached the live E57 panorama and tree measurements, then timed out on its age and dataset provenance text assertions. The pre-Species Reference reconstruction reproduced the operator smoke failure and identical E57 age assertion. The separate Laravel and Python E57 tests passed. Docker Compose configuration validation passed.
- Chrome rendered the expanded collection's iNaturalist flower photograph, the Naturalis specimen with attribution, and a regional citation on its species profile. The catalog fetches cover photographs as they approach the viewport. The live test can recover its exact temporary fixture by scientific name if a response is delayed past the browser's observation window.
