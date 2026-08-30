# Role, RBAC, forms, and data workflow stabilization audit

Audit date: 2026-08-25

Authority order: `docs/FRONTEND_API_MANUAL.md`, current frontend behavior, Laravel effective permissions, frontend architecture, `DESIGN.md` / `PRODUCT.md`, then the stabilization brief.

This audit maps the brief's definitions of done to current repository evidence. A passing isolated browser fixture is not treated as live-Laravel integration proof, and a safe disabled state is not treated as a completed permission editor.

## Requirement evidence

| Requirement | Current evidence | Result |
| --- | --- | --- |
| Administrator dashboard and first/unique navigation item | `/admin/dashboard`, canonical navigation filtering, AISVC-01 administration snapshot, `test:role-routing`, and `test:role-ui-browser` | Proven |
| Researcher and Specialist default dashboards | Central `resolveDefaultRoute`, DASH-01 role dashboard, Dashboard-first navigation, browser route assertions | Proven |
| No login endpoint probing or duplicate identity fan-out | Login response supplies effective access; AUTH-02 is reserved for restoration; request coalescing and the browser API allowlist reject unexpected calls | Proven in isolated production build; live identities unavailable |
| Specialist mission context | Permission-aware MSN-01 composition no longer couples SITE-01; list/detail routes and read-oriented controls are covered | Proven in isolated production build |
| Role-permission editor | RBAC-01 exposes metadata only; RBAC-02 exposes the catalog; RBAC-04 replaces the complete set. The UI blocks replacement because current assignments cannot be read | Not complete — backend read contract required |
| Input focus | Shared modal focus lifecycle no longer restarts on each controlled value change; real Chrome regression covers typing, editing, Tab, Escape, and focus restoration in two forms | Proven |
| Dataset and annotation workflow | DATASET-01..03 and ANN-01..04 adapters, routes, navigation, loading/empty/error states, mutation UI, contract tests, and production-build browser lifecycle | Proven |
| Rich-text suitability | Long-form audit finds only plaintext strings and ANN-03 structured JSON. The brief explicitly requires retaining a compatible textarea when format semantics are ambiguous | Contract-constrained — no safe rich-text field currently exists |
| Impeccable consistency | Existing design system preserved; bounded audit recorded; raw telemetry stacks consolidated; current detector has advisory findings only | Proven for modified scope |
| Final browser QA | Isolated production-build role, validation, data lifecycle, focus, desktop, and 390px checks pass | Partial — live Laravel login is externally blocked |

## Endpoint and request sequence evidence

- Fresh login: `POST /auth/login` returns bearer token, roles, and effective permissions.
- Administrator landing: `GET /admin/ai-services` only when `ai_services.manage` is effective.
- Researcher and Specialist landing: `GET /dashboard/overview` with no role-probing requests.
- Specialist mission directory: `GET /missions`; `GET /sites` is not sent without `sites.read`.
- Specialist validation read flow: `GET /validation/scopes`, `GET /validation-sessions`, and `GET /validation-sessions/{id}`.
- Training data: `GET/POST /training-datasets` and `POST /training-datasets/{id}/items`.
- Annotation: `GET/POST /annotation/projects`, `PUT /annotation/items/{id}/objects`, and `POST /annotation/projects/{id}/exports`.

The production-build browser harness checks every protected resource request carries the token returned for the signed-in test identity and fails any unexpected API request.

## Remaining contract and environment blockers

### RBAC assignment read contract

Required evidence is the server-confirmed permission IDs or codes currently assigned to a selected role. Neither RBAC-01 nor RBAC-02 supplies it. Until Laravel adds that read truth, the frontend cannot safely preload checks, compute added/removed/unchanged sets, submit a deliberate full replacement through RBAC-04, or read the assignment back after saving.

### Rich-text persistence contract

No current manual entry authorizes HTML, Markdown, or a versioned rich-document format. Adding a WYSIWYG would silently change persistence semantics and could not satisfy reopen/display/sanitation acceptance criteria. `docs/LONG_FORM_EDITOR_AUDIT.md` records the exact backend contract needed before adoption.

### Live authenticated browser identities

The configured Laravel API rejects the documented seed credentials with HTTP 401. Valid Administrator, Researcher, and Environmental Specialist identities—or matching `UX_*` environment values—are required for live screenshots, console/network inspection, and end-to-end server authorization evidence. The test-only network fixtures never ship in production and do not replace this requirement.
