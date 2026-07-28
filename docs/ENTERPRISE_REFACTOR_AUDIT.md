# Enterprise refactor inventory

The requested `Capstone Code-Blooded.md` was not present. The role matrix, existing services/types, and checked-in SQL were used as the available authorities.

| Existing feature | Existing route | Action | Canonical route | Permission |
|---|---|---|---|---|
| Dashboard | `/` | Refactor/shared | `/research/dashboard`, `/environment/dashboard` | `dashboard.analytics.read` |
| Survey sites | `/survey-sites` | Keep/re-route | `/research/sites` | `survey_sites.read` |
| Missions | `/missions` | Keep/re-route | `/research/missions` | `missions.read` |
| Flight sessions | `/flight-sessions` | Merge into missions | `/research/missions/:missionId/flights` | `flight_sessions.read` |
| Tree observations | `/tree-observations` | Refactor as confidence review | role `/confidence` | `confidence_results.read` |
| Field validation | `/field-validation` | Shared/scoped | role `/validation` | `validation_sessions.read` |
| Reports/exports | `/reports-exports` | Shared | role `/reports` | `reports.read` |
| Species/growth settings | `/settings` | Specialist only | `/environment/species` | `species_reference.read` |
| Hardware | `/hardware` | Administrator only | `/admin/hardware/*` | hardware permissions |
| Users/roles | `/users-roles` | Split route ownership, reuse screen | `/admin/users`, `/admin/access/*` | users/roles/permissions |
| AI dataset/annotation | multiple | Hide unrelated annotation UI; reuse model view temporarily | `/admin/ai-models` | `ai_models.read` |
| Audit | `/audit-logs` | Administrator only | `/admin/audit-logs` | `audit_logs.read` |
| Captured-data upload | `/captured-data` | Remove from business navigation/routes | — | — |
| Height/age standalone | `/height-age` | Merge into analytics/confidence | — | — |
| Geospatial map standalone | `/geospatial-map` | Merge into dashboards/sites | — | — |

Database services for removed standalone pages remain only where required by dashboards, reports, validation, or backend processing.
