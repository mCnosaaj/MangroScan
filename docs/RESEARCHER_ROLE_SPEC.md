# Corrective Addendum: Researcher Role Workflow, Visualization, Validation, Reports, and Sharing

This addendum focuses exclusively on correcting and completing the **Researcher role**.

It overrides conflicting Researcher navigation, routes, dashboard, analysis, validation, report, and sharing requirements from previous prompts.

Do not rebuild the Researcher interface as a group of generalized tables.

The Researcher experience must be mission-centered, geospatial, interpretable, and connected to real Supabase records.

Do not modify unrelated System Administrator, Environmental Specialist, or Drone Operator modules except where shared components or database relationships must be corrected.

---

## 1. Researcher Role Purpose

The Researcher manages the scientific monitoring workflow from survey-site preparation through mission analysis and reporting.

The Researcher must be able to:

1. View a dashboard summarizing all Researcher activities.
2. Register and manage survey sites.
3. Define site boundaries and monitoring plots.
4. Plan drone survey missions.
5. Assign team members, drones, sensors, and batteries.
6. Use the existing journey-based mission-creation form.
7. Monitor flight and processing progress.
8. Review tree detection and counting results.
9. Review species-classification results.
10. Review canopy-height results.
11. Review age-approximation results.
12. Review and flag low-confidence results.
13. Conduct mission-scoped ground-truth validation.
14. Generate monitoring and validation reports.
15. Export PDF, CSV, XLSX, GeoJSON, and KML files.
16. Create read-only share links.
17. Set share-link expiration.
18. Revoke share-link access.
19. Record significant activity in `audit_logs`.

The Researcher interface must clearly show how each result is related to:

```text
Survey Site
→ Mission
→ Flight Session
→ Processing Job
→ Model Run
→ AI Result
→ Validation
→ Report
```

---

## 2. Correct the Researcher Sidebar

The current sidebar order is confusing and contains redundant or disconnected entries.

### Required order

The Researcher sidebar must use this order:

```text
Dashboard

Survey Planning
  Survey Sites
  Site Boundaries
  Monitoring Plots

Mission Management
  Survey Missions
  Create Mission
  Flight Progress
  Team & Resources

Analysis
  Tree Detection & Counting
  Species Classification
  Canopy Height
  Age Approximation
  Confidence Review

Validation
  Validation Sessions
  Ground-Truth Records
  Validation Matches

Reports
  Report Center
  Generated Exports

Share Results
```

### Rules

* `Dashboard` must be the first navigation item.
* Do not place Survey Missions far away from other mission controls.
* Do not show multiple unrelated `Survey Sites` links.
* Do not create separate redundant navigation items for the same page.
* Remove `Geospatial Results` from the sidebar.
* Geospatial visualization must be embedded inside:

  * Survey-site pages
  * Mission pages
  * Flight pages
  * AI analysis pages
  * Validation pages
  * Report previews
* The `Analysis` group must contain all four analytical outputs.
* Report Center and exports must remain close together.
* Share Results must appear after Reports because reports and mission analytics are the primary shareable content.

### Active state

Exactly one leaf item may appear selected.

Parent groups may show an `active descendant` state, but must not use the same selected style as the leaf.

For example, on:

```text
/research/analysis/canopy-height
```

Only `Canopy Height` should use the selected-leaf style.

`Analysis` may show an active-parent indicator, but it must not look selected in the same way.

Use exact matching first, then the longest valid route-prefix match.

---

## 3. Fix Sidebar Expansion State

The current accordion implementation incorrectly collapses another group when one group is expanded.

Use independent expansion state:

```ts
const [openGroups, setOpenGroups] = useState<Set<string>>(
  new Set(["research-survey-planning"])
);
```

Use a toggle equivalent to:

```ts
function toggleGroup(groupId: string) {
  setOpenGroups((current) => {
    const next = new Set(current);

    if (next.has(groupId)) {
      next.delete(groupId);
    } else {
      next.add(groupId);
    }

    return next;
  });
}
```

