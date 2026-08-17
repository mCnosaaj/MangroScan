---
name: MangroScan
description: Drone-based mangrove monitoring, spatial analytics, and AI conservation system
colors:
  primary: "#176B4D"
  primary-hover: "#12543c"
  primary-soft: "#EAF5EF"
  green: "#2F7D5B"
  green-medium: "#4F9A73"
  cyan: "#0d9488"
  cyan-soft: "#ccfbf1"
  gold: "#d97706"
  gold-soft: "#fef3c7"
  red: "#dc2626"
  red-soft: "#fee2e2"
  blue: "#2563eb"
  blue-soft: "#dbeafe"
  purple: "#7c3aed"
  purple-soft: "#f3e8ff"
  neutral-bg: "#F4F7F5"
  neutral-surface: "#ffffff"
  neutral-surface-secondary: "#EEF6F1"
  neutral-surface-muted: "#F7FAF8"
  neutral-text: "#0f172a"
  neutral-text-muted: "#475569"
  neutral-border: "#D8E7DE"
  neutral-border-strong: "#4F9A73"
typography:
  display:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable Text', 'Segoe UI', Aptos, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 750
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable Text', 'Segoe UI', Aptos, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable Text', 'Segoe UI', Aptos, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable Text', 'Segoe UI', Aptos, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "normal"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable Text', 'Segoe UI', Aptos, system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 750
    lineHeight: 1.4
    letterSpacing: "0.05em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  xl: "18px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.neutral-surface}"
    rounded: "{rounded.sm}"
    padding: "10px 18px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
---

# Design System: MangroScan

## Overview

**Creative North Star: "The Coastal Biosphere Observatory"**

MangroScan is a precision ecological intelligence platform designed for field researchers, drone operators, and conservation authorities monitoring mangrove biomes. The visual system marries dense GIS data visualization and machine learning provenance with the calm, grounded palette of coastal mangrove estuaries.

The interface prioritizes clarity, data integrity, and spatial context. Maps and interactive analytical charts take precedence over flat data tables, while PostGIS coordinate telemetry, bounding polygon geometry, and validation audit trails remain strictly verifiable at every step.

**Key Characteristics:**
- Deep mangrove forest greens paired with natural estuary stone neutrals.
- Strict WCAG AA accessible contrast across daylight field use and dark-mode nighttime flight operations.
- Jitter-free tabular numeric alignment for coordinates, timestamps, and confidence percentages.
- Clean, unadorned cards free of artificial gradients or decorative grids.

## Colors

The color palette reflects coastal mangrove ecosystems with clear semantic status mapping for flight readiness and AI validation workflows.

### Primary
- **Estuary Emerald** (`#176B4D`): Primary action triggers, key active states, verified ground-truth indicators, and active navigation links.
- **Deep Canopy** (`#12543c`): Primary interactive hover state and high-emphasis focus outlines.
- **Tidal Soft** (`#EAF5EF`): Active selection background, pill highlights, and subtle container fills.

### Secondary
- **Coastal Cyan** (`#0d9488`): Active flight sessions, in-progress AI detection jobs, and sensor streams.
- **Amber Sun** (`#d97706`): Validation warnings, pending approval states, and model uncertainty bands.
- **Mangrove Crimson** (`#dc2626`): Critical error alerts, blocked flights, and invalid geometry warnings.
- **Ocean Sapphire** (`#2563eb`): Planned missions, information notices, and active flight paths.
- **Flora Amethyst** (`#7c3aed`): Rescheduled sorties, ground-truth corrections, and species metadata annotations.

### Neutral
- **Estuary Mist** (`#F4F7F5`): Canvas and application background in light mode.
- **Salt Spray White** (`#ffffff`): Card surfaces, panel raised backgrounds, and modal canvases.
- **Tidal Shallows** (`#EEF6F1`): Secondary container surfaces and active selection strips.
- **Deep Silt** (`#0f172a`): High-contrast primary headings, numeric totals, and high-emphasis labels.
- **Mangrove Slate** (`#475569`): Body prose, table cell text, and secondary descriptive copy.
- **Sediment Border** (`#D8E7DE`): Structural card borders, dividers, and table row outlines.

### Named Rules
**The Data Provenance Rule.** Color is never decorative. Every colored accent corresponds directly to a domain status (flight status, validation severity, or AI model state).

## Typography

**Display & Body Font:** Native High-Legibility System Stack (`-apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI", Aptos, system-ui, sans-serif`)
**Monospace Font:** Precision Monospace (`ui-monospace, "Cascadia Code", "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace`)

