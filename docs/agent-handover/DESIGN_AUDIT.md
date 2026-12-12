# Interface design audit

The Web login set the reference with forest-green actions, Inter, the MangroScan wordmark, and the existing coastal image. Operational pages use quieter surfaces, concise labels, visible focus, context-specific actions and a clear selected record. The Web and Expo implementations retain their own shared components and use the same palette.

| Workflow | Observed baseline | Implemented change |
| --- | --- | --- |
| Web access | Registration pushed fields below the first mobile screen. Sign-in advertised unsupported activity numbers. | Clear authentication, staged applications, review and status, and shared input and action styling. |
| Membership | Organization selection depended on internal context, and the approval path needed usable search and role checks. | Search by public identifiers, keyboard selection, eligibility filtering and authorized review. |
| Survey planning | Boundaries and plots competed for attention. Polygon confirmation and invalid shape recovery were unclear. | Guided drawing and editing, area, site-center and boundary-versus-plot labels, with persisted PostGIS validation. |
| Missions | The same flight controls appeared for both modes. | Manual coverage and a separate ordered autonomous planner, with route restoration on switching mode and editing. |
| E57 | The viewer competed with metadata and controls. | Full-bleed visualization area, compact scan navigation, full screen and structured tree inspection. |
| Drone operation | Readiness and lifecycle controls were spread across screens. Expo asked for the post-flight record before completion. | Assigned flight, readiness, takeoff and landing confirmations, post-flight checklist and capture upload in order. |
| Specialist validation | The selected evidence and decision controls followed a map and a full ground-truth form. | Searchable queue and one-tree review with original and accepted values, field and map disclosures, and completion confirmation. |

`charles-unslop` supported sign-in, registration, E57, Expo and specialist review. `charles-design-laws` supported hierarchy and grouping in mission and operator workflows. Verification uses the existing browser scripts and Playwright Core with local Chrome. Captures are in the OS temporary directory `mangroscan-ui-refinement/before` and `mangroscan-ui-refinement/after`. Fixture users and data are used in browser workflow captures.
