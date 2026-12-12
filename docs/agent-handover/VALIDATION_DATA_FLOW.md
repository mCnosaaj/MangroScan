# Validation data flow

Laravel authenticates and permission-checks all review requests. `ScopedValidationSessionService` checks organization ownership through the mission, site and validator. The session must be open for field records, decisions and recomputation. The decision service locks that session and its selected observation or reference, rejects duplicate decisions within the session, and commits the match, permitted final values, confidence flag outcome and audit event together.

## Implemented relationships

Solid lines below represent persisted foreign keys. `audit_logs.record_id` and `confidence_flags.result_id` are polymorphic references identified by the associated table or result type.

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ SURVEY_SITES : owns
    SURVEY_SITES ||--o{ SURVEY_MISSIONS : contains
    SURVEY_SITES ||--o{ MONITORING_PLOTS : contains
    SURVEY_SITES ||--o{ VALIDATION_SESSIONS : scopes
    MONITORING_PLOTS o|--o{ VALIDATION_SESSIONS : bounds
    SURVEY_MISSIONS ||--o{ VALIDATION_SESSIONS : groups
    SURVEY_MISSIONS ||--o{ TREE_OBSERVATIONS : contains
    USERS ||--o{ VALIDATION_SESSIONS : assigned_to
    USERS o|--o{ VALIDATION_SESSIONS : completed_by
    USERS ||--o{ VALIDATION_MATCHES : recorded_by
    VALIDATION_SESSIONS ||--o{ GROUND_TRUTH_TREE_RECORDS : contains
    VALIDATION_SESSIONS ||--o{ VALIDATION_MATCHES : contains
    GROUND_TRUTH_TREE_RECORDS o|--o{ VALIDATION_MATCHES : field_reference
    TREE_OBSERVATIONS o|--o{ VALIDATION_MATCHES : observation
    VALIDATION_SESSIONS o|--o{ ACCURACY_METRICS : aggregates
    MODEL_RUNS o|--o{ TREE_OBSERVATIONS : produced
    MEDIA_ASSETS o|--o{ TREE_OBSERVATIONS : source
    SENSOR_DATASETS o|--o{ TREE_OBSERVATIONS : e57_source
    MANGROVE_TREE_ENTITIES o|--o{ TREE_OBSERVATIONS : optional_identity
    TREE_OBSERVATIONS ||--o{ SPECIES_CLASSIFICATION_RESULTS : retains
    TREE_OBSERVATIONS ||--o{ CANOPY_HEIGHT_ESTIMATIONS : retains
    TREE_OBSERVATIONS ||--o{ AGE_ESTIMATIONS : retains
    MODEL_RUNS ||--o{ SPECIES_CLASSIFICATION_RESULTS : produced
    MODEL_RUNS o|--o{ CANOPY_HEIGHT_ESTIMATIONS : produced
    CANOPY_HEIGHT_ESTIMATIONS ||--o{ AGE_ESTIMATIONS : input
    SPECIES_GROWTH_MODELS ||--o{ AGE_ESTIMATIONS : model
```

```mermaid
flowchart LR
    A[Model runs, source media and E57 artifacts] --> B[Observation and source result rows]
    C[Field measurements and supporting references] --> D[Ground-truth records]
    B --> E[Specialist decision API]
    D --> E
    E --> F[Append-only decision evidence and audit event]
    E --> G[Current final observation values and review status]
    E --> H[Existing detection confidence flag]
    F --> I[Session accuracy metrics and completion audit]
    G --> J[Tree details, map, live counts, dashboard and export]
    I --> K[Mission accuracy summary and report sources]
    G --> K
    K --> L[Authorized materialized dashboard refresh]
```

## Original evidence and accepted values

- Source classifications, heights and age estimates are kept in `species_classification_results`, `canopy_height_estimations` and `age_estimations`. The observation links the source media or E57 dataset and, where available, a model run. Video observations keep their track identity and frame evidence in `bounding_box.video_tracking`. E57 segment metadata links the position in the local scan, segmentation profile, measurement status and any supported spatial dataset.
- Field evidence lives in `ground_truth_tree_records`. It holds WGS 84 geometry, species, height, trunk diameter, crown diameter, estimated age, validity as a tree, notes and an optional photograph path. A field record describing a non-tree can document a visit. It cannot supply a missing-tree or matched outcome.
- Each `validation_matches` row references the session, specialist, time and applicable observation or field record. `validation_evidence.original_prediction` is reserved for a server-owned snapshot. The first audited snapshot records available input values, source identifiers and original geometry. Subsequent reviews reuse it. For an already reviewed legacy row without a server-audited baseline, the service recovers canonical result rows and leaves unrecoverable original values empty. Callers can submit supporting evidence and notes.
- `validation_evidence.reference_measurements` records the values used for comparison. When a specialist supplies adjudicated values, those values take precedence over the corresponding field record measurements under the existing comparison rules. `accepted_observation` snapshots the final values from that decision. The canonical `tree_observations.final_*` fields and location are updated only for supplied corrections, and the verification status and actor reflect the saved outcome. Prior match records, original measurements and the append-only audit trail remain available. A field age and any accepted age are estimates.
- `false_positive` rejects an existing observation with a reason and leaves evidence available to authorized reviewers. `false_negative` records a missed field tree with no synthetic observation. The service never creates extra observations during review. It resolves or dismisses the existing detection confidence flag by result type and ID.

## Completion and downstream readers

- Mission reviews use the mission's observation set and the session's field records. A PostgreSQL sample-plot review uses `ST_CoveredBy` for georeferenced observations, including points on the boundary. A tree already reviewed in that session remains in its history when a location correction moves it outside the plot. SQLite provides a mission-scoped compatibility path for tests. Complete sessions show their reviewed cohort and accepted values from the saved session.
- Completion requires a decision for each in-scope observation and each field record that identifies a tree. It requires all six accuracy metrics at or after the latest decision. The service stores the completion notes, user, timestamp and outcome counts in the audited transition. Completed sessions reject new decisions, field records and metric recomputation.
- Accuracy uses precision, recall, F1, species agreement, height RMSE and age MAE. Matched and corrected pairs supply true positives. False decisions supply their respective count errors. Only paired, available observations contribute species or measurement errors. Distances compare WGS 84 points when both exist. E57 lower bounds stay in the source record and are unavailable for complete-height accuracy. Zero-sample metrics keep their existing session payload and appear unavailable in the interface and mission accuracy view.
- TREE-02 exposes current values with original detail rows. TREE-03 reads the current geometries and supports the reviewed-only map. COUNT-01 and `v_tree_count_summaries` count active canonical observations excluding rejected records, with accepted and corrected items counted as validated. Dashboard and report summaries also expose rejected counts separately. Frame detections and canonical unique track observations use different units. Dashboard species and measurement distributions and default exports exclude rejected observations. Export clients can request a status-specific export.
- `v_report_source_summary` supplies live mission-scoped tree and validation counts. Dashboard processing counts still use `mv_dashboard_mission_metrics`. The configured migrator or view owner can run `php artisan dashboard:refresh` to refresh the PostgreSQL materialized view. Report previews and newly generated files use the current accepted results. Existing generated files represent their generation-time data.
