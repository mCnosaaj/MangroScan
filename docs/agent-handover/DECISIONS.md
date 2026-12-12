# Workflow decisions

- Laravel remains the authenticated system of record. FastAPI supplies AI and spatial artifacts. The Expo client uses Laravel and the existing device outbox. See the API manuals and the Mobile integration guide for the endpoint behavior.
- The account creation path uses the existing institutional and membership requests. Administrator review, authorization, duplicate checking and provisioning are checked server-side.
- Survey boundaries and monitoring plots use WGS 84 PostGIS geometry. The mission stores an optional WGS 84 coverage snapshot in `survey_missions.planned_coverage`. Flight-session waypoints and execution status remain separate. Autonomous routes are plans.
- E57 measurements and scan artifacts retain the authoritative underlying files and results. The known Site 001 profile is explicitly a predefined segmentation profile. Local E57 points are separate from geographic coordinates. An E57 lower bound and an illustrative age retain their qualifications.
- Review decisions preserve source result rows, append an audited snapshot and update supported final values. A later specialist review can produce a new decision and current value while prior decisions keep their accepted values and original comparison evidence. See [validation data flow](VALIDATION_DATA_FLOW.md).
