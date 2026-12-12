# MangroScan implementation handover

The separate Web, API and Expo repositories carry the institutional-workflows feature branches. The Python repository continues to supply the reference E57 and video inference workflows. Use the API branch with the Web and Expo branches for an integrated environment.

Apply the API migrations to a development database before reviewing the new workflow. `2026_12_12_000001` adds the optional mission coverage GeoJSON snapshot. `2026_12_12_000002` updates the mission accuracy view in place so zero-sample values appear unavailable. A materialized dashboard refresh uses the existing `php artisan dashboard:refresh` command with the view owner. [API database changelog](../../../mangroscan-api/docs/MangroScan_API_Database_Migration_Kanban.md)

For E57 release verification use the known Site 001 dataset and the established upload and worker instructions. Chrome captured the Web viewer against the live reference artifacts. The earlier audit describes the separate real upload through Laravel and persistence after processing. [E57 integration handover](../../../MangroScan%20AI%20Module/docs/spatial/E57_INTEGRATION_HANDOVER.md)

The Expo Web browser check uses API fixtures. Native device checks require an Expo build on a device or emulator. The integrated sign-in and file-upload path use Laravel endpoints. [Mobile integration](../../../MangroScan%20Mobile%20Stable/docs/MOBILE_API_INTEGRATION.md)

The usable review path is **Ground-Truth Validation → Open session**. Resolve all observations and field trees in the session, recompute accuracy and use the completion dialog. The read-only session retains the reviewed records and accepted values. [Validation data flow](VALIDATION_DATA_FLOW.md)

Read [progress and commits](PROGRESS.md), [verification evidence](TEST_RESULTS.md), the [design audit](DESIGN_AUDIT.md) and [implementation decisions](DECISIONS.md) for the supporting details.
