# 5. Administrator Web application

## Dashboard and system monitoring

Use **Dashboard** for organization, user, system and evidence summaries available to the administrator. Expand **Survey Management**, **AI & Analysis**, **Hardware** or **Access Control** in the sidebar. Workspaces can be hidden when a grant is absent. View **Audit Logs** to trace recorded actor, operation and timestamp. Filter before interpreting a list or exporting information.

{{figure:admin-dashboard}}

## Review organizations and members

1. Open **Organizations** and review organization access requests. Compare the official name and request details with the institution’s intake information.
2. Open the requested record. Approve or reject using the displayed decision controls. Provide an explanatory note where the form requires one.
3. Open **Users** and review requests separately from active accounts. Search by the requester or organization and open the details.
4. Select the approved role and organization as required by the review form. Confirm the decision. Verify the resulting status and advise the requester to follow the activation process.

{{figure:admin-membership}}

Pending organizations and pending membership are separate queues. Changing account status affects subsequent access. Review the audit record after an unexpected result.

## Review and update effective role grants

1. Go to **Access Control → Roles** and open a role.
2. Review existing permissions. Use **Permissions** for definitions and scope.
3. In the role’s permission editor, change only the grants approved for that role. Review additions and removals in the confirmation view.
4. Confirm the change and reopen the role to verify readback. Ask affected users to refresh their session if their navigation still reflects old access.

{{figure:admin-role}}

## Register equipment and calibrations

| Workspace | Procedure | Check after saving |
|---|---|---|
| Hardware → Drones | Open the aircraft list, create a record and enter the name and requested identifiers. Open the saved drone to edit status or inspect associated equipment. | Aircraft identifier, availability and sensor associations match the physical inventory. |
| Hardware → Sensors | Create or open the sensor record. Record the type and identifying details shown by the form. Link the sensor to the applicable aircraft if supported there. | The displayed type distinguishes camera and LiDAR equipment. |
| Hardware → Calibrations | Select the sensor and enter the applicable calibration evidence or reference fields. | The record is attached to the correct sensor and can be found again. |
| Battery and resource controls | Use the available asset controls under the hardware or mission resource workspace. Check identifier and availability before assignment. | The mission has the intended resource rather than a similar asset name. |

## Manage AI services and jobs

Open **AI & Analysis → AI Services & Models**. Review service state, registered models and model versions. Record approved registration details through the available forms. Keep service credentials out of shared files, screen captures and reports. Open **Processing Jobs** if granted to inspect failed or pending jobs. Check inputs and failure evidence before retrying, and avoid submitting duplicate jobs against the same file.

## Survey oversight and governing records

Use **Survey Management** to open sites, boundaries, monitoring plots and missions allowed by your permissions. Review the audit trail after role and account changes. Use account settings and notifications for your own session and messages. Manage system settings only if the deployment exposes the corresponding control.
