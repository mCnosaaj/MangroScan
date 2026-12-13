# 15. Troubleshooting and frequently asked questions

| Symptom | What to check | Recovery |
|---|---|---|
| Sign-in fails or account remains pending | Account address, activation, membership decision and service availability | Use the password recovery flow or ask an administrator to check your request and status. |
| A link returns Forbidden | Required grant, organization, assignment and record state | Return to your role’s workspace and ask the administrator to verify the action-level grant. |
| Survey site or mission is missing | Site or mission filter and organization context | Clear filters, select the intended organization or ask the mission owner to check assignment. |
| Mission creation or readiness is blocked | Required site, time range, execution mode and resources | Complete the missing fields. Review the waypoint or geometry messages for autonomous plans. |
| Flight or capture upload action is missing | Assigned pilot, flight status and preflight or post-flight result | Open the correct flight and resolve its readiness or checklist state. |
| Image, video or E57 upload fails | File name, format, file limits, connection and flight eligibility | Preserve the original file. Check the receipt, then retry the specific eligible upload. |
| Scientific job stays pending | Processing queue, service availability, input or model profile | Give the administrator the job and file identifiers. Avoid duplicate submissions. |
| Results or polygons are missing | Correct mission, source media, processing outcome and coordinate evidence | Review the original file and job. A local E57 frame or video result may lack geographic placement. |
| Height is missing or is a lower bound | Unavailable ground or canopy endpoint, occlusion or unsuitable scan | Inspect the available scan and uncertainty. Keep lower-bound and complete values distinct. |
| Age is unavailable | Species evidence, applicable growth model, scale, valid measurements or uncertainty interval | Review the status and source. Refer unsuitable inputs or models to the scientist instead of filling a guessed value. |
| Ground-truth list is empty | Session scope and eligible field records | Select the right session or create the authorized field record using actual evidence. |
| Species photograph is absent | Entry, cover assignment and photo permission | Open the profile or ask a species manager to verify its gallery and licensing information. |
| Export or sharing fails | Access, report state and export-job status | Reopen the authorized report, inspect the job and request assistance with the identifier. |
| Mobile tab or device action is unavailable in preview | Browser target or device-specific permission | Use a supported device for the physical workflow. Preserve local files and report the failure. |

When escalating, include role, mission and flight identifiers, time and visible error text. Remove credentials and sensitive coordinates from captures. Do not change database records or bypass authorization to repair an ordinary workflow.
