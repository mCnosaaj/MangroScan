---
name: MangroScan
description: A calm, mission-linked observation deck for spatial mangrove evidence and operational decisions
colors:
  deep-estuary: "#123D36"
  deep-estuary-hover: "#0d312b"
  evidence-wash: "#EFF6E9"
  evidence-green: "#347f30"
  fresh-lime: "#8AE45E"
  coastal-fog: "#F9FAFA"
  salt-white: "#ffffff"
  tidal-wash: "#EFF4E9"
  fog-muted: "#F4F7F5"
  charcoal: "#17231f"
  charcoal-muted: "#596660"
  charcoal-subtle: "#74817b"
  cool-rule: "#E1E6E3"
  cool-rule-strong: "#B9C6C0"
  success: "#16803c"
  warning: "#b85f05"
  error: "#c62929"
  information: "#245fd2"
typography:
  display:
    fontFamily: "Inter Variable, Inter, Segoe UI Variable Text, Segoe UI, Aptos, system-ui, sans-serif"
    fontSize: "clamp(24px, 2.2vw, 30px)"
    fontWeight: 720
    lineHeight: 1.15
    letterSpacing: "-0.028em"
  headline:
    fontFamily: "Inter Variable, Inter, Segoe UI Variable Text, Segoe UI, Aptos, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Inter Variable, Inter, Segoe UI Variable Text, Segoe UI, Aptos, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Inter Variable, Inter, Segoe UI Variable Text, Segoe UI, Aptos, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "-0.005em"
  label:
    fontFamily: "Inter Variable, Inter, Segoe UI Variable Text, Segoe UI, Aptos, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 650
    lineHeight: 1.4
    letterSpacing: "normal"
rounded:
  sm: "7px"
  md: "10px"
  lg: "12px"
  xl: "16px"
  control: "9px"
  panel: "11px"
  pill: "999px"
spacing:
  1: "4px"
  2: "8px"
  3: "12px"
  4: "16px"
  5: "20px"
  6: "24px"
  7: "28px"
  8: "32px"
  10: "40px"
  12: "48px"
components:
  button-primary:
    backgroundColor: "{colors.deep-estuary}"
    textColor: "{colors.salt-white}"
    rounded: "{rounded.control}"
    padding: "0 15px"
    height: "42px"
  button-primary-hover:
    backgroundColor: "{colors.deep-estuary-hover}"
  button-secondary:
    backgroundColor: "{colors.salt-white}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.control}"
    padding: "0 15px"
    height: "42px"
  field:
    backgroundColor: "{colors.salt-white}"
    textColor: "{colors.charcoal}"
    rounded: "8px"
    padding: "10px 12px"
    height: "44px"
  panel:
    backgroundColor: "{colors.salt-white}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.panel}"
    padding: "22px"
  view-toggle:
    backgroundColor: "{colors.fog-muted}"
    textColor: "{colors.charcoal-muted}"
    rounded: "{rounded.md}"
    padding: "3px"
  navigation-active:
    backgroundColor: "{colors.evidence-wash}"
    textColor: "{colors.deep-estuary}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "42px"
  status-badge-completed:
    backgroundColor: "{colors.evidence-wash}"
    textColor: "{colors.evidence-green}"
    rounded: "{rounded.pill}"
    padding: "5px 9px"
    height: "23px"
  mission-journey:
    backgroundColor: "{colors.salt-white}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.lg}"
    padding: "15px 18px"
  loading-state:
    backgroundColor: "{colors.salt-white}"
    textColor: "{colors.charcoal-muted}"
    rounded: "{rounded.lg}"
    padding: "20px"
    height: "150px"
  mission-observation-surface:
    backgroundColor: "{colors.salt-white}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.xl}"
    padding: "14px"
---

# Design System: MangroScan

## Overview

**Creative North Star: "The Estuary Observation Deck"**

MangroScan is a mission observation deck where spatial evidence and operational state share one scan path. Coastal Fog grounds Salt White, powder-coated panels; Deep Estuary controls and Charcoal type make the system feel calm, evidence-led, compact, and field-research precise rather than like a generic administration dashboard.

