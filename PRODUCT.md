# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

MangroScan serves environmental researchers, environmental specialists, drone operators, and system administrators. Researchers are the primary operational audience: they plan survey work, connect missions and flights to captured evidence, interpret AI results, coordinate validation, and produce defensible reports. Specialists validate ecological findings, operators execute approved field missions, and administrators manage organizational access, hardware, and AI services.

## Product Purpose

MangroScan is a professional mangrove-monitoring platform that connects drone-based field collection, geospatial survey planning, AI-assisted ecological analysis, ground-truth validation, and reporting. Success means users can move through the complete monitoring chain without losing spatial context, model provenance, original evidence, or role accountability.

## Positioning

MangroScan's defining mechanism is its mission-linked evidence chain: survey site → mission → flight → captured media or sensor data → processing job → model run → AI result → validation → report or export. Maps, scientific interpretation, and preserved provenance are integral to the workflow rather than separate utilities.

## Operating Context

- Researchers work across survey-site preparation, boundary and plot definition, mission planning, flight monitoring, analysis, confidence review, validation, and reporting.
- Drone operators use mission and flight workspaces during field preparation and execution.
- Environmental specialists review and validate mission-scoped ecological evidence.
- System administrators manage tenants, users, permissions, hardware, AI services, processing jobs, and audit records.
- The interface must remain usable on large desktops, typical laptops, tablets, and narrow mobile-width browsers, including field conditions where clear contrast and large controls matter.

## Capabilities and Constraints

- The existing React application is integrated with a Laravel API. Endpoint URLs, HTTP methods, payloads, response parsing, query behavior, authentication, authorization, permissions, route semantics, lifecycle rules, and environment configuration must remain unchanged during the redesign.
- Do not reconnect application behavior to Supabase and do not introduce fake production data or substitute static UI for functioning API-backed components.
- Use existing role and permission checks; inaccessible or unavailable features must remain unavailable and must not call unsupported endpoints.
- Geospatial data preserves PostGIS SRID 4326 and existing map events, drawing logic, coordinates, GeoJSON behavior, and API behavior.
- Every AI result remains linked to a mission and flight. Validation preserves original predictions and geometry while recording corrections as separate evidence.
- Captured media, uploads, processing, validation, reports, and exports continue using the existing workflows and storage behavior.
- Collection pages may gain presentation-only list/grid switching where useful. Both views must use the same query result and preserve filters, search, pagination, records, and actions.

## Brand Commitments

- Preserve the MangroScan name, existing logo assets, and its environmental, scientific, calm, reliable, data-oriented character.
- Current-state screenshots are defect evidence, not visual authority.
- The final supplied PNG is a binding design-direction reference for spacing, hierarchy, surface treatment, typography, controls, and polish; it must be adapted to MangroScan rather than copied literally.
- The confirmed build workflow is comp-first: visual compositions are approved before application UI implementation.

## Evidence on Hand

- Product and workflow specifications in `docs/`, especially `docs/RESEARCHER_ROLE_SPEC.md` and the Laravel frontend API documentation.
- Current route, component, permission, API-client, and visual implementation under `src/`.
- Existing MangroScan logo assets under `public/logos/`.
- Ten supplied current-state screenshots identifying concrete interface defects.
- One supplied design-inspiration PNG defining the intended level of spacing, hierarchy, surface refinement, control design, and overall finish.
- No fabricated claims, metrics, thumbnails, release dates, or backend capabilities may be introduced.

## Product Principles

1. Keep mission and spatial context visible wherever users interpret ecological data.
2. Preserve provenance from field capture through AI processing, validation, and reporting.
3. Make maps and charts primary when they communicate operational or scientific meaning better than tables.
4. Keep role-specific work coherent while sharing one recognizable MangroScan system.
5. Improve presentation without changing working behavior or inventing unavailable capability.

## Accessibility & Inclusion

Interactive controls require clear boundaries, visible keyboard focus, meaningful labels, semantic states, keyboard operation, sufficient contrast, and practical touch targets. Visual depth or soft-neumorphic treatment must never reduce readability or make interactive boundaries ambiguous.