**Character:** Technical, crisp, and high-density, tuned for long reading sessions and rapid field scanability.

### Hierarchy
- **Display** (750 weight, 26px, line-height 1.2): Page header titles.
- **Headline** (700 weight, 18px, line-height 1.25): Primary panel and workspace section headers (`<h2>`).
- **Title** (650 weight, 15px, line-height 1.3): Sub-cards, modal headings, and item titles (`<h3>`).
- **Body** (400 weight, 13px, line-height 1.55, max-width 72ch): Narrative summaries, audit notes, and descriptions.
- **Label / Kicker** (750 weight, 10px, uppercase, letter-spacing 0.05em): Section kickers, table headers (`<th>`), and metadata tags.

### Named Rules
**The Tabular Telemetry Rule.** All coordinates, confidence ratings, timestamps, and metric counts must use `font-variant-numeric: tabular-nums lining-nums` to eliminate layout jitter.
**The Botanical Nomenclature Rule.** Species binomial taxonomy names (*Rhizophora apiculata*, *Avicennia marina*) must be rendered in italicized font weight (`font-style: italic; font-weight: 550`).

## Layout

MangroScan employs a fluid CSS Grid and Flexbox spatial layout with strict minimum touch targets for tablet and mobile field workers.

- **App Shell:** Fixed 260px collapsible sidebar with a 64px header and single scrollable viewport container (`max-width: 1660px`).
- **Metric Grids:** Fluid `auto-fit` column grids (`repeat(auto-fit, minmax(180px, 1fr))`) that wrap naturally across tablet and mobile viewports.
- **Touch Target Floor:** All interactive controls (buttons, selects, inputs, switches, pagination triggers) enforce `min-height: 44px; min-width: 44px;`.

## Elevation & Depth

Surfaces rely primarily on tonal layering and crisp 1px borders rather than heavy atmospheric shadows, maintaining legibility under direct outdoor sunlight.

### Shadow Vocabulary
- **Resting Layer** (`border: 1px solid var(--border)`): Default card and panel enclosure.
- **Card Hover** (`box-shadow: 0 10px 15px -3px rgba(23, 107, 77, 0.07)`): Subtle lift on interactive cards and action tiles.
- **Floating Controls** (`box-shadow: 0 12px 34px rgba(6, 61, 43, 0.3)`): Mission FAB and spatial tool drawers.
- **Modal Overlay** (`box-shadow: 0 24px 56px -18px rgba(15, 43, 33, 0.24)`): Dialog overlays and popovers.

## Shapes

- **Base Radius:** 6px (`rounded.sm`) for small tags, status badges, and buttons.
- **Card Radius:** 10px (`rounded.md`) to 14px (`rounded.lg`) for content panels and workflow cards.
- **Status Pills:** 999px fully rounded capsules for state indicators and layer filters.

## Components

### Buttons
- **Shape:** 8px radius, `min-height: 44px`.
- **Primary:** Background `var(--primary)` (`#176B4D`), text `white`, font weight 720, padding `10px 18px`.
- **Secondary:** Background `var(--surface)`, border `1px solid var(--border)`, text `var(--text)`.

### Cards & Panels
- **Container:** Background `var(--surface)`, border `1px solid var(--border)`, border-radius 10px, padding `18px-24px`.
- **Headers:** Crisp `<h2>` titles with 10px uppercase kicker labels.

### Form Inputs
- **Field Height:** `min-height: 44px` with 8px radius and high-contrast border.
- **Focus State:** `outline: 3px solid color-mix(in srgb, var(--cyan) 40%, transparent)` with 2px offset.

### Geospatial Map Canvas
- **Container:** Isolated CSS stacking context (`isolation: isolate; z-index: var(--z-map)`), preventing Leaflet tiles and popups from escaping their viewport boundaries.

## Do's and Don'ts

### Do:
- **Do** use semantic `<h2>` headings for all primary panel and section containers.
- **Do** format all PostGIS coordinates with longitude-first SRID 4326 order and monospace tabular fonts.
- **Do** maintain full light and dark mode token compatibility in all new view components.
- **Do** ensure interactive controls maintain a minimum 44×44px touch footprint.

### Don't:
- **Don't** add artificial background grids, scanlines, or decorative glow borders.
- **Don't** use transition width or grid reflow animations that trigger layout thrashing.
- **Don't** skip heading levels between the page `<h1>` and content containers.
- **Don't** hardcode hex values directly in component JSX; reference CSS custom properties from `variables.css`.