Researchers retain site, mission, flight, capture, processing, result, and validation context while they inspect the map, resolve active work, and move evidence forward. The interface is refined and instrument-like: clear boundaries, quiet hierarchy, rare evidence signals, and operational density without ornamental card grids.

**Key Characteristics:**

- Spatial evidence and mission state remain visible in one continuous reading path.
- Maps and charts lead when location or quantity carries meaning; tables remain secondary record-management views.
- Salt-white surfaces sit on coastal fog with thin cool rules and restrained ambient lift.
- Deep-estuary controls carry authority while fresh lime appears only for current, focused, or evidential moments.
- Responsive reflow preserves mission context, touch clarity, and legibility from desktop to field-width browsers.

**The One Scan Path Rule.** Site, mission, flight, capture, processing, result, and validation context must read as one evidence journey, never as disconnected dashboard modules.

## Colors

The palette is coastal and functional: Deep Estuary establishes control and hierarchy, Coastal Fog and Salt White separate the ground from working surfaces, Charcoal carries information, and Cool Rules organize dense evidence without visual noise.

### Primary

- **Deep Estuary** (deep-estuary): primary actions, active navigation, important workspace headings, and trusted operational emphasis.
- **Deep Estuary Pressed** (deep-estuary-hover): hover and pressed treatment for high-emphasis controls.
- **Evidence Wash** (evidence-wash): selected rows, active navigation wells, and low-chroma evidence context.
- **Evidence Green** (evidence-green): confirmed environmental states and supporting ecological emphasis.

### Secondary

- **Verified Current** (success): successful workflow state and all-clear feedback.
- **Field Caution** (warning): pending attention, uncertainty, and recoverable exceptions.
- **Critical Marker** (error): failed, rejected, blocked, or destructive states.
- **Survey Information** (information): neutral operational information that is neither success nor warning.

### Tertiary

- **Fresh Lime** (fresh-lime): the rare current-stage, focus, evidence-progress, or proof signal. It is not a general button, card, or background fill.

### Neutral

- **Coastal Fog** (coastal-fog): application ground.
- **Salt White** (salt-white): primary panels, controls, and data surfaces.
- **Tidal Wash** (tidal-wash): secondary contextual surface.
- **Fog Muted** (fog-muted): recessed controls, quiet wells, skeletons, and passive rows.
- **Charcoal** (charcoal): headings, values, and primary reading text.
- **Muted Charcoal** (charcoal-muted): descriptions, labels, and secondary metadata.
- **Subtle Charcoal** (charcoal-subtle): inactive journey stages and tertiary annotations.
- **Cool Rule** (cool-rule): default one-pixel structural border and divider.
- **Strong Cool Rule** (cool-rule-strong): control boundaries and emphasized separation.

**The Lime Rarity Rule.** Fresh Lime appears only where evidence is current, focused, progressing, or proven; its rarity is the signal.

**The Semantic State Rule.** Success, warning, error, and information colors communicate domain state and must not become decorative page accents.

## Typography

**Display Font:** Inter Variable with Inter, Segoe UI, Aptos, and system sans-serif fallbacks. The variable font is self-hosted through @fontsource-variable/inter.

**Body Font:** Inter Variable with the same fallback stack.

**Telemetry Font:** The system monospace stack for coordinates, checksums, technical identifiers, and map attribution.

**Character:** Compact, neutral, and highly legible. Weight and spacing create hierarchy without oversized display type, while tabular numerals stabilize live readings and scientific values.

### Hierarchy

- **Display** (720 weight, clamp from 24px to 30px, 1.15 line-height): context-rich page titles.
- **Headline** (650 weight, 18px, 1.2 line-height): major panels and workspace regions.
- **Title** (650 weight, 15px, 1.3 line-height): cards, dialogs, and record titles.
- **Body** (400 weight, 14px, 1.55 line-height): operational descriptions and supporting prose, generally held near 72–74 characters per line.
- **Label** (650 weight, 11px, 1.4 line-height): quiet metadata, journey states, and table labels; sentence case is preferred over dashboard-style all caps.