Required behavior:

* Multiple groups may remain expanded.
* Opening Analysis must not close Mission Management.
* Selecting a child keeps all ancestors expanded.
* Route changes must not erase manually expanded groups.
* Desktop sidebar collapse must not erase open-group state.
* Re-expanding restores the previous open groups.
* Mobile drawer selection closes the drawer but does not reset group state.
* Expanded groups and active route must be managed as separate states.

Persist separately:

```text
mangroscan.research-sidebar.open-groups
mangroscan.sidebar.collapsed
```

---

## 4. Reuse the Existing Journey-Based Mission Form

The repository previously contained a more useful create-mission form with a journey or multi-step experience.

Do not discard it.

Search the repository for:

* Old Create Mission page
* Mission wizard
* Stepper
* Journey component
* Mission form steps
* Resource-assignment form
* Flight-planning form
* Archived or unused mission components
* Git history when available

Reuse and refactor the old component rather than replacing it with a single boring form.

Recommended route:

```text
/research/missions/new
```

### Mission-creation journey

Use these steps:

```text
1. Select Survey Site
2. Mission Details
3. Define Coverage
4. Assign Team
5. Assign Drone & Sensors
6. Assign Batteries
7. Plan Sorties
8. Review & Create
```

### Step 1: Select Survey Site

Show:

* Interactive OpenStreetMap
* Site boundary
* Monitoring plots
* Site area
* Location
* Latest mission
* Site access information

Do not use only a dropdown.

### Step 2: Mission Details

Collect:

* Mission code
* Mission title
* Objective
* Planned dates
* Target coverage
* Priority
* Notes

### Step 3: Define Coverage

Use an interactive map.

Allow the Researcher to:

* Use the entire site boundary
* Select monitoring plots
* Draw a planned mission-coverage polygon
* Mark excluded areas
* View estimated hectares
* Split large coverage into planned sorties

If no suitable coverage table exists, inspect the database and create a migration such as:

```sql
CREATE TABLE mission_coverage_areas (
    mission_coverage_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mission_id UUID NOT NULL
        REFERENCES survey_missions(mission_id)
        ON DELETE CASCADE,
    flight_session_id UUID
        REFERENCES flight_sessions(flight_session_id)
        ON DELETE SET NULL,
    coverage_type VARCHAR(30) NOT NULL,
    coverage_geom GEOMETRY(Polygon, 4326) NOT NULL,
    area_hectares NUMERIC(12,4),
    source VARCHAR(50) NOT NULL DEFAULT 'manual',
    created_by UUID REFERENCES users(user_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
      coverage_type IN (
        'planned',
        'actual',
        'uncovered',
        'recapture',
        'excluded'
      )
    )
);
```

Only add this table when an equivalent structure does not already exist.

### Step 4: Assign Team

Assign:

* Researcher
* Drone Operator
* Environmental Specialist
* Observer or supporting member when allowed

Use `mission_team_members`.

### Step 5: Assign Drone and Sensors

Use:

```text
mission_drone_assignments
mission_sensor_assignments
```

Show:

* Equipment status
* Sensor compatibility
* Calibration state
* Availability
* Maintenance warning

### Step 6: Assign Batteries

Use:

```text
mission_battery_assignments
battery_packs
```

Show:

* Capacity
* Cycle count
* Status
* Estimated number of sorties supported

### Step 7: Plan Sorties

Allow multiple planned sorties.

Show them spatially on the mission map.

Collect:

* Sortie code
* Assigned operator
* Planned drone
* Planned start
* Takeoff point
* Landing point
* Altitude
* Planned route
* Coverage area

### Step 8: Review

Show a complete mission summary with:

* Map
* Coverage
* Team
* Equipment
* Planned flights
* Warnings
* Missing requirements

