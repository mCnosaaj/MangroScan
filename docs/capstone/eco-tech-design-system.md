---
name: Eco-Tech Monitoring System
colors:
  surface: '#f8f9fa'
  surface-dim: '#d9dadb'
  surface-bright: '#f8f9fa'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f3f4f5'
  surface-container: '#edeeef'
  surface-container-high: '#e7e8e9'
  surface-container-highest: '#e1e3e4'
  on-surface: '#191c1d'
  on-surface-variant: '#414844'
  inverse-surface: '#2e3132'
  inverse-on-surface: '#f0f1f2'
  outline: '#717973'
  outline-variant: '#c1c8c2'
  surface-tint: '#3f6653'
  primary: '#012d1d'
  on-primary: '#ffffff'
  primary-container: '#1b4332'
  on-primary-container: '#86af99'
  inverse-primary: '#a5d0b9'
  secondary: '#2c694e'
  on-secondary: '#ffffff'
  secondary-container: '#aeeecb'
  on-secondary-container: '#316e52'
  tertiary: '#002b35'
  on-tertiary: '#ffffff'
  tertiary-container: '#004251'
  on-tertiary-container: '#07b5d9'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#c1ecd4'
  primary-fixed-dim: '#a5d0b9'
  on-primary-fixed: '#002114'
  on-primary-fixed-variant: '#274e3d'
  secondary-fixed: '#b1f0ce'
  secondary-fixed-dim: '#95d4b3'
  on-secondary-fixed: '#002114'
  on-secondary-fixed-variant: '#0e5138'
  tertiary-fixed: '#b3ebff'
  tertiary-fixed-dim: '#4cd6fb'
  on-tertiary-fixed: '#001f27'
  on-tertiary-fixed-variant: '#004e5f'
  background: '#f8f9fa'
  on-background: '#191c1d'
  surface-variant: '#e1e3e4'
typography:
  display-lg:
    fontFamily: Hanken Grotesk
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: 0
  headline-lg:
    fontFamily: Hanken Grotesk
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
  headline-sm:
    fontFamily: Hanken Grotesk
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-caps:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0
  data-mono:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 4px
  container-padding: 24px
  gutter: 16px
  sidebar-width: 280px
  panel-gap: 12px
---

## Brand & Style
The design system is engineered for high-precision environmental intelligence. It bridges the gap between raw scientific data and actionable ecological insights. The brand personality is **authoritative, analytical, and resilient**, reflecting the rugged nature of drone fieldwork and the sophistication of AI-driven mangrove mapping.

The visual style follows an **Eco-Tech Minimalism** approach. It utilizes a highly structured grid to manage dense information—such as biomass density, species classification, and 3D canopy height—without overwhelming the operator. The aesthetic is clean and professional, using subtle glassmorphism for floating map overlays to maintain spatial context while displaying data telemetry.

## Colors
The palette is rooted in the "Deep Forest" and "Mangrove Green" spectrum to maintain a thematic link to the subject matter, while "Tech Blue" is reserved strictly for interactive data overlays, drone paths, and active UI states.

- **Primary (Deep Forest):** Used for primary navigation, high-level headers, and deep-tier classification.
- **Secondary (Vibrant Mangrove):** Used for success states, healthy vegetation indicators, and primary action buttons.
- **Tertiary (Tech Blue):** Dedicated to GPS coordinates, sensor telemetry, and 3D mapping controls.
- **Surface Strategy:** In light mode, use very light greys to prevent screen glare. In dark mode, utilize a charcoal base with moss-colored accents to reduce eye strain during prolonged monitoring sessions.

## Typography
Typography prioritizes legibility under varying field conditions. 

- **Hanken Grotesk** provides a modern, structured feel for headings, conveying technical precision.
- **Inter** is the workhorse for all body copy and UI elements, chosen for its neutral tone and exceptional readability at small sizes.
- **JetBrains Mono** is introduced specifically for data tables, GPS coordinates, and sensor readouts. The monospaced nature ensures that fluctuating numerical values (like altitude or coordinates) do not cause horizontal layout shifts.

## Layout & Spacing
The system uses a **Fixed-Fluid Hybrid Grid**. A fixed 280px sidebar contains primary navigation and drone telemetry, while the main viewport is a fluid 12-column grid that hosts the 3D map or data dashboard.

- **Rhythm:** An 8px base unit is used for general layout, with a 4px sub-grid for dense data component internal spacing.
- **Density:** High information density is required. Gutters are kept at a tight 16px to maximize data real estate while using generous outer margins (24px) to frame the interface.
- **Responsiveness:** On tablets, the sidebar collapses into a drawer. On mobile, the map takes priority with data panels becoming bottom-sheet overlays.

## Elevation & Depth
Depth is used functionally to separate the "Map Layer" from the "Interface Layer."

1.  **The Base Layer:** The map or 3D point cloud.
2.  **The Interface Layer:** Glassmorphic panels with a 12px backdrop blur and 40% white (light mode) or 20% grey (dark mode) opacity. 
3.  **The Interaction Layer:** Subdued shadows (0px 4px 20px rgba(0,0,0,0.08)) are used only for active modals or dropdowns to indicate they are "floating" above the operational dashboard.

Avoid heavy shadows; use 1px solid borders in a neutral-low-contrast color (#E2E8F0) to define panel boundaries.

## Shapes
The shape language is **Technical and Sharp**. A "Soft" rounding level (0.25rem / 4px) is applied to buttons and panels to prevent the UI from feeling aggressive while maintaining a precise, engineered look. 

- **Data Nodes:** Use 0px (Sharp) corners for line chart markers and histogram bars to emphasize mathematical accuracy.
- **Drone Controls:** Circular buttons (Pill) are used only for the most critical actions (e.g., "Return to Home" or "Emergency Land") to differentiate them from analytical tools.

## Components
- **Buttons:** Primary buttons use a solid Mangrove Green background. Secondary buttons use a "Ghost" style with Tech Blue outlines.
- **Data Cards:** Integrated cards for "Biomass Index" or "Species Count" should feature a small sparkline at the bottom and monospaced primary values.
- **Status Chips:** Small, semi-transparent badges indicating drone connectivity, battery health, and GPS lock status.
- **Input Fields:** Precise, low-height inputs with a monospaced font for coordinate entry. Focus states use a 2px Tech Blue glow.
- **Map Tools:** A vertical stack of square, glassmorphic icon buttons for zoom, layer toggle, and 3D rotation, located on the right side of the viewport.
- **Classification Legend:** A persistent, collapsible bottom-left panel using distinct color swatches for different mangrove species (Rhizophora, Avicennia, etc.).