**The Field Readout Rule.** Coordinates, timestamps, confidence values, counts, and coverage figures use tabular numerals; coordinates and technical identifiers use the monospace stack.

**The Quiet Label Rule.** Labels establish hierarchy through weight and placement, not loud green uppercase treatment.

## Layout

The desktop shell uses a slim 224px grouped navigation rail and a 68px utility bar. Content sits in a centered workspace up to 1600px wide, with a compact 26px by 28px page inset and 20px vertical rhythm. The context header places the primary action at the right edge without competing with the title.

The signature mission workspace places a horizontal seven-stage journey instrument above a dominant evidence surface. Its observation deck uses a fluid main column and a narrow 292px readings-and-exceptions rail with a 14px gap; the map is held at 445px on full-width desktop. Mission-flight records begin below the dominant surface rather than displacing it.

Observed responsive thresholds are purposeful rather than device-branded: at 1180px dense grids compact; at 1080px the mission map and readings rail stack; at 900px the rail becomes a drawer; at 820px the mission journey reflows to two columns; at 620–640px header actions and compact shell controls reflow; and at 560px layer controls wrap while mission-flight rows become labeled cards. Mobile retains the two-column mission journey before the lower evidence regions collapse to one column.

**The Context Before Density Rule.** The header and mission journey establish where the user is before any record grid or table asks for attention.

**The Map Before Ledger Rule.** Maps and charts are primary when spatial or quantitative evidence benefits from them; tables are secondary tools for record management, comparison, and follow-through.

## Elevation & Depth

Depth is restrained and ambient. Salt-white surfaces are defined first by one-pixel cool borders; low shadows add material separation without making every panel float. Small surfaces use the low ambient lift (0 2px 5px rgba(18, 61, 54, 0.035), plus a subtle white inset), ordinary overlays use the medium ambient lift (0 10px 28px -18px rgba(18, 61, 54, 0.25), plus a subtle white inset), and menus or dialogs may use the large lift (0 24px 58px -26px rgba(18, 61, 54, 0.34)).

### Shadow Vocabulary

- **Ambient Low** (0 2px 5px rgba(18, 61, 54, 0.035), 0 1px 1px rgba(255, 255, 255, 0.88) inset): resting panels and compact evidence surfaces.
- **Ambient Medium** (0 10px 28px -18px rgba(18, 61, 54, 0.25), 0 1px 1px rgba(255, 255, 255, 0.92) inset): interactive surfaces and ordinary overlays.
- **Ambient Large** (0 24px 58px -26px rgba(18, 61, 54, 0.34)): menus, popovers, and dialogs.

Motion is equally restrained: quick state transitions use 140ms, ordinary transitions use 200ms, and the evidence surface may enter once over 420ms with a five-pixel rise. All nonessential motion is removed or slowed safely under prefers-reduced-motion.

**The Bordered by Default Rule.** A thin structural border establishes a surface; shadow is a supporting material cue, never the primary separator.

**The Still Evidence Rule.** Motion may clarify entry, focus, or state change but must never animate layout reflow or distract from evidence review.

## Shapes

The form language is compact and instrument-like. Reusable radii progress from 7px for small details through 10px and 12px for controls and containers to 16px for dominant observation surfaces. Buttons settle at 9px, standard panels at 11px, journey markers remain circular, and status pills use a fully rounded capsule only where a compact semantic label benefits from it.

Borders stay thin and cool. Avoid inflated soft-neumorphic silhouettes, excessive capsules, and unrelated corner treatments; the consistent shallow curve should feel powder-coated and precise.

**The Instrument Radius Rule.** Use shallow rounded rectangles for working controls and panels; reserve circles and full pills for markers, avatars, and compact state labels.

## Components

### Buttons

- **Shape:** Compact rounded rectangle (9px radius) with a 42px control height, 15px horizontal padding, 13px type, and 620 weight.
- **Primary:** Deep Estuary background with Salt White text and a restrained inset/ambient control shadow.
- **Secondary / Outline:** Salt White or lightly translucent surface, Charcoal text, and a visible Cool Rule boundary.
- **Hover / Focus / Active:** Hover darkens or reveals the recessed Fog Muted surface, focus uses the shared high-contrast ring, and active feedback moves by only one pixel.
- **Danger:** Critical Marker is reserved for destructive confirmation such as mission rejection.

