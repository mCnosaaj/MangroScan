import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "../components/auth/ProtectedRoute";
import { MainLayout } from "../layouts/MainLayout";
import { AdminLoginPage } from "../pages/AdminLoginPage";
import { LoginPage } from "../pages/LoginPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { SetPasswordPage } from "../pages/SetPasswordPage";
import { SignupPage } from "../pages/SignupPage";

const DashboardPage = lazy(() => import("../pages/domain/DashboardPage").then((module) => ({ default: module.DashboardPage })));
const SurveySitesPage = lazy(() => import("../pages/domain/SurveySitesPage").then((module) => ({ default: module.SurveySitesPage })));
const MissionsPage = lazy(() => import("../pages/domain/MissionsPage").then((module) => ({ default: module.MissionsPage })));
const FlightSessionsPage = lazy(() => import("../pages/domain/FlightSessionsPage").then((module) => ({ default: module.FlightSessionsPage })));
const CapturedDataPage = lazy(() => import("../pages/domain/CapturedDataPage").then((module) => ({ default: module.CapturedDataPage })));
const AIProcessingPage = lazy(() => import("../pages/domain/AIProcessingPage").then((module) => ({ default: module.AIProcessingPage })));
const DataAnnotationPage = lazy(() => import("../pages/domain/DataAnnotationPage").then((module) => ({ default: module.DataAnnotationPage })));
const MangroveDatasetPage = lazy(() => import("../pages/domain/MangroveDatasetPage").then((module) => ({ default: module.MangroveDatasetPage })));
const TreeObservationsPage = lazy(() => import("../pages/domain/TreeObservationsPage").then((module) => ({ default: module.TreeObservationsPage })));
const SpeciesClassificationPage = lazy(() => import("../pages/domain/SpeciesClassificationPage").then((module) => ({ default: module.SpeciesClassificationPage })));
const HeightAgePage = lazy(() => import("../pages/domain/HeightAgePage").then((module) => ({ default: module.HeightAgePage })));
const GeospatialMapPage = lazy(() => import("../pages/domain/GeospatialMapPage").then((module) => ({ default: module.GeospatialMapPage })));
const FieldValidationPage = lazy(() => import("../pages/domain/FieldValidationPage").then((module) => ({ default: module.FieldValidationPage })));
const AccuracyMetricsPage = lazy(() => import("../pages/domain/AccuracyMetricsPage").then((module) => ({ default: module.AccuracyMetricsPage })));
const ReportsExportsPage = lazy(() => import("../pages/domain/ReportsExportsPage").then((module) => ({ default: module.ReportsExportsPage })));
const HardwarePage = lazy(() => import("../pages/domain/HardwarePage").then((module) => ({ default: module.HardwarePage })));
const UsersRolesPage = lazy(() => import("../pages/domain/UsersRolesPage").then((module) => ({ default: module.UsersRolesPage })));
const AuditLogsPage = lazy(() => import("../pages/domain/AuditLogsPage").then((module) => ({ default: module.AuditLogsPage })));
const SettingsReferencesPage = lazy(() => import("../pages/domain/SettingsReferencesPage").then((module) => ({ default: module.SettingsReferencesPage })));

function RouteFallback() {
  return (
    <div className="auth-loading" role="status">
      <strong>Loading workspace</strong>
      <span>Preparing this MangroScan module.</span>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/set-password" element={<SetPasswordPage />} />
          <Route element={<MainLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="survey-sites" element={<SurveySitesPage />} />
            <Route path="missions" element={<MissionsPage />} />
            <Route path="flight-sessions" element={<FlightSessionsPage />} />
            <Route path="captured-data" element={<CapturedDataPage />} />
            <Route path="ai-processing" element={<AIProcessingPage />} />
            <Route path="data-annotation" element={<DataAnnotationPage />} />
            <Route path="mangrove-dataset" element={<MangroveDatasetPage />} />
            <Route path="tree-observations" element={<TreeObservationsPage />} />
            <Route path="species-classification" element={<SpeciesClassificationPage />} />
            <Route path="height-age" element={<HeightAgePage />} />
            <Route path="geospatial-map" element={<GeospatialMapPage />} />
            <Route path="field-validation" element={<FieldValidationPage />} />
            <Route path="accuracy-metrics" element={<AccuracyMetricsPage />} />
            <Route path="reports-exports" element={<ReportsExportsPage />} />
            <Route path="hardware" element={<HardwarePage />} />
            <Route path="users-roles" element={<UsersRolesPage />} />
            <Route path="audit-logs" element={<AuditLogsPage />} />
            <Route path="settings" element={<SettingsReferencesPage />} />
            <Route path="map-explorer" element={<Navigate replace to="/geospatial-map" />} />
            <Route path="species" element={<Navigate replace to="/species-classification" />} />
            <Route path="biomass" element={<Navigate replace to="/height-age" />} />
            <Route path="fleet" element={<Navigate replace to="/hardware" />} />
            <Route path="support" element={<Navigate replace to="/" />} />
            <Route path="wbs" element={<Navigate replace to="/" />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          <Route path="/dashboard" element={<Navigate replace to="/" />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
