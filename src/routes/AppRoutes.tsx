import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { PermissionRoute } from "../components/auth/PermissionRoute";
import { ProtectedRoute } from "../components/auth/ProtectedRoute";
import { useAuth } from "../context/AuthContext";
import { APP_ROLE } from "../lib/authz";
import { MainLayout } from "../layouts/MainLayout";
import { AdminLoginPage } from "../pages/AdminLoginPage";
import { LoginPage } from "../pages/LoginPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { ChangePasswordPage, ForgotPasswordPage, ResetPasswordPage } from "../pages/PasswordPages";
import { UnauthorizedPage } from "../pages/UnauthorizedPage";
import { EndpointUnavailablePage } from "../pages/EndpointUnavailablePage";

const Sites = lazy(() => import("../pages/domain/SurveySitesPage").then((m) => ({ default: m.SurveySitesPage })));
const Missions = lazy(() => import("../pages/domain/MissionsPage").then((m) => ({ default: m.MissionsPage })));
const Flights = lazy(() => import("../pages/domain/FlightSessionsPage").then((m) => ({ default: m.FlightSessionsPage })));
const Reports = lazy(() => import("../pages/domain/ReportsExportsPage").then((m) => ({ default: m.ReportsExportsPage })));
const Audit = lazy(() => import("../pages/domain/AuditLogsPage").then((m) => ({ default: m.AuditLogsPage })));
const Analysis = lazy(() => import("../pages/domain/AIAnalysisPage").then((m) => ({ default: m.AIAnalysisPage })));
const MissionWorkspace = lazy(() => import("../pages/workflow/MissionWorkspacePage").then((m) => ({ default: m.MissionWorkspacePage })));
const FlightWorkspace = lazy(() => import("../pages/workflow/FlightWorkspacePage").then((m) => ({ default: m.FlightWorkspacePage })));
const TreeResultDetail = lazy(() => import("../pages/workflow/TreeResultDetailPage").then((m) => ({ default: m.TreeResultDetailPage })));
const Hardware = lazy(() => import("../pages/domain/HardwarePage").then((m) => ({default:m.HardwarePage})));
const PermissionsDirectory = lazy(() => import("../pages/admin/AccessAdministrationPages").then((m) => ({default:m.PermissionsDirectoryPage})));
const RolesDirectory = lazy(() => import("../pages/admin/AccessAdministrationPages").then((m) => ({default:m.RolesDirectoryPage})));
const OrganizationsDirectory = lazy(() => import("../pages/admin/AccessAdministrationPages").then((m) => ({default:m.OrganizationsDirectoryPage})));
const UsersDirectory = lazy(() => import("../pages/domain/UsersRolesPage").then((m) => ({default:m.UsersRolesPage})));
const ProcessingJobs = lazy(() => import("../pages/admin/ProcessingJobsPage").then((m) => ({default:m.ProcessingJobsPage})));
const AIManagement = lazy(() => import("../pages/admin/AIServiceManagementPage").then((m) => ({default:m.AIServiceManagementPage})));
const MissionIndex = lazy(() => import("../pages/workflow/MissionIndexPage").then((m) => ({default:m.MissionIndexPage})));
const MissionApprovals = lazy(() => import("../pages/workflow/MissionApprovalsPage").then((m) => ({default:m.MissionApprovalsPage})));
const SurveySiteWorkspace = lazy(() => import("../pages/workflow/SurveySiteWorkspacePage").then((m) => ({default:m.SurveySiteWorkspacePage})));
const MissionResultsMap = lazy(() => import("../pages/workflow/MissionResultsMapPage").then((m) => ({default:m.MissionResultsMapPage})));
const ResearcherMissionCreate = lazy(() => import("../pages/workflow/ResearcherMissionCreatePage").then((m) => ({default:m.ResearcherMissionCreatePage})));
const SurveySiteCreate = lazy(() => import("../pages/workflow/ResearcherSurveyPlanningPages").then((m) => ({default:m.SurveySiteCreatePage})));
const SiteGeometryManagement = lazy(() => import("../pages/workflow/ResearcherSurveyPlanningPages").then((m) => ({default:m.SiteGeometryManagementPage})));
const ResearcherCapturedAssets = lazy(() => import("../pages/workflow/ResearcherCapturedAssetsPage").then((m) => ({default:m.ResearcherCapturedAssetsPage})));
const RoleDashboard = lazy(() => import("../pages/workflow/RoleDashboardPage").then((m) => ({default:m.RoleDashboardPage})));
const MissionAnalytics = lazy(() => import("../pages/workflow/MissionAnalyticsPage").then((m) => ({default:m.MissionAnalyticsPage})));
const ValidationIndex = lazy(() => import("../pages/workflow/ResearcherValidationPages").then((m) => ({default:m.ResearcherValidationIndexPage})));
const ValidationCreate = lazy(() => import("../pages/workflow/ResearcherValidationPages").then((m) => ({default:m.ResearcherValidationCreatePage})));
const ValidationWorkspace = lazy(() => import("../pages/workflow/ResearcherValidationPages").then((m) => ({default:m.ResearcherValidationWorkspacePage})));