### Page Header

The page header is a quiet context strip rather than a hero card. It holds an eyebrow, a compact title, a concise description, and permission-aware primary actions aligned to the reading edge; on narrow screens actions expand beneath the copy.

### Inputs / Fields

- **Style:** Salt White, a strong cool one-pixel rule, 8px radius, 44px minimum height, and 10px by 12px internal padding.
- **Focus:** Border emphasis plus the shared focus ring; focus must remain visible in both themes.
- **Disabled / Error:** Disabled controls retain clear boundaries and readable muted text; errors use semantic error surfaces and borders without relying on color alone.

### Navigation

The desktop rail groups role-filtered destinations into compact 42px rows. Default items use Muted Charcoal; hover reveals Fog Muted; active items enter an Evidence Wash recess with Deep Estuary text. Below 900px the rail becomes a dismissible drawer with Escape and scrim behavior preserved.

### View Toggle

The list/grid switch is a recessed segmented instrument: Fog Muted shell, 10px outer radius, 3px inset, and 34px segments. The selected segment becomes Salt White with a thin rule and very small ambient lift; both buttons expose aria-pressed state.

### Status Badges

Status badges are compact semantic capsules with an approximately 23px minimum height and 9px label text. Their soft surface and text color map to actual workflow state; they do not stand in for actions.

### Panels and Observation Deck

Standard panels use Salt White, a one-pixel Cool Rule, an 11px radius, and restrained ambient lift. The Mission Journey Deck is the signature composition: a seven-stage instrument, a dominant map surface, and a narrow readings rail for coverage, evidence counts, and exceptions. Fresh Lime identifies only the current stage or evidence progress.

### Loading State

Loading surfaces preserve the eventual panel footprint with a labeled spinner and short skeleton rows. Motion is disabled under prefers-reduced-motion, while aria-live and role=status announce progress without interrupting the user.

### Responsive Flight Records

Desktop mission-flight evidence remains a secondary table. At 560px and below, each row becomes a Salt White labeled record card; data-label values preserve column meaning when the table header is visually hidden.

### Brand Assets

The asset inventory contains two pre-existing PNGs: public/logos/MangroScan Logo.png and public/logos/MangroScan Drone Logo.png. Their product provenance traces to repository commit 1d5374d; later provenance documentation does not change their origin. Generated compositions under .impeccable/mocks and review captures under .impeccable/review are design-process artifacts, not production brand assets.

**The Mission Linkage Rule.** Every AI result and validation surface must preserve visible mission and flight context, while corrections remain distinguishable from original predictions.

## Do's and Don'ts

### Do:

- **Do** use the self-hosted Inter Variable family through the shared font token.
- **Do** keep maps and charts primary when spatial or quantitative evidence benefits from them, with tables as secondary record-management views.
- **Do** reserve Fresh Lime for current, focused, progressing, or proven evidence.
- **Do** preserve visible site, mission, flight, capture, processing, result, and validation context through the evidence journey.
- **Do** preserve keyboard focus, semantic state, practical touch targets, and prefers-reduced-motion behavior.
- **Do** reflow the mobile mission journey to two columns, wrap map layer controls, and convert mission-flight rows into labeled cards at the observed thresholds.

### Don't:

- **Don't** recreate a generic equal-card admin dashboard or copy the old defect screenshots as visual authority.
- **Don't** use Fresh Lime as a general panel fill, navigation fill, or primary-button color.
- **Don't** make every surface float; thin structural borders and tonal separation carry most depth.
- **Don't** promote tables above maps or charts when evidence is inherently spatial or quantitative.
- **Don't** animate width, grid reflow, or other layout changes; keep motion restrained and reduced-motion safe.
- **Don't** invent logos, evidence imagery, production metrics, or backend capabilities; generated comp and review artifacts remain workflow references only.
