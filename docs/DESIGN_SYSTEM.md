# MangroScan Design System

MangroScan uses one token-driven interface system for authenticated workspaces,
public pages, forms, maps, reports, and administrative screens. New UI should
reuse the primitives below instead of introducing page-specific control styles.

## Foundations

Design tokens live in `src/styles/variables.css`. They define surfaces, text,
semantic colors, control borders, focus rings, radii, spacing, shadows, and
motion durations for light and dark themes.

Application-wide behavior lives in `src/styles/globals.css` and
`src/styles/enterprise.css`. Native inputs inherit the same visual treatment as
the reusable controls, which keeps legacy and newly migrated forms consistent.

The sign-in page establishes the visual reference. Reuse the MangroScan wordmark,
Inter, forest green actions, cool neutral surfaces, and thin control borders.
Keep the existing aerial mangrove image at the sign-in entry point. In workspaces
and applications, let the form, map, or evidence area take priority. Use one
primary action per independent task and keep secondary actions visually quiet.

## Components

- `Button` / `AppButton`: primary, secondary, outline, ghost, danger, and
  success actions; supports icon, size, disabled, and loading states.
- `AccessPage`: shared wordmark, heading hierarchy and responsive content width
  for sign-in and public applications. The application layout leaves room for
  field groups and review steps.
- `Modal` / `AppModal`: accessible dialog with focus management, Escape close,
  focus restoration, standard header, constrained height, and scrolling body.
- `AppFormField`: label, optional marker, helper text, and validation message.
- `AppInput`, `AppTextarea`, `AppSelect`, `AppDatePicker`: standard controls.
- `AppCheckbox`, `AppRadioGroup`, `AppSwitch`: accessible choice controls.
- `AppFormGrid`: responsive one- to four-column form layout.
- `AppCard`, `AppSection`: consistent card and section containers.
- `PageHeader`: standard title, description, eyebrow, and action placement.
- `TablePagination`: common record-count and paging controls.

## Usage rules

1. Use semantic design tokens; do not add hard-coded production colors for
   controls, text, borders, or focus indicators.
2. Associate every control with a visible label. Put helper or validation text
   beneath the control through `AppFormField`.
3. Use `PageHeader` at the top of operational routes and place primary actions
   in its `actions` slot.
4. Use `Button` for actions. Raw buttons are reserved for semantic tabs,
   interactive cards, map guards, and navigation controls with specialized
   behavior.
5. Wrap record tables in the shared scrolling table surface and use
   `TablePagination` where a result set can grow.
6. Use maps and charts as the primary view when spatial or comparative context
   matters; tables remain the supporting record view.
7. Every Leaflet map must be rendered through `MapPanel`,
   `SpatialWorkspaceMap`, or `GeometryEditorMap`. These owners include the
   required click-to-interact safety guard.
8. Layouts must remain usable at 320 px and must not introduce fixed content
   widths that create page-level horizontal overflow.

## Accessibility and motion

All interactive elements must have visible keyboard focus. Dialogs trap focus,
map guards are keyboard operable, disabled states remain distinguishable, and
validation messages use alert semantics. The global reduced-motion media query
removes nonessential transitions and animations when requested by the user.
