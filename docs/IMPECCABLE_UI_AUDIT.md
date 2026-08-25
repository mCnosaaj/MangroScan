# Impeccable UI audit

Audit date: 2026-08-25

Scope: the production React frontend under `src/`, with emphasis on the authenticated Administrator, Researcher, and Environmental Specialist role journeys. This is an audit record, not a claim that every detector advisory should be changed mechanically.

## Evidence

- Impeccable project context and `DESIGN.md` were resolved before the audit.
- The mechanical detector was run over `src/` with project configuration enabled.
- The production-build role browser harness exercises login, role guards, default routes, primary navigation, dashboard evidence, safe RBAC handling, Specialist mission visibility, and a 390 px mobile viewport.
- The report-editor browser harness exercises real Tiptap focus/selection state, Markdown serialization/read-back, the 20,000-character boundary, sanitized read-only output, and editable/read-only composition at 1440 px and 390 px.
- Static navigation and adapter verifiers cover permission filtering, request composition, error states, and endpoint cutover.
- Live authenticated Laravel QA verifies settled dashboard, RBAC, mission, validation, notification, and responsive states against the healthy local API with no console or HTTP errors.

## Mechanical detector result

The initial detector run reported 439 findings: 418 advisory design-system observations and 21 font-family warnings. A bounded typography follow-up replaced the duplicated raw telemetry stacks with the existing `--font-mono` token. The current full scan reports 418 advisory findings and no warning- or error-severity findings.

| Finding family | Count | Interpretation |
| --- | ---: | --- |
| Type-ramp values outside `DESIGN.md` | 267 | Mostly historical literal sizes. Consolidate deliberately; do not bulk-replace without checking hierarchy and dense data surfaces. |
| Radius values outside `DESIGN.md` | 93 | Token drift across legacy and enterprise surfaces. Normalize by component family during bounded UI work. |
| Colors outside `DESIGN.md` | 58 | Includes map/species semantic colors and report-preview values. Some need explicit semantic tokens rather than replacement with a brand color. |
| Font-family warnings | 0 | Resolved through the documented `--font-mono` telemetry token; monospace remains limited to code, identifiers, data, and measurements. |

## Audit scorecard

Scores use a 10-point scale and reflect the checked-in frontend plus executable evidence, not the unavailable live Laravel identities.

| Dimension | Score | Evidence and remaining risk |
| --- | ---: | --- |
| Accessibility | 8 | Role/landmark-based browser assertions, labeled navigation, keyboard-safe shared modal focus, focus restoration, and semantic status/error surfaces are covered. A full screen-reader and contrast pass is still warranted for every legacy route. |
| Performance | 8 | Dashboard request fan-out was removed, authenticated startup requests are permission-aware, and coalescing prevents duplicate role overview calls. Tiptap/ProseMirror and Markdown rendering are isolated in route-loaded vendor chunks; formal per-route runtime budgets are not yet recorded. |
| Responsive behavior | 8 | Specialist dashboard plus editable and read-only report Markdown are checked at 390 px with no horizontal overflow; the live suite verifies desktop, laptop, tablet, and mobile layouts against Laravel. Broader route-by-route mobile coverage remains a future audit opportunity. |
| Theming and design-system consistency | 6.5 | `DESIGN.md`, CSS variables, and the Estuary Observation Deck direction are established. The undocumented monospace stacks are resolved, while substantial advisory type/radius drift remains. |
| Interaction integrity | 8 | Role guards, destructive RBAC safety, read-only Specialist mission controls, API-request allowlists, modal typing, Escape, tabbing, focus restoration, selection-reactive report formatting, Markdown read-back, and unsafe-content suppression are executable. Live backend mutations remain outside the isolated browser harness. |
| Overall | 7.7 | The core role journeys are coherent and defensively integrated in isolated and live Laravel runs. The largest remaining polish debt is design-token consolidation across older surfaces, followed by broader route-by-route accessibility and responsive review. |

## Prioritized follow-up

1. Inventory the most frequent off-ramp font sizes and radii by reusable component, beginning with shared primitives and enterprise surfaces rather than page-specific overrides.
2. Promote intentional map, species, chart, and report-preview colors to named semantic tokens before replacing raw literals.
3. Re-run the detector after each bounded consolidation and verify representative desktop/mobile screens rather than optimizing only for a zero finding count.
4. Keep `npm run test:ux-browser` in release QA with `UX_SEED_PASSWORD` supplied only to the process; never move that credential into browser-visible configuration.