function HomeRedirect() {
  const { profile } = useAuth();
  if (profile?.role === APP_ROLE.systemAdministrator) return <Navigate replace to="/admin/ai-models" />;
  if (profile?.role === APP_ROLE.researcher) return <Navigate replace to="/research/missions" />;
  if (profile?.role === APP_ROLE.droneOperator) return <Navigate replace to="/operator/missions" />;
  if (profile?.role === APP_ROLE.environmentalSpecialist) return <Navigate replace to="/environment/validation-dashboard" />;
}

function Fallback() {
  return <div className="auth-loading" role="status"><strong>Loading workspace</strong></div>;
}

export function AppRoutes() {
  return <Suspense fallback={<Fallback/>}><Routes>
    <Route path="/login" element={<LoginPage/>}/>
    <Route path="/admin/login" element={<AdminLoginPage/>}/>
    <Route path="/forgot-password" element={<ForgotPasswordPage/>}/>
    <Route path="/reset-password" element={<ResetPasswordPage/>}/>
    <Route path="/unauthorized" element={<UnauthorizedPage/>}/>
    <Route path="/share/:token" element={<EndpointUnavailablePage endpointIds="VIEW-01..04" feature="Public saved-map sharing"/>}/>
    <Route element={<ProtectedRoute/>}>
      <Route path="/set-password" element={<Navigate replace to="/change-password"/>}/>
      <Route element={<MainLayout/>}>
        <Route path="/account" element={<ChangePasswordPage/>}/>
        <Route path="/change-password" element={<ChangePasswordPage/>}/>
        <Route index element={<HomeRedirect/>}/>
        <Route element={<PermissionRoute required={["ai_models.read"]}/>}>
          <Route path="/admin/dashboard" element={<Navigate replace to="/admin/ai-models"/>}/>
          <Route path="/admin/training-datasets" element={<EndpointUnavailablePage endpointIds="DATASET-01..03, ANN-01..04" feature="Training datasets and annotations" status="Testing"/>}/>
          <Route path="/admin/training-datasets/:datasetId" element={<EndpointUnavailablePage endpointIds="DATASET-01..03, ANN-01..04" feature="Training datasets and annotations" status="Testing"/>}/>
          <Route path="/admin/training-datasets/:datasetId/items" element={<EndpointUnavailablePage endpointIds="DATASET-01..03, ANN-01..04" feature="Training datasets and annotations" status="Testing"/>}/>
        </Route>

        <Route element={<PermissionRoute required={["drones.read"]}/>}>
          <Route path="/admin/hardware" element={<Navigate replace to="/admin/hardware/drones"/>}/>
          <Route path="/admin/hardware/drones" element={<Hardware/>}/>
          <Route path="/admin/hardware/drones/:droneId" element={<Hardware/>}/>
        </Route>
        <Route element={<PermissionRoute required={["sensors.manage"]}/>}>
          <Route path="/admin/hardware/sensors" element={<Hardware/>}/>
          <Route path="/admin/hardware/sensors/:sensorId" element={<Hardware/>}/>
        </Route>
        <Route element={<PermissionRoute required={["sensor_calibrations.manage"]}/>}>
          <Route path="/admin/hardware/calibrations" element={<EndpointUnavailablePage endpointIds="CAL-01" feature="Sensor calibration records"/>}/>
          <Route path="/admin/hardware/calibrations/:calibrationId" element={<EndpointUnavailablePage endpointIds="CAL-01" feature="Sensor calibration records"/>}/>
        </Route>
        <Route element={<PermissionRoute required={["users.manage"]}/>}>
          <Route path="/admin/users" element={<UsersDirectory/>}/><Route path="/admin/users/:userId" element={<UsersDirectory/>}/>
        </Route>
        <Route element={<PermissionRoute required={["organizations.manage"]}/>}>
          <Route path="/admin/organizations" element={<OrganizationsDirectory/>}/>
        </Route>
        <Route element={<PermissionRoute required={["roles.manage"]}/>}>
          <Route path="/admin/access" element={<Navigate replace to="/admin/access/roles"/>}/>
          <Route path="/admin/access/roles" element={<RolesDirectory/>}/>
          <Route path="/admin/access/roles/:roleId" element={<RolesDirectory/>}/>
        </Route>
        <Route element={<PermissionRoute required={["permissions.manage"]}/>}>
          <Route path="/admin/access/permissions" element={<PermissionsDirectory/>}/>
        </Route>
        <Route element={<PermissionRoute required={["ai_services.manage"]}/>}>
          <Route path="/admin/ai-models" element={<AIManagement/>}/>
          <Route path="/admin/ai-models/registry" element={<Navigate replace to="/admin/ai-models"/>}/>
          <Route path="/admin/ai-models/tree-detection" element={<Navigate replace to="/admin/ai-models"/>}/>
          <Route path="/admin/ai-models/species-classification" element={<Navigate replace to="/admin/ai-models"/>}/>
          <Route path="/admin/ai-models/canopy-height" element={<Navigate replace to="/admin/ai-models"/>}/>
          <Route path="/admin/ai-models/age-approximation" element={<Navigate replace to="/admin/ai-models"/>}/>
          <Route path="/admin/ai-models/versions" element={<Navigate replace to="/admin/ai-models"/>}/>
        </Route>
        <Route element={<PermissionRoute required={["processing_jobs.manage"]}/>}>
          <Route path="/admin/processing-jobs" element={<ProcessingJobs/>}/>
        </Route>
        <Route element={<PermissionRoute required={["audit.read"]}/>}>
          <Route path="/admin/audit-logs" element={<Audit/>}/>
        </Route>
        <Route element={<PermissionRoute required={["sites.read"]}/>}>
          <Route path="/admin/survey-sites" element={<Sites/>}/>
          <Route path="/admin/survey-sites/new" element={<Sites/>}/>
          <Route path="/admin/survey-sites/:siteId" element={<SurveySiteWorkspace/>}/>
          <Route path="/admin/survey-sites/:siteId/boundaries" element={<SiteGeometryManagement kind="boundary"/>}/>
          <Route path="/admin/survey-sites/:siteId/plots" element={<SiteGeometryManagement kind="plot"/>}/>
          <Route path="/admin/survey-sites/:siteId/access" element={<EndpointUnavailablePage endpointIds="PERMIT-01..02" feature="Site access permits"/>}/>
          <Route path="/admin/survey-sites/boundaries" element={<SiteGeometryManagement kind="boundary"/>}/>
          <Route path="/admin/survey-sites/plots" element={<SiteGeometryManagement kind="plot"/>}/>
        </Route>
        <Route element={<PermissionRoute required={["missions.read"]}/>}>
          <Route path="/admin/missions" element={<MissionIndex/>}/>
        </Route>

        <Route element={<PermissionRoute required={["results.read"]}/>}>
          <Route path="/research/dashboard" element={<RoleDashboard/>}/><Route path="/environment/dashboard" element={<RoleDashboard/>}/>
          <Route path="/research/missions/:missionId/analytics" element={<MissionAnalytics/>}/>
          <Route path="/environment/missions/:missionId/analytics" element={<MissionAnalytics/>}/>
          <Route path="/research/analysis/geospatial-results" element={<Navigate replace to="/research/dashboard"/>}/>
          <Route path="/research/analysis/:analysisKind" element={<Analysis/>}/>
          <Route path="/environment/analysis/:analysisKind" element={<Analysis/>}/>
        </Route>
        <Route element={<PermissionRoute required={["sites.read"]}/>}>
          <Route path="/research/sites/new" element={<SurveySiteCreate/>}/>
          <Route path="/research/sites/boundaries" element={<SiteGeometryManagement kind="boundary"/>}/>
          <Route path="/research/sites/plots" element={<SiteGeometryManagement kind="plot"/>}/>
          <Route path="/research/sites/:siteId/boundaries" element={<SiteGeometryManagement kind="boundary"/>}/>
          <Route path="/research/sites/:siteId/plots" element={<SiteGeometryManagement kind="plot"/>}/>
          <Route path="/research/sites/:siteId" element={<SurveySiteWorkspace/>}/>
          <Route path="/research/sites/*" element={<Sites/>}/>
        </Route>
        <Route element={<PermissionRoute required={["missions.read"]}/>}>
          <Route path="/research/missions" element={<MissionIndex/>}/>
          <Route path="/research/missions/new" element={<ResearcherMissionCreate/>}/>
          <Route path="/research/missions/flight-progress" element={<MissionIndex/>}/>
          <Route path="/research/missions/resources" element={<MissionIndex/>}/>
          <Route path="/research/missions/:missionId" element={<MissionWorkspace/>}/>
          <Route path="/research/missions/:missionId/results" element={<MissionResultsMap/>}/>
          <Route path="/research/missions/:missionId/team" element={<Missions/>}/>
          <Route path="/research/missions/:missionId/resources" element={<Missions/>}/>
          <Route path="/research/missions/:missionId/flights/*" element={<Flights/>}/>
        </Route>
        <Route element={<PermissionRoute required={["results.read"]}/>}>
          <Route path="/research/confidence-review" element={<EndpointUnavailablePage endpointIds="CONF-01..02" feature="Confidence review" status="Testing"/>}/>
          <Route path="/research/confidence/*" element={<EndpointUnavailablePage endpointIds="CONF-01..02" feature="Confidence review" status="Testing"/>}/><Route path="/environment/confidence/*" element={<EndpointUnavailablePage endpointIds="CONF-01..02" feature="Confidence review" status="Testing"/>}/>
          <Route path="/results/trees/:treeObservationId" element={<TreeResultDetail/>}/>
        </Route>
        <Route element={<PermissionRoute required={["media.read"]}/>}>
          <Route path="/research/captured-assets" element={<ResearcherCapturedAssets/>}/>
          <Route path="/research/captured-assets/:mediaId" element={<ResearcherCapturedAssets/>}/>
        </Route>
        <Route element={<PermissionRoute required={["validation.read"]}/>}>
          <Route path="/research/validation" element={<ValidationIndex/>}/>
          <Route path="/research/validation/:validationSessionId" element={<ValidationWorkspace/>}/>
          <Route path="/environment/validation" element={<ValidationIndex/>}/>
          <Route path="/environment/validation/:validationSessionId" element={<ValidationWorkspace/>}/>
        </Route>
        <Route element={<PermissionRoute required={["validation.create"]}/>}>
          <Route path="/research/validation/new" element={<ValidationCreate/>}/>
          <Route path="/environment/validation/new" element={<ValidationCreate/>}/>
        </Route>
        <Route element={<PermissionRoute required={["reports.read"]}/>}>
          <Route path="/research/reports/*" element={<Reports/>}/><Route path="/research/exports" element={<Reports/>}/><Route path="/environment/reports/*" element={<Reports/>}/>
        </Route>
        <Route element={<PermissionRoute required={["share_links.manage"]}/>}>
          <Route path="/research/share-links" element={<EndpointUnavailablePage endpointIds="VIEW-01..04" feature="Saved views and public sharing"/>}/>
        </Route>
        <Route element={<PermissionRoute required={["species.manage"]}/>}>
          <Route path="/environment/species/*" element={<EndpointUnavailablePage endpointIds="SET-01..02" feature="Managed species and growth references"/>}/>
        </Route>
        <Route element={<PermissionRoute required={["results.read"]}/>}>
          <Route path="/operator/dashboard" element={<RoleDashboard/>}/>
          <Route path="/operator/missions/:missionId/analytics" element={<MissionAnalytics/>}/>
        </Route>
        <Route element={<PermissionRoute required={["missions.read"]}/>}>
          <Route path="/operator/missions" element={<MissionIndex/>}/>
          <Route path="/operator/missions/:missionId" element={<MissionWorkspace/>}/>
          <Route path="/operator/recapture" element={<Flights/>}/>
        </Route>
        <Route element={<PermissionRoute required={["validation.read"]}/>}>
          <Route path="/environment/validation-dashboard" element={<MissionApprovals/>}/>
        </Route>
        <Route element={<PermissionRoute required={["flights.create"]}/>}>
          <Route path="/operator/flights" element={<Flights/>}/>
        </Route>
        <Route element={<PermissionRoute required={["flights.read"]}/>}>
          <Route path="/missions/:missionId/flights/:flightSessionId" element={<FlightWorkspace/>}/>
        </Route>
        <Route path="*" element={<NotFoundPage/>}/>
      </Route>
    </Route>
    <Route path="/not-found" element={<NotFoundPage/>}/>
    <Route path="*" element={<Navigate replace to="/not-found"/>}/>
  </Routes></Suspense>;
}
