# 4. Complete mission lifecycle

Follow the example **MSN-TRAIN-01**, a shoreline training survey. The example identifier ties the steps together. Figures from individual regression fixtures and the reference scan may show their own identifiers.

{{diagram:mission}}

## Plan, approve and prepare

1. **Institution representative** submits an organization registration if required. The **Administrator** approves or rejects the request, then reviews the individual join requests and assigns roles.
2. **Administrator** registers aircraft, sensors and applicable calibrations. Confirm the resources are available before associating them with a survey.
3. **Researcher** opens **Survey Planning**, creates or selects the survey site, draws a boundary and defines monitoring plots when the protocol needs them.
4. **Researcher** opens **Create Mission**, selects the site and schedule, and records the objective. Add the team and resources. Create the planned flight and assign a pilot. A manual flight can proceed without waypoints. An autonomous plan records the supported area and flight parameters, with validated waypoints where required.
5. **Environmental Specialist** opens **Mission Approvals**, checks readiness and records the decision. Laravel stores approval separately from the mission status. An approved mission can still display as **Planned** until it starts.

## Execute the flight and preserve the captures

1. **Drone Operator** opens the assigned flight and records the preflight checklist. Resolve failed readiness items before takeoff.
2. Start the mission through the permitted mission action and record takeoff against the assigned flight when ready. A started mission is **In progress**. The flight can display as **Flying**.
3. Acquire the required photographs or video. Record flight completion after landing, then record the post-flight checklist before uploading captures.
4. Use **Upload captures**, associate each file with the correct flight, and check the returned status. Upload an E57 only where the mission has a suitable LiDAR scan and your role has the relevant upload permission.

## Process, review and close

1. **Environmental Specialist** reviews capture quality and initiates supported processing where authorized. The worker links the results to the source, job and model. A completed transport upload and completed scientific processing are separate states.
2. **Researcher or Environmental Specialist** opens the appropriate analysis. Check the source media, model settings, tree evidence, coordinate frame and measurement limitations.
3. **Environmental Specialist** opens or creates a validation session, matches a tree with field evidence, records the decision and checks the recomputed metrics. Complete the session when the required review is done.
4. **Researcher or Environmental Specialist** generates a report or export within their grants. Identify the mission, evidence set and validation status.
5. **Researcher** uses the mission completion action when the mission has started and every flight meets the completion rule. The mission becomes **Completed** and stays accessible in the historical list. Reporting, export and some review can occur after closure when permitted.

{{diagram:swimlane}}

## Mission and flight states

| Record | Trigger | Result or prerequisite |
|---|---|---|
| Mission | Create plan | Planned |
| Mission | Approval decision | Approval recorded. Rejection follows the review service’s terminal decision. |
| Mission | Start after approval | In progress with an actual start time |
| Mission | Finalize after all flights complete | Completed with actual end information |
| Flight | Successful takeoff recording | Flying |
| Flight | Record landing and completion | Completed. Postflight review can still govern upload. |
| Flight | Record abort or failure | Aborted or failed. Record the reason and coordinate the mission’s next disposition. |

{{diagram:states}}

{{diagram:acquisition}}