Do not allow final creation when required assignments are incomplete.

---

## 5. Researcher Dashboard Must Preview All Researcher Functions

Recommended route:

```text
/research/dashboard
```

The dashboard must not focus on only one metric or feature.

It must provide a useful preview of every major Researcher responsibility.

### Header

Show:

* `Research Dashboard`
* Current monitoring period
* Site filter
* Date filter
* Primary action: `Plan New Mission`

### Section 1: Monitoring overview

Show cards for:

* Active survey sites
* Planned missions
* Flights pending review
* Results ready for analysis
* Open confidence flags
* Validation progress
* Reports generated
* Active share links

### Section 2: Site and mission map

Create a large OpenStreetMap panel showing:

* Survey sites
* Active mission boundaries
* Planned mission coverage
* Completed coverage
* Flight routes
* Sites requiring new monitoring
* Sites with active validations

Clicking a site or mission must open its workspace.

### Section 3: Mission progress

Use a pipeline or kanban-style summary:

```text
Draft
Planned
Ready for Flight
Flights Active
Pending Approval
Processing
Results Ready
Under Validation
Completed
```

Do not present this only as a table.

### Section 4: AI result preview

Show all four result families:

* Detected tree count
* Top species
* Average canopy height
* Average approximate age
* Confidence-status distribution
* Latest processed mission

Use small charts and direct links to the relevant mission analysis.

### Section 5: Validation preview

Show:

* Unvalidated observations
* Active validation sessions
* Ground-truth records
* Matched records
* False positives
* False negatives
* Corrections

### Section 6: Reports and sharing

Show:

* Recent reports
* Draft reports
* Recent exports
* Active share links
* Links expiring soon
* Recently revoked links

---

## 6. Remove the Standalone Geospatial Results Page

Remove:

```text
/research/analysis/geospatial-results
```

and its sidebar item.

Do not remove geospatial functionality.

Integrate maps directly into the pages where spatial interpretation is required.

Required map locations:

```text
/research/sites/:siteId
/research/missions/:missionId
/research/missions/:missionId/flights/:flightSessionId
/research/analysis/tree-detection
/research/analysis/species-classification
/research/analysis/canopy-height
/research/analysis/age-approximation
/research/confidence-review
/research/validation/:validationSessionId
/research/reports/:reportId/preview
```

Redirect the removed route to:

```text
/research/dashboard
```

or the last selected mission workspace.

Remove dead imports and route references.

---

## 7. Make Analysis Pages Mission-Aware

The following pages currently show generalized tables with little interpretive value:

```text
/research/analysis/tree-detection
/research/analysis/species-classification
/research/analysis/canopy-height
/research/analysis/age-approximation
```

Refactor each page.

### Shared analysis-page header

Every page must include:

* Site selector
* Mission selector
* Flight selector
* Model-version selector
* Date range
* Validation-status filter
* Confidence filter

A mission must be selected before detailed analysis is shown.

When no mission is selected, show:

* Recent processed missions
* Mission cards
* Result availability
* Map preview
* Clear `Select Mission` action

Do not show all results globally without context.

### Shared context panel

Show:

* Site
* Mission code
* Mission title
* Mission status
* Survey date
* Flight count
* Approved flights
* Covered hectares
* Model version
* Processing completion
* Validation progress

### Shared mission map

Each analysis page must show:

* Site boundary
* Mission coverage
* Actual flight routes
* Relevant result layer
* Uncovered area
* Recapture area
* Validation points

Detailed records may appear in a table below the visualizations.

---

## 8. Tree Detection and Counting Page

Route:

```text
/research/analysis/tree-detection
```

Primary visualization:

* OpenStreetMap with detected tree points
* Crown polygons when available
* Flight routes
* Mission coverage
* Detection-confidence styling

Summary:

* Total detected trees
* Validated trees
* Estimated trees per hectare
* High-confidence detections
* Low-confidence detections
* False positives
* False negatives

