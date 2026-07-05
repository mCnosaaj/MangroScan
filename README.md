# MANGROSCAN

## Mangrove Monitoring Dashboard

MANGROSCAN is a capstone-ready environmental monitoring system for planning
drone surveys, visualizing mangrove maps, classifying species, estimating
biomass and carbon, managing field missions, and monitoring aircraft health.

The application is organized as one React and TypeScript project. Historical
screenshots and design references are retained under `docs/`; obsolete static
HTML copies have been replaced by routed React pages.

## Features

- Responsive operations dashboard for desktop, tablet, and mobile
- Interactive map visualization with zoom, recenter, and layer controls
- Mission creation, editing, deletion, filtering, sorting, and persistence
- Species classification summaries, tables, reports, and detail dialogs
- Biomass, carbon, canopy, age, and height analytics with CSV export
- Drone battery, signal, health, and maintenance controls
- Work breakdown structure tracking for capstone delivery
- Global search across pages, missions, and drones
- Notifications, toast feedback, support form, and settings persistence
- Light and dark themes stored with browser `localStorage`

## Tech Stack

- React 19
- TypeScript
- Vite
- React Router
- Lucide React
- Responsive CSS
- Browser `localStorage`
- Playwright Core for local workflow verification

## Folder Structure

```text
MANGROSCAN/
|-- docs/
|   |-- capstone/
|   |-- diagrams/
|   `-- screenshots/
|-- public/
|   |-- icons/
|   |-- images/
|   `-- map-assets/
|-- scripts/
|   `-- verify-app.mjs
|-- src/
|   |-- assets/
|   |   |-- icons/
|   |   |-- images/
|   |   `-- maps/
|   |-- components/
|   |   |-- biomass/
|   |   |-- common/
|   |   |-- dashboard/
|   |   |-- fleet/
|   |   |-- layout/
|   |   |-- missions/
|   |   `-- species/
|   |-- context/
|   |-- data/
|   |   `-- mockData.ts
|   |-- hooks/
|   |-- layouts/
|   |   `-- MainLayout.tsx
|   |-- pages/
|   |   |-- BiomassDataPage.tsx
|   |   |-- DashboardPage.tsx
|   |   |-- FieldMissionsPage.tsx
|   |   |-- FleetManagerPage.tsx
|   |   |-- FrontendWbsPage.tsx
|   |   |-- MapExplorerPage.tsx
|   |   |-- SettingsPage.tsx
|   |   |-- SpeciesAnalysisPage.tsx
|   |   `-- SupportPage.tsx
|   |-- routes/
|   |   `-- AppRoutes.tsx
|   |-- services/
|   |   `-- storageService.ts
|   |-- styles/
|   |   |-- globals.css
|   |   `-- variables.css
|   |-- types/
|   |   `-- index.ts
|   |-- utils/
|   |-- App.tsx
|   `-- main.tsx
|-- .gitignore
|-- index.html
|-- package.json
|-- tsconfig.json
|-- vite.config.ts
`-- README.md
```

## How to Run

From the `MANGROSCAN` project root:

```bash
npm install
npm run dev
```

Open the local URL displayed by Vite, normally
`http://127.0.0.1:5173`.

## Environment Setup

The app uses Supabase for authentication and database access. After cloning the
repo, create a local environment file before registering or signing in:

```powershell
Copy-Item .env.example .env.local
```

Then open `.env.local` and fill in these values from Supabase
`Project Settings -> API`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

Keep `.env.local` private. It is ignored by git, so each developer must create
their own copy. Restart `npm run dev` after changing environment variables.

If signup shows a Supabase configuration error, the local `.env.local` file is
missing or still has placeholder values.

## Supabase Security

For an existing Supabase project, run these SQL files in order from the
Supabase SQL editor:

```text
supabase/schema.sql
supabase/schema-v2.sql
supabase/drone-telemetry.sql
supabase/security-hardening.sql
supabase/ai-results-persistence.sql
```

`security-hardening.sql` makes Viewer / Guest accounts read-only, gates writes
by assigned role, prevents client-side owner spoofing, derives audit actors from
`auth.uid()`, and limits account/audit listings to administrators.
`ai-results-persistence.sql` adds database tables for AI processing jobs and
tree observations so those pages do not fall back to in-memory demo data.

Create a production build:

```bash
npm run build
```

Run TypeScript checks separately:

```bash
npm run typecheck
```

## Capstone Modules

1. **Dashboard** - operational statistics, weather, fleet readiness, missions,
   alerts, and mission creation.
2. **Map Explorer** - survey coverage, ecological layers, drone paths, and
   live telemetry.
3. **Species Analysis** - AI classification, distribution, confidence, health,
   and species details.
4. **Biomass Data** - biomass density, carbon estimates, stand age, canopy
   density, and CSV reporting.
5. **Field Missions** - mission planning, status tracking, editing, deletion,
   and telemetry details.
6. **Fleet Manager** - aircraft readiness, battery, signal, payload, health,
   and maintenance actions.
7. **Front-end WBS** - task ownership, phase, complexity, status, and progress.
8. **Settings** - theme, map, density, refresh, and dashboard preferences.
9. **Support** - FAQ content and a working mock help-request workflow.

## Data and Backend Readiness

Mock records are centralized in `src/data/mockData.ts`, shared interfaces are
in `src/types/index.ts`, and persistence is isolated in
`src/services/storageService.ts`. These boundaries are ready to be replaced by
REST, GraphQL, database, or real-time telemetry integrations later.

## Verification

With the development server running and Google Chrome installed:

```bash
node scripts/verify-app.mjs
```

The script checks primary desktop and mobile workflows, responsive overflow,
route rendering, interactive controls, and browser errors.
