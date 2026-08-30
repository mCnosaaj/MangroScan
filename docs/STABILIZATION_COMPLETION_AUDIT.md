# Role, RBAC, forms, and data workflow stabilization audit

Audit date: 2026-08-25

Authority order: `docs/FRONTEND_API_MANUAL.md`, current frontend behavior, Laravel effective permissions, frontend architecture, `DESIGN.md` / `PRODUCT.md`, then the stabilization brief.

This audit maps the brief's definitions of done to current repository evidence. A passing isolated browser fixture is not treated as live-Laravel integration proof, and a safe disabled state is not treated as a completed permission editor.

## Requirement evidence

| Requirement | Current evidence | Result |
| --- | --- | --- |
| Administrator dashboard and first/unique navigation item | `/admin/dashboard`, canonical navigation filtering, AISVC-01 administration snapshot, `test:role-routing`, and `test:role-ui-browser` | Proven |
| Researcher and Specialist default dashboards | Central `resolveDefaultRoute`, DASH-01 role dashboard, Dashboard-first navigation, browser route assertions | Proven |
| No login endpoint probing or duplicate identity fan-out | Login response supplies effective access; AUTH-02 is reserved for restoration; request coalescing and the browser API allowlist reject unexpected calls | Proven in isolated and live Laravel production builds |
| Specialist mission context | Permission-aware MSN-01 composition no longer couples SITE-01; list/detail routes and read-oriented controls are covered | Proven in isolated production build |
| Role-permission editor | RBAC-05 preloads the complete assignment set; explicit edit/cancel, added/removed/unchanged confirmation, RBAC-04 replacement, and RBAC-05 read-back are covered in the production-build browser journey | Proven in isolated production build |
| Input focus | Shared modal focus lifecycle no longer restarts on each controlled value change; real Chrome regression covers typing, editing, Tab, Escape, and focus restoration in two forms | Proven |
| Dataset and annotation workflow | DATASET-01..03 and ANN-01..04 adapters, routes, navigation, loading/empty/error states, mutation UI, contract tests, and production-build browser lifecycle | Proven |
| Rich-text workflow | Laravel now authorizes Markdown source for only the four RPT-02/RPT-04 prose fields. One shared Tiptap editor, sanitized React Markdown display, exact source limit, persistence/read-back, focus, unsafe-content, and 390px browser checks cover the workflow | Proven in isolated production build |
| Impeccable consistency | Existing design system preserved; bounded audit recorded; raw telemetry stacks consolidated; current detector has advisory findings only | Proven for modified scope |
| Final browser QA | Isolated production-build role, validation, data lifecycle, focus, editor, desktop, and 390px checks pass. The live Laravel run covers 44 completed API responses, eight settled-state screenshots, all required web-role landings, RBAC-05, Specialist missions/validation, and four responsive widths with no console/HTTP/transport failures | Proven |

## Endpoint and request sequence evidence

- Fresh login: `POST /auth/login` returns bearer token, roles, and effective permissions.
- Administrator landing: `GET /admin/ai-services` only when `ai_services.manage` is effective.
- Researcher and Specialist landing: `GET /dashboard/overview` with no role-probing requests.
- Specialist mission directory: `GET /missions`; `GET /sites` is not sent without `sites.read`.
- Specialist validation read flow: `GET /validation/scopes`, `GET /validation-sessions`, and `GET /validation-sessions/{id}`.
- Role administration: `GET /roles/{id}/permissions`, deliberate `PUT /roles/{id}/permissions`, then authoritative `GET` read-back.
- Training data: `GET/POST /training-datasets` and `POST /training-datasets/{id}/items`.
- Annotation: `GET/POST /annotation/projects`, `PUT /annotation/items/{id}/objects`, and `POST /annotation/projects/{id}/exports`.
- Report Markdown: RPT-03 source opens in the editor; RPT-04 receives Markdown strings and its response is reopened as authoritative content. Raw HTML and unsafe link schemes are excluded from display.

The production-build browser harness checks every protected resource request carries the token returned for the signed-in test identity and fails any unexpected API request.

## External contract and environment status

The finalized Markdown and RBAC-05 contracts are integrated. Laravel's read-only
`mangroscan:qa-users:verify` command reports the Administrator, Researcher,
Environmental Specialist, and Drone Operator identities ready with their exact
roles and permissions. `GET /api/v1/health` reports the database, storage, and
queue healthy. The live frontend browser suite passes against that environment;
no external contract or identity blocker remains for this stabilization goal.