Charts:

* Detection-confidence distribution
* Count by flight
* Count by monitoring plot
* Detection count trend across repeated missions

Clicking a tree must show:

* Tree code
* Mission
* Flight
* Source image
* Detection bounding box
* Crown polygon
* Confidence
* Model version
* Validation state

---

## 9. Species Classification Page

Route:

```text
/research/analysis/species-classification
```

Primary visualization:

* Mission map with trees colored by species
* Unknown and low-confidence results shown separately
* Species legend

Summary:

* Total classified trees
* Species count
* Most common species
* Unclassified trees
* Low-confidence classifications
* Validated classifications

Charts:

* Species distribution
* Species count by flight
* Species count by monitoring plot
* Confidence by species
* Validated versus predicted species

Clicking a result must show:

* Tree
* Mission
* Flight
* Ranked species predictions
* Confidence scores
* Model version
* Source image
* Final species
* Validation history

---

## 10. Canopy Height Page

Route:

```text
/research/analysis/canopy-height
```

Primary visualization:

* Mission map with trees styled by height range
* Flight routes
* Coverage polygon
* Height legend

Summary:

* Mean height
* Median height
* Minimum height
* Maximum height
* Low-confidence height estimates
* Validated height records

Charts:

* Height histogram
* Height by species
* Height by monitoring plot
* AI height versus ground-truth scatter plot
* Height error distribution

Each result must show:

* Mission
* Flight
* Tree
* Height
* Estimation method
* Sensor dataset
* Model version
* Confidence
* Validated height
* Height error

---

## 11. Age Approximation Page

Route:

```text
/research/analysis/age-approximation
```

Primary visualization:

* Mission map with approximate-age classes
* Clear approximation legend
* Mission coverage
* Flight routes

Suggested classes:

```text
Young
Developing
Mature
Older Growth
Uncertain
```

Summary:

* Mean approximate age
* Median age
* Minimum estimate
* Maximum estimate
* Records missing growth models
* Low-confidence estimates
* Validated age references

Charts:

* Age distribution
* Age class by species
* Age by monitoring plot
* Growth-model usage
* AI estimate versus ground-truth/reference age

Every age result must show:

* Species
* Height input
* Growth model
* Minimum age
* Maximum age
* Central estimate
* Assumptions
* Confidence
* Mission
* Flight
* Validation state

Always label age as approximate.

---

## 12. Rebuild Confidence Review as a Real Workflow

Route:

```text
/research/confidence-review
```

Do not show only a generalized table of scores.

Create a review queue grouped by:

```text
Mission
Flight
Result type
Model version
Confidence severity
```

Result types:

```text
Tree Detection
Species Classification
Canopy Height
Age Approximation
Tree Count
```

### Review workspace

When a result is selected, show:

* Mission context
* Flight context
* Map location
* Source image
* Bounding box or crown polygon
* AI output
* Confidence score
* Alternative predictions when applicable
* Related height and age outputs
* Model
* Model version
* Processing job
* Existing validation records

### Available actions

The Researcher may:

* Mark reviewed
* Flag for validation
* Add review note
* Assign to Environmental Specialist
* Start mission-scoped validation when permitted
* Dismiss a false warning with reason
* Open tree-observation detail

Do not allow confidence scores to be overwritten.

Use `confidence_review_flags`.

Statuses:

```text
open
assigned
in_review
awaiting_field_validation
resolved
dismissed
```

Every status transition must be audited.

---

## 13. Rebuild Field Validation and Ground Truth

Researcher validation must simulate the real matching of field measurements to AI observations.

Recommended routes:

```text
/research/validation
/research/validation/new
/research/validation/:validationSessionId
```

### Validation creation

Select:

* Site
* Mission
* Optional flight
* Monitoring plot
* Validation method
* Assigned specialist or Researcher
* Validation date

### Validation workspace layout

Use a three-panel or responsive equivalent:

#### Left: AI observations

Show:

* Map or list of mission tree observations
* Detection confidence
* Species
* Height
* Age
* Validation state

#### Center: interactive map

Show:

* AI tree locations
* Ground-truth points
* Monitoring plot
* Match lines
* False positives
* False negatives
* Corrections

#### Right: field record editor

Collect:

* Ground location
* Species
* Measured height
* Reference/estimated age
* Diameter
* Health status
* Field photo
* Notes

### Matching workflow

Allow the user to:

1. Select one AI observation.
2. Select or create one ground-truth record.
3. Confirm a match.
4. Mark species correct or incorrect.
5. Enter measured height.
6. Compare age estimate.
7. Calculate spatial error.
8. Save the validation match.

Supported match states:

```text
matched
false_positive
false_negative
corrected
```

### Object-level label confirmation

For tree detection:

* Confirm bounding box or crown polygon
* Adjust the shape when permitted
* Record whether the detected object is actually a tree
* Preserve original model geometry
* Store corrected geometry separately or in validation evidence

For species classification:

* Confirm or correct species label

For height:

* Record measured height and error

For age:

* Record reference age or field approximation
* Record age error and limitations

Do not delete the original AI result.

---

## 14. Rebuild the Report Center

Route:

```text
/research/reports
```

The current Report and Export Center is unclear and does not help the Researcher produce a meaningful output.

Replace it with a report-preparation workspace.

### Report templates

Provide these report types:

```text
Mission Monitoring Report
Survey Site Monitoring Report
Tree Detection and Count Report
Species Classification Report
Canopy Height Assessment
Age Approximation Summary
Ground-Truth Validation Report
AI Accuracy Evaluation Report
Environmental Monitoring Summary
LGU/DENR Monitoring Package
Dataset Annotation and Review Summary
```

### Report creation wizard

Use:

```text
1. Choose Report Type
2. Select Site and Mission
3. Select Flights
4. Choose Analysis Sections
5. Choose Maps and Charts
6. Add Interpretation and Notes
7. Review Data Completeness
8. Preview
9. Generate and Export
```

### Data-completeness checks

Before generation, report:

* Missing site boundary
* Missing approved flights
* Missing processing results
* Missing species results
* Missing height results
* Missing age results
* Incomplete validation
* Missing accuracy metrics
* Open low-confidence flags

Allow draft generation, but clearly mark incomplete reports.

### LGU/DENR-ready report package

The report should support:

* Cover page
* Site information
* Coordinates
* OpenStreetMap overview
* Survey boundary
* Mission objective
* Survey dates
* Team and equipment
* Flight summary
* Coverage map
* Tree count
* Species distribution
* Canopy-height findings
* Age approximation
* Validation methodology
* Accuracy metrics
* Environmental interpretation
* Limitations
* Recommendations
* Appendices
* Export metadata

Do not claim official DENR approval.

Use wording such as:

```text
Prepared for LGU/DENR review
```

rather than:

```text
DENR-approved
```

---

## 15. Separate Reports From Exports

Use:

```text
reports
```

for the structured report definition and lifecycle.

Use:

```text
exported_files
```

for generated files.

Report statuses:

```text
draft
ready_for_generation
generated
approved
archived
```

Exports may include:

```text
PDF
CSV
XLSX
GeoJSON
KML
```

The Report Center must show:

* Draft reports
* Generated reports
* Data completeness
* Report type
* Site
* Mission
* Created by
* Generated date
* Available export formats
* Share status

Use cards or workflow sections as the primary presentation.

Use a table only as a secondary archive view.

---

## 16. Make Share Links Functional and Understandable

Route:

```text
/research/share-links
```

The purpose of a share link is to provide authorized read-only access to selected monitoring results without giving the recipient a full MangroScan account.

A recipient of a share link may view only the scopes selected by the Researcher.

Supported shareable scopes:

