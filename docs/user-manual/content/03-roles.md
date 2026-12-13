# 3. Roles and responsibilities

## Standard grants

The matrix reflects the default Laravel roles in the documented revision. Custom permissions, assignment, tenant membership and record state can further restrict an operation. The presence of a page does not grant permission to perform every action on it.

| Operation | Administrator | Researcher | Environmental Specialist | Drone Operator |
|---|---|---|---|---|
| Review organization and user access requests | Manage | Request access | Request access | Request access |
| Manage roles and permission assignments | Manage | — | — | — |
| Survey sites | Manage sites | Manage sites, boundaries and plots | Read within scope | Read within scope |
| Plan missions, teams and flights | Permission dependent | Create and manage within scope | Review | View assignments |
| Approve or reject a planned mission | Permission dependent | Submit plan | Approve or reject | — |
| Record flight and checklist progress | Granted operators only | Permitted within scope | Read | Assigned flights |
| Upload capture files | Permission dependent | Review or manage recorded assets within scope | Quality review | Upload when eligible |
| Configure AI services and model registry | Manage | Read allowed model information | Read allowed model information | — |
| Manage processing jobs | Additional grant where configured | Review results | Manage within scope | — |
| Review AI results and maps | Permission dependent | Review | Review | Linked operational context |
| Validate and recompute accuracy | Permission dependent | Read | Conduct and complete | — |
| Manage species reference | Permission dependent | Read | Manage | — |
| Generate reports and download exports | Permission dependent | Generate and download | Generate, approve and download | — |
| Create or revoke public mission links | Permission dependent | Manage | — | — |

{{diagram:roles}}

For access problems, identify the action and the record involved. Ask the administrator to check the effective permission, organization, assignment and record status. The source inventory lists route-level gates separately from these action-level grants.
