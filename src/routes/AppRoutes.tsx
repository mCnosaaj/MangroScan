import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { MainLayout } from "../layouts/MainLayout";

const DashboardPage = lazy(() =>
  import("../pages/DashboardPage").then((module) => ({
    default: module.DashboardPage,
  })),
);
const MapExplorerPage = lazy(() =>
  import("../pages/MapExplorerPage").then((module) => ({
    default: module.MapExplorerPage,
  })),
);
const SpeciesAnalysisPage = lazy(() =>
  import("../pages/SpeciesAnalysisPage").then((module) => ({
    default: module.SpeciesAnalysisPage,
  })),
);
const BiomassDataPage = lazy(() =>
  import("../pages/BiomassDataPage").then((module) => ({
    default: module.BiomassDataPage,
  })),
);
const FieldMissionsPage = lazy(() =>
  import("../pages/FieldMissionsPage").then((module) => ({
    default: module.FieldMissionsPage,
  })),
);
const FleetManagerPage = lazy(() =>
  import("../pages/FleetManagerPage").then((module) => ({
    default: module.FleetManagerPage,
  })),
);
const FrontendWbsPage = lazy(() =>
  import("../pages/FrontendWbsPage").then((module) => ({
    default: module.FrontendWbsPage,
  })),
);
const SettingsPage = lazy(() =>
  import("../pages/SettingsPage").then((module) => ({
    default: module.SettingsPage,
  })),
);
const SupportPage = lazy(() =>
  import("../pages/SupportPage").then((module) => ({
    default: module.SupportPage,
  })),
);
const NotFoundPage = lazy(() =>
  import("../pages/NotFoundPage").then((module) => ({
    default: module.NotFoundPage,
  })),
);

export function AppRoutes() {
  return (
    <Suspense
      fallback={
        <div className="route-loading">
          <span className="live-dot" />
          Loading MANGROSCAN module...
        </div>
      }
    >
      <Routes>
        <Route element={<MainLayout />}>
          <Route element={<DashboardPage />} index />
          <Route element={<MapExplorerPage />} path="map-explorer" />
          <Route element={<SpeciesAnalysisPage />} path="species" />
          <Route element={<BiomassDataPage />} path="biomass" />
          <Route element={<FieldMissionsPage />} path="missions" />
          <Route element={<FleetManagerPage />} path="fleet" />
          <Route element={<FrontendWbsPage />} path="wbs" />
          <Route element={<SettingsPage />} path="settings" />
          <Route element={<SupportPage />} path="support" />
          <Route element={<NotFoundPage />} path="*" />
        </Route>
        <Route element={<Navigate replace to="/" />} path="/dashboard" />
      </Routes>
    </Suspense>
  );
}