```text
Dashboard Analytics
Geospatial Map
Tree Detection and Counts
Species Results
Canopy Height Results
Age Approximation Results
Validation Summary
Selected Generated Report
```

### Share-link creation wizard

Use:

```text
1. Select Site and Mission
2. Choose Shareable Content
3. Preview Recipient View
4. Set Expiration
5. Create Link
```

Collect:

* Share title
* Site
* Mission
* Optional report
* Allowed result sections
* Expiration date and time
* Optional recipient note

Do not expose:

* User accounts
* Internal audit logs
* Raw private storage paths
* Model files
* Training datasets
* Private field notes
* Unapproved records
* Administration controls

### Share-link page

Show:

* Active links
* Expiring soon
* Expired
* Revoked
* Access count
* Last accessed
* Created by
* Mission
* Shared content
* Copy-link control
* Preview
* Revoke

### Public route

Use:

```text
/share/:token
```

The shared viewer must be read-only.

It should show:

* Share title
* Site and mission
* Expiration
* Summary analytics
* OpenStreetMap
* Selected AI results
* Selected report
* Clear no-edit state

### Security

Store only a hash of the token.

Require:

* Expiration
* Revocation
* Scope allowlist
* Server-side validation
* No direct anonymous access to base tables

Use or create:

```text
public_map_shares
```

Optionally add:

```text
share_access_logs
```

for:

* Share
* Access timestamp
* IP address when policy permits
* User agent when policy permits
* Result status

Do not expose sensitive access metadata to the shared recipient.

---

## 17. Required Researcher Routes

Ensure these routes exist and have dedicated functionality:

```text
/research/dashboard

/research/sites
/research/sites/new
/research/sites/:siteId
/research/sites/:siteId/boundaries
/research/sites/:siteId/plots

/research/missions
/research/missions/new
/research/missions/:missionId
/research/missions/:missionId/team
/research/missions/:missionId/resources
/research/missions/:missionId/flights
/research/missions/:missionId/results

/research/analysis/tree-detection
/research/analysis/species-classification
/research/analysis/canopy-height
/research/analysis/age-approximation

/research/confidence-review

/research/validation
/research/validation/new
/research/validation/:validationSessionId

/research/reports
/research/reports/new
/research/reports/:reportId
/research/reports/:reportId/preview
/research/exports

/research/share-links
/research/share-links/new
```

Remove or redirect:

```text
/research/analysis/geospatial-results
```

---

## 18. Required Visualization Components

Create or refactor reusable components equivalent to:

```text
<ResearchDashboardMap />
<SurveySiteWorkspaceMap />
<MissionCoverageMap />
<MissionProgressPipeline />
<FlightProgressSummary />

<TreeDetectionAnalysis />
<SpeciesClassificationAnalysis />
<CanopyHeightAnalysis />
<AgeApproximationAnalysis />

<ConfidenceReviewQueue />
<ConfidenceResultInspector />

<ValidationWorkspace />
<AIObservationLayer />
<GroundTruthLayer />
<ValidationMatchLayer />
<FieldMeasurementForm />

<ReportCreationJourney />
<ReportCompletenessPanel />
<ReportPreview />

<ShareLinkCreationJourney />
<SharedResultPreview />
```

Do not add a separate component when an existing reliable component can be reused.

---

## 19. Supabase Views and RPC Functions

Inspect existing database functions first.

Create secure views or RPC functions when required:

```text
get_researcher_dashboard_summary()
get_researcher_site_map(p_site_id UUID)
get_researcher_mission_workspace(p_mission_id UUID)
get_mission_coverage_geojson(p_mission_id UUID)
get_mission_flight_progress(p_mission_id UUID)

get_tree_detection_analysis(p_mission_id UUID, p_flight_id UUID)
get_species_analysis(p_mission_id UUID, p_flight_id UUID)
get_canopy_height_analysis(p_mission_id UUID, p_flight_id UUID)
get_age_analysis(p_mission_id UUID, p_flight_id UUID)

get_confidence_review_queue(p_mission_id UUID)
get_validation_workspace(p_validation_session_id UUID)
compute_validation_match_errors(p_validation_match_id UUID)

get_report_data_completeness(p_mission_id UUID)
get_shareable_mission_payload(p_share_token TEXT)
```

