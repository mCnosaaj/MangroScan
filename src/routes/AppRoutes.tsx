import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "../components/auth/ProtectedRoute";
import { MainLayout } from "../layouts/MainLayout";
import { AdminLoginPage } from "../pages/AdminLoginPage";
import { LoginPage } from "../pages/LoginPage";
import { SetPasswordPage } from "../pages/SetPasswordPage";
import { SignupPage } from "../pages/SignupPage";
import { AccuracyMetricsPage, AIProcessingPage, AuditLogsPage, CapturedDataPage, DashboardPage, FieldValidationPage, FlightSessionsPage, GeospatialMapPage, HardwarePage, HeightAgePage, MissionsPage, ReportsExportsPage, SettingsReferencesPage, SpeciesClassificationPage, SurveySitesPage, TreeObservationsPage, UsersRolesPage } from "../pages/DomainPages";
import { NotFoundPage } from "../pages/NotFoundPage";

export function AppRoutes() { return <Routes>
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
</Routes>; }
