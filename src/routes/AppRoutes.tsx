import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { PermissionRoute } from "../components/auth/PermissionRoute";
import { ProtectedRoute } from "../components/auth/ProtectedRoute";
import { RoleRoute } from "../components/auth/RoleRoute";
import { WorkspaceDataGate } from "../components/auth/WorkspaceDataGate";
import { useAuth } from "../context/AuthContext";
import { APP_ROLE } from "../lib/authz";
import { resolveDefaultRoute } from "../lib/defaultRoute";
import { MainLayout } from "../layouts/MainLayout";
import { AdminLoginPage } from "../pages/AdminLoginPage";
import { LoginPage } from "../pages/LoginPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { ActivateAccountPage, ForgotPasswordPage, ResetPasswordPage } from "../pages/PasswordPages";
import { RegisterOrganizationPage } from "../pages/RegisterOrganizationPage";
import { RegisterUserPage } from "../pages/RegisterUserPage";
import { UnauthorizedPage } from "../pages/UnauthorizedPage";
import { EndpointUnavailablePage } from "../pages/EndpointUnavailablePage";
import { MissionStatusGuard } from "../components/missions/MissionStatusGuard";

const Sites = lazy(() => import("../pages/domain/SurveySitesPage").then((m) => ({ default: m.SurveySitesPage })));
const Missions = lazy(() => import("../pages/domain/MissionsPage").then((m) => ({ default: m.MissionsPage })));
const Flights = lazy(() => import("../pages/domain/FlightSessionsPage").then((m) => ({ default: m.FlightSessionsPage })));
const Reports = lazy(() => import("../pages/domain/ReportsExportsPage").then((m) => ({ default: m.ReportsExportsPage })));
const Audit = lazy(() => import("../pages/domain/AuditLogsPage").then((m) => ({ default: m.AuditLogsPage })));
const Analysis = lazy(() => import("../pages/domain/AIAnalysisPage").then((m) => ({ default: m.AIAnalysisPage })));
const MissionWorkspace = lazy(() => import("../pages/workflow/MissionWorkspacePage").then((m) => ({ default: m.MissionWorkspacePage })));
const FlightWorkspace = lazy(() => import("../pages/workflow/FlightWorkspacePage").then((m) => ({ default: m.FlightWorkspacePage })));
const TreeResultDetail = lazy(() => import("../pages/workflow/TreeResultDetailPage").then((m) => ({ default: m.TreeResultDetailPage })));
const Hardware = lazy(() => import("../pages/domain/HardwarePage").then((m) => ({ default: m.HardwarePage })));
const PermissionsDirectory = lazy(() => import("../pages/admin/AccessAdministrationPages").then((m) => ({ default: m.PermissionsDirectoryPage })));
const RolesDirectory = lazy(() => import("../pages/admin/AccessAdministrationPages").then((m) => ({ default: m.RolesDirectoryPage })));
const OrganizationsDirectory = lazy(() => import("../pages/admin/AccessAdministrationPages").then((m) => ({ default: m.OrganizationsDirectoryPage })));
const UsersDirectory = lazy(() => import("../pages/domain/UsersRolesPage").then((m) => ({ default: m.UsersRolesPage })));
const ProcessingJobs = lazy(() => import("../pages/admin/ProcessingJobsPage").then((m) => ({ default: m.ProcessingJobsPage })));
const AIManagement = lazy(() => import("../pages/admin/AIServiceManagementPage").then((m) => ({ default: m.AIServiceManagementPage })));
const MissionIndex = lazy(() => import("../pages/workflow/MissionIndexPage").then((m) => ({ default: m.MissionIndexPage })));
const MissionApprovals = lazy(() => import("../pages/workflow/MissionApprovalsPage").then((m) => ({ default: m.MissionApprovalsPage })));
const SurveySiteWorkspace = lazy(() => import("../pages/workflow/SurveySiteWorkspacePage").then((m) => ({ default: m.SurveySiteWorkspacePage })));
const MissionResultsMap = lazy(() => import("../pages/workflow/MissionResultsMapPage").then((m) => ({ default: m.MissionResultsMapPage })));
const ResearcherMissionCreate = lazy(() => import("../pages/workflow/ResearcherMissionCreatePage").then((m) => ({ default: m.ResearcherMissionCreatePage })));
const SurveySiteCreate = lazy(() => import("../pages/workflow/ResearcherSurveyPlanningPages").then((m) => ({ default: m.SurveySiteCreatePage })));
const SiteGeometryManagement = lazy(() => import("../pages/workflow/ResearcherSurveyPlanningPages").then((m) => ({ default: m.SiteGeometryManagementPage })));
const ResearcherCapturedAssets = lazy(() => import("../pages/workflow/ResearcherCapturedAssetsPage").then((m) => ({ default: m.ResearcherCapturedAssetsPage })));
const RoleDashboard = lazy(() => import("../pages/workflow/RoleDashboardPage").then((m) => ({ default: m.RoleDashboardPage })));
const OperatorDashboard = lazy(() => import("../pages/workflow/OperatorDashboardPage").then((m) => ({ default: m.OperatorDashboardPage })));
const MissionAnalytics = lazy(() => import("../pages/workflow/MissionAnalyticsPage").then((m) => ({ default: m.MissionAnalyticsPage })));
const ValidationIndex = lazy(() => import("../pages/workflow/ResearcherValidationPages").then((m) => ({ default: m.ResearcherValidationIndexPage })));
const ValidationCreate = lazy(() => import("../pages/workflow/ResearcherValidationPages").then((m) => ({ default: m.ResearcherValidationCreatePage })));
const ValidationWorkspace = lazy(() => import("../pages/workflow/ResearcherValidationPages").then((m) => ({ default: m.ResearcherValidationWorkspacePage })));
const ConfidenceReview = lazy(() => import("../pages/workflow/ConfidenceReviewPage").then((m) => ({ default: m.ConfidenceReviewPage })));
const TrainingData = lazy(() => import("../pages/admin/TrainingDataPage").then((m) => ({ default: m.TrainingDataPage })));
const AdminDashboard = lazy(() => import("../pages/admin/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage })));
const SensorCalibrations = lazy(() => import("../pages/admin/SensorCalibrationsPage").then((m) => ({ default: m.SensorCalibrationsPage })));
const AccountSettings = lazy(() => import("../pages/domain/AccountSettingsPage").then((m) => ({ default: m.AccountSettingsPage })));
const ShareLinks = lazy(() => import("../pages/workflow/ShareLinksPage").then((m) => ({ default: m.ShareLinksPage })));
const PublicSharedMission = lazy(() => import("../pages/domain/PublicSharedMissionPage").then((m) => ({ default: m.PublicSharedMissionPage })));

function HomeRedirect() {
  const { profile } = useAuth();
  return <Navigate replace to={resolveDefaultRoute(profile?.role ?? null, profile?.permissions ?? [])} />;
}

function Fallback() {
  return <div className="auth-loading" role="status"><strong>Loading workspace</strong></div>;
}

function ResearchTreesRedirect() {
  const location = useLocation();
  return <Navigate replace to={{ pathname: "/research/analysis/tree-detection", search: location.search }} />;
}

export function AppRoutes() {
  return <Suspense fallback={<Fallback />}><Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterOrganizationPage />} />
    <Route path="/register-user" element={<RegisterUserPage />} />
    <Route path="/register-organization" element={<Navigate replace to="/register" />} />
    <Route path="/admin/login" element={<AdminLoginPage />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/activate-account" element={<ActivateAccountPage />} />
    <Route path="/unauthorized" element={<UnauthorizedPage />} />
    <Route path="/share/:token" element={<PublicSharedMission />} />
    <Route element={<ProtectedRoute />}>
      <Route path="/mobile-only" element={<Navigate replace to="/operator/dashboard" />} />
      <Route path="/set-password" element={<Navigate replace to="/change-password" />} />
      <Route element={<MainLayout />}>
        <Route path="/account" element={<AccountSettings />} />
        <Route path="/account/settings" element={<AccountSettings />} />
        <Route path="/account/security" element={<AccountSettings />} />
        <Route path="/change-password" element={<AccountSettings />} />
        <Route index element={<HomeRedirect />} />
        <Route element={<RoleRoute allowed={[APP_ROLE.systemAdministrator]} />}>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
        </Route>
        <Route element={<PermissionRoute required={["ai_models.read"]} />}>
          <Route path="/admin/training-datasets" element={<TrainingData />} />
          <Route path="/admin/training-datasets/:datasetId" element={<TrainingData />} />
          <Route path="/admin/training-datasets/:datasetId/items" element={<TrainingData />} />
        </Route>

        <Route element={<PermissionRoute required={["drones.read"]} />}>
          <Route path="/admin/hardware" element={<Navigate replace to="/admin/hardware/drones" />} />
          <Route path="/admin/hardware/drones" element={<WorkspaceDataGate scope="hardware"><Hardware /></WorkspaceDataGate>} />
          <Route path="/admin/hardware/drones/:droneId" element={<WorkspaceDataGate scope="hardware"><Hardware /></WorkspaceDataGate>} />
        </Route>
        <Route element={<PermissionRoute required={["sensors.manage"]} />}>
          <Route path="/admin/hardware/sensors" element={<WorkspaceDataGate scope="hardware"><Hardware /></WorkspaceDataGate>} />
          <Route path="/admin/hardware/sensors/:sensorId" element={<WorkspaceDataGate scope="hardware"><Hardware /></WorkspaceDataGate>} />
        </Route>
        <Route element={<PermissionRoute required={["sensor_calibrations.manage"]} />}>
          <Route path="/admin/hardware/calibrations" element={<SensorCalibrations />} />
          <Route path="/admin/hardware/calibrations/:calibrationId" element={<SensorCalibrations />} />
        </Route>
        <Route element={<PermissionRoute required={["users.manage"]} />}>
          <Route path="/admin/users" element={<UsersDirectory />} /><Route path="/admin/users/:userId" element={<UsersDirectory />} />
        </Route>
        <Route element={<PermissionRoute required={["organizations.manage"]} />}>
          <Route path="/admin/organizations" element={<OrganizationsDirectory />} />
        </Route>
        <Route element={<PermissionRoute required={["roles.manage"]} />}>
          <Route path="/admin/access" element={<Navigate replace to="/admin/access/roles" />} />
          <Route path="/admin/access/roles" element={<RolesDirectory />} />
          <Route path="/admin/access/roles/:roleId" element={<RolesDirectory />} />
        </Route>
        <Route element={<PermissionRoute required={["permissions.manage"]} />}>
          <Route path="/admin/access/permissions" element={<PermissionsDirectory />} />
        </Route>
        <Route element={<PermissionRoute required={["ai_services.manage"]} />}>
          <Route path="/admin/ai-models" element={<AIManagement />} />
          <Route path="/admin/ai-models/registry" element={<Navigate replace to="/admin/ai-models" />} />
          <Route path="/admin/ai-models/tree-detection" element={<Navigate replace to="/admin/ai-models" />} />
          <Route path="/admin/ai-models/species-classification" element={<Navigate replace to="/admin/ai-models" />} />
          <Route path="/admin/ai-models/canopy-height" element={<Navigate replace to="/admin/ai-models" />} />
          <Route path="/admin/ai-models/age-approximation" element={<Navigate replace to="/admin/ai-models" />} />
          <Route path="/admin/ai-models/versions" element={<Navigate replace to="/admin/ai-models" />} />
        </Route>
        <Route element={<PermissionRoute required={["processing_jobs.manage"]} />}>
          <Route path="/admin/processing-jobs" element={<ProcessingJobs />} />
        </Route>
        <Route element={<PermissionRoute required={["audit.read"]} />}>
          <Route path="/admin/audit-logs" element={<Audit />} />
        </Route>
        <Route element={<PermissionRoute required={["sites.read"]} />}>
          <Route path="/admin/survey-sites" element={<Sites />} />
          <Route path="/admin/survey-sites/new" element={<Sites />} />
          <Route path="/admin/survey-sites/:siteId" element={<SurveySiteWorkspace />} />
          <Route path="/admin/survey-sites/:siteId/boundaries" element={<SiteGeometryManagement kind="boundary" />} />
          <Route path="/admin/survey-sites/:siteId/plots" element={<SiteGeometryManagement kind="plot" />} />
          <Route path="/admin/survey-sites/:siteId/access" element={<EndpointUnavailablePage endpointIds="PERMIT-01..02" feature="Site access permits" />} />
          <Route path="/admin/survey-sites/boundaries" element={<SiteGeometryManagement kind="boundary" />} />
          <Route path="/admin/survey-sites/plots" element={<SiteGeometryManagement kind="plot" />} />
        </Route>
        <Route element={<PermissionRoute required={["missions.read"]} />}>
          <Route path="/admin/missions" element={<MissionIndex />} />
          <Route path="/admin/missions/:missionId" element={<MissionWorkspace />} />
        </Route>

        <Route element={<PermissionRoute required={["results.read"]} />}>
          <Route path="/research/dashboard" element={<RoleDashboard />} /><Route path="/environment/dashboard" element={<RoleDashboard />} />
          <Route path="/research/missions/:missionId/analytics" element={<MissionStatusGuard><MissionAnalytics /></MissionStatusGuard>} />
          <Route path="/environment/missions/:missionId/analytics" element={<MissionStatusGuard><MissionAnalytics /></MissionStatusGuard>} />
          <Route path="/environment/missions/:missionId/results" element={<MissionStatusGuard><MissionResultsMap /></MissionStatusGuard>} />
          <Route path="/research/analysis/geospatial-results" element={<Navigate replace to="/research/dashboard" />} />
          <Route path="/research/analysis/:analysisKind" element={<Analysis />} />
          <Route path="/environment/analysis/:analysisKind" element={<Analysis />} />
        </Route>
        <Route element={<PermissionRoute required={["sites.read"]} />}>
          <Route path="/research/sites/new" element={<SurveySiteCreate />} />
          <Route path="/research/sites/boundaries" element={<SiteGeometryManagement kind="boundary" />} />
          <Route path="/research/sites/plots" element={<SiteGeometryManagement kind="plot" />} />
          <Route path="/research/sites/:siteId/boundaries" element={<SiteGeometryManagement kind="boundary" />} />
          <Route path="/research/sites/:siteId/plots" element={<SiteGeometryManagement kind="plot" />} />
          <Route path="/research/sites/:siteId" element={<SurveySiteWorkspace />} />
          <Route path="/research/sites/*" element={<Sites />} />
        </Route>
        <Route element={<PermissionRoute required={["missions.read", "missions.create"]} />}>
          <Route path="/research/missions/new" element={<ResearcherMissionCreate />} />
        </Route>
        <Route element={<PermissionRoute required={["missions.read"]} />}>
          <Route path="/research/missions" element={<MissionIndex />} />
          <Route path="/research/missions/flight-progress" element={<MissionIndex />} />
          <Route path="/research/missions/resources" element={<MissionIndex />} />
          <Route path="/research/missions/:missionId" element={<MissionWorkspace />} />
          <Route path="/research/missions/:missionId/results" element={<MissionStatusGuard><MissionResultsMap /></MissionStatusGuard>} />
          <Route path="/research/missions/:missionId/team" element={<WorkspaceDataGate><Missions /></WorkspaceDataGate>} />
          <Route path="/research/missions/:missionId/resources" element={<WorkspaceDataGate><Missions /></WorkspaceDataGate>} />
          <Route path="/research/missions/:missionId/flights/*" element={<WorkspaceDataGate><Flights /></WorkspaceDataGate>} />
          <Route path="/environment/missions" element={<MissionIndex />} />
          <Route path="/environment/missions/:missionId" element={<MissionWorkspace />} />
        </Route>
        <Route element={<PermissionRoute required={["results.read"]} />}>
          <Route path="/research/trees" element={<ResearchTreesRedirect />} />
          <Route path="/research/trees/:treeObservationId" element={<TreeResultDetail />} />
          <Route path="/research/confidence-review" element={<ConfidenceReview />} />
          <Route path="/research/confidence/*" element={<ConfidenceReview />} /><Route path="/environment/confidence/*" element={<ConfidenceReview />} />
          <Route path="/results/trees/:treeObservationId" element={<TreeResultDetail />} />
        </Route>
        <Route element={<PermissionRoute required={["media.read"]} />}>
          <Route path="/research/captured-assets" element={<ResearcherCapturedAssets />} />
          <Route path="/research/captured-assets/:mediaId" element={<ResearcherCapturedAssets />} />
        </Route>
        <Route element={<PermissionRoute required={["validation.read"]} />}>
          <Route path="/research/validation" element={<ValidationIndex />} />
          <Route path="/research/validation/:validationSessionId" element={<ValidationWorkspace />} />
          <Route path="/environment/validation" element={<ValidationIndex />} />
          <Route path="/environment/validation/:validationSessionId" element={<ValidationWorkspace />} />
        </Route>
        <Route element={<PermissionRoute required={["validation.create"]} />}>
          <Route path="/research/validation/new" element={<ValidationCreate />} />
          <Route path="/environment/validation/new" element={<ValidationCreate />} />
        </Route>
        <Route element={<PermissionRoute required={["reports.read"]} />}>
          <Route path="/research/reports/*" element={<Reports />} />
          <Route path="/research/exports" element={<Reports />} />
          <Route path="/environment/reports/*" element={<Reports />} />
        </Route>
        <Route element={<PermissionRoute required={["share_links.manage"]} />}>
          <Route path="/research/share-links" element={<ShareLinks />} />
        </Route>
        <Route element={<PermissionRoute required={["species.manage"]} />}>
          <Route path="/environment/species/*" element={<EndpointUnavailablePage endpointIds="SET-01..02" feature="Managed species and growth references" />} />
        </Route>
        <Route element={<PermissionRoute required={["missions.read"]} />}>
          <Route path="/operator/dashboard" element={<OperatorDashboard />} />
          <Route path="/operator/missions" element={<MissionIndex />} />
          <Route path="/operator/missions/:missionId" element={<MissionWorkspace />} />
          <Route path="/operator/recapture" element={<WorkspaceDataGate><Flights /></WorkspaceDataGate>} />
        </Route>
        <Route element={<PermissionRoute required={["media.read"]} />}>
          <Route path="/operator/uploads" element={<ResearcherCapturedAssets />} />
          <Route path="/operator/uploads/:mediaId" element={<ResearcherCapturedAssets />} />
        </Route>
        <Route element={<PermissionRoute required={["drones.read"]} />}>
          <Route path="/operator/fleet" element={<WorkspaceDataGate scope="hardware"><Hardware /></WorkspaceDataGate>} />
        </Route>
        <Route element={<PermissionRoute required={["validation.read"]} />}>
          <Route path="/environment/validation-dashboard" element={<MissionApprovals />} />
        </Route>
        <Route element={<PermissionRoute required={["flights.read"]} />}>
          <Route path="/operator/flights" element={<WorkspaceDataGate><Flights /></WorkspaceDataGate>} />
        </Route>
        <Route element={<PermissionRoute required={["flights.read"]} />}>
          <Route path="/missions/:missionId/flights/:flightSessionId" element={<FlightWorkspace />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Route>
    <Route path="/not-found" element={<NotFoundPage />} />
    <Route path="*" element={<Navigate replace to="/not-found" />} />
  </Routes></Suspense>;
}