Every result RPC must include:

```text
site_id
site_name
mission_id
mission_code
mission_title
flight_session_id
flight_code
processing_job_id
model_run_id
model_version_id
version_label
validation_status
```

Do not force the frontend to independently reconstruct these relationships row by row.

---

## 20. Researcher Acceptance Tests

Do not report completion until all of the following pass.

### Navigation

* Dashboard is first.
* Survey items are not duplicated.
* Mission items are grouped together.
* Geospatial Results is removed.
* Multiple sidebar groups remain expanded.
* Only one leaf item is selected.

### Mission journey

* The old journey-based mission form is located and reused.
* Researcher can select a site.
* Researcher can define coverage.
* Researcher can assign personnel.
* Researcher can assign hardware.
* Researcher can plan multiple sorties.
* Review step shows a complete map and summary.
* Creation writes real Supabase records.

### Dashboard

* Shows survey sites.
* Shows mission progress.
* Shows flight status.
* Shows all four AI result families.
* Shows validation progress.
* Shows reports.
* Shows share links.
* Uses real queries.

### Analysis

For each analytical page:

* A mission can be selected.
* A flight can be selected.
* OpenStreetMap renders.
* Site boundary renders.
* Mission coverage renders.
* Flight routes render.
* Relevant AI results render.
* Charts show meaningful summaries.
* Every result links to a mission and flight.
* Detailed table is secondary, not the whole page.

### Confidence review

* Results are grouped by mission and result type.
* Source image and map location are visible.
* AI output and model provenance are visible.
* Researcher can flag a result.
* Researcher can assign validation.
* Status transitions are saved and audited.

### Validation

* Researcher creates a validation session.
* AI observations load from the mission.
* Field measurements can be recorded.
* Ground-truth points render.
* AI and field points can be matched.
* False positives can be recorded.
* False negatives can be recorded.
* Corrections can be recorded.
* Original predictions remain preserved.
* Accuracy metrics can be recomputed.

### Reports

* Researcher can choose a meaningful report type.
* Mission data completeness is shown.
* Maps and charts can be selected.
* Report preview renders actual mission data.
* PDF, CSV, XLSX, GeoJSON, and KML exports create `exported_files` records.

### Share links

* Researcher selects a mission.
* Researcher selects allowed content.
* Recipient preview is shown.
* Expiration is required.
* Link is generated securely.
* Shared route is read-only.
* Link can be revoked.
* Expired and revoked links are denied.
* Access is recorded.

---

## 21. Final Researcher Completion Report

In the final response, include:

### Researcher Navigation Comparison

```text
Previous Item
Problem
Corrected Item
Final Route
```

### Mission Journey Reuse

Report:

* Existing component located
* Files reused
* Files refactored
* Steps retained
* Steps added
* Supabase mutations implemented

### Analysis Visualization Report

For each analysis page, report:

```text
Page
Primary Map Layer
Primary Charts
Mission Relationship
Flight Relationship
Validation Relationship
```

### Validation Workflow Report

Show:

* Session creation
* Field record creation
* Object matching
* False-positive handling
* False-negative handling
* Correction handling
* Metric computation

### Reports and Share Links

Show:

* Implemented report templates
* Export formats
* Shareable scopes
* Expiration behavior
* Revocation behavior
* Recipient permissions

Begin by correcting the Researcher sidebar and locating the old journey-based Create Mission component. Then rebuild the Researcher dashboard, analysis pages, confidence review, validation workspace, report preparation flow, and share-link workflow in that order.
