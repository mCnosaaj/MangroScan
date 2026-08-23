---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/routes/AppRoutes.tsx","src/layouts/MainLayout.tsx","src/components/layout/Header.tsx","src/components/layout/Sidebar.tsx"]
---

## Scope and mode

- Scope: the authenticated MangroScan web application rooted at `src/App.tsx`.
- Mode: Operate. Users must scan state, preserve mission context, and complete evidence-linked work quickly.

## Audience and job

- Researchers plan surveys and missions, follow flights and captures, interpret AI results, validate evidence, and produce reports.
- Specialists, drone operators, and administrators inherit the same shell with role-specific navigation and tasks.
- The primary action stays near the record or evidence it changes; maps and charts lead when they explain the work better than tables.

## Proof and constraints

- Existing Laravel API data, authentication, permissions, routes, queries, uploads, maps, SRID 4326, and provenance behavior remain authoritative.
- Never replace unavailable data with production-looking mock records. Empty, loading, error, unavailable, and permission states remain explicit.
- Existing MangroScan logo assets and authenticated initials/profile data replace generated-comp branding and portrait artifacts.

## Chosen direction

- Estuary Observation Deck with the approved Mission Journey composition at `.impeccable/mocks/estuary-observation-journey.png`.
- First-viewport anatomy: slim grouped rail; quiet utility bar; compact context header and action; mission-stage instrument; dominant map or task surface; narrow readings/exceptions rail; records beginning at the lower edge.
- Visual inventory: coastal-fog ground, salt-white raised panels, deep-estuary controls, fresh-lime evidence accents, charcoal text, thin cool rules, recessed segmented controls, and compact contemporary sans typography.
- Sampled comp anchors: ground `#F9FAFA`, primary control near `#123D36`, panel `#FEFEFE`, rule near `#EAEBED`; prompt anchors remain `#EDF2EE`, `#FFFFFF`, `#153D31`, `#8AE45E`, `#26312D`.

## Memorable moment

- A compact mission-stage instrument makes the evidence chain visible from Site through Validation, highlights the current stage, and stays adjacent to the map and work queue. Static catalogs and settings omit this rail rather than faking a journey.

## Decisions

- Collection pages may offer list/grid presentation over the same API results, filters, pagination, and actions.
- No unresolved visual decisions remain before implementation.
