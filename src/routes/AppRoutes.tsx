import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";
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

const Dashboard = lazy(() => import("../pages/domain/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const Sites = lazy(() => import("../pages/domain/SurveySitesPage").then((m) => ({ default: m.SurveySitesPage })));
const Missions = lazy(() => import("../pages/domain/MissionsPage").then((m) => ({ default: m.MissionsPage })));
const Flights = lazy(() => import("../pages/domain/FlightSessionsPage").then((m) => ({ default: m.FlightSessionsPage })));
const Confidence = lazy(() => import("../pages/domain/TreeObservationsPage").then((m) => ({ default: m.TreeObservationsPage })));
const Reports = lazy(() => import("../pages/domain/ReportsExportsPage").then((m) => ({ default: m.ReportsExportsPage })));
const Species = lazy(() => import("../pages/domain/SettingsReferencesPage").then((m) => ({ default: m.SettingsReferencesPage })));
const Audit = lazy(() => import("../pages/domain/AuditLogsPage").then((m) => ({ default: m.AuditLogsPage })));
const AdminDashboard = lazy(() => import("../pages/admin/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage })));
const ShareLinks = lazy(() => import("../pages/domain/ShareLinksPage").then((m) => ({ default: m.ShareLinksPage })));
const PublicShare = lazy(() => import("../pages/PublicSharePage").then((m) => ({ default: m.PublicSharePage })));
const Analysis = lazy(() => import("../pages/domain/AIAnalysisPage").then((m) => ({ default: m.AIAnalysisPage })));
const MissionWorkspace = lazy(() => import("../pages/workflow/MissionWorkspacePage").then((m) => ({ default: m.MissionWorkspacePage })));
const FlightWorkspace = lazy(() => import("../pages/workflow/FlightWorkspacePage").then((m) => ({ default: m.FlightWorkspacePage })));
const TreeResultDetail = lazy(() => import("../pages/workflow/TreeResultDetailPage").then((m) => ({ default: m.TreeResultDetailPage })));
const BoundaryDirectory = lazy(() => import("../pages/admin/AdminDirectoryPages").then((m) => ({default:m.BoundaryDirectoryPage})));
const PlotDirectory = lazy(() => import("../pages/admin/AdminDirectoryPages").then((m) => ({default:m.PlotDirectoryPage})));
const MissionDirectory = lazy(() => import("../pages/admin/AdminDirectoryPages").then((m) => ({default:m.MissionDirectoryPage})));
const TrainingDatasets = lazy(() => import("../pages/admin/AdminDirectoryPages").then((m) => ({default:m.TrainingDatasetsPage})));
const TrainingDatasetItems = lazy(() => import("../pages/admin/AdminDirectoryPages").then((m) => ({default:m.TrainingDatasetItemsPage})));
const SensorsDirectory = lazy(() => import("../pages/admin/AdminDirectoryPages").then((m) => ({default:m.SensorsDirectoryPage})));
const CalibrationsDirectory = lazy(() => import("../pages/admin/AdminDirectoryPages").then((m) => ({default:m.CalibrationsDirectoryPage})));
const DronesDirectory = lazy(() => import("../pages/admin/AdminDirectoryPages").then((m) => ({default:m.DronesDirectoryPage})));
const PermissionsDirectory = lazy(() => import("../pages/admin/AccessAdministrationPages").then((m) => ({default:m.PermissionsDirectoryPage})));
const RolesDirectory = lazy(() => import("../pages/admin/AccessAdministrationPages").then((m) => ({default:m.RolesDirectoryPage})));
const OrganizationsDirectory = lazy(() => import("../pages/admin/AccessAdministrationPages").then((m) => ({default:m.OrganizationsDirectoryPage})));
const UsersDirectory = lazy(() => import("../pages/domain/UsersRolesPage").then((m) => ({default:m.UsersRolesPage})));
const ProcessingJobs = lazy(() => import("../pages/admin/AdminDirectoryPages").then((m) => ({default:m.ProcessingJobsPage})));
const AIManagement = lazy(() => import("../pages/admin/AIServiceManagementPage").then((m) => ({default:m.AIServiceManagementPage})));
const MissionIndex = lazy(() => import("../pages/workflow/MissionIndexPage").then((m) => ({default:m.MissionIndexPage})));
const ValidationDashboard = lazy(() => import("../pages/workflow/ValidationDashboardPage").then((m) => ({default:m.ValidationDashboardPage})));
const SurveySiteWorkspace = lazy(() => import("../pages/workflow/SurveySiteWorkspacePage").then((m) => ({default:m.SurveySiteWorkspacePage})));
const MissionResultsMap = lazy(() => import("../pages/workflow/MissionResultsMapPage").then((m) => ({default:m.MissionResultsMapPage})));
const RoleDashboard = lazy(() => import("../pages/workflow/RoleDashboardPage").then((m) => ({default:m.RoleDashboardPage})));
const ResearcherMissionCreate = lazy(() => import("../pages/workflow/ResearcherMissionCreatePage").then((m) => ({default:m.ResearcherMissionCreatePage})));
const SurveySiteCreate = lazy(() => import("../pages/workflow/ResearcherSurveyPlanningPages").then((m) => ({default:m.SurveySiteCreatePage})));
const SiteGeometryManagement = lazy(() => import("../pages/workflow/ResearcherSurveyPlanningPages").then((m) => ({default:m.SiteGeometryManagementPage})));
const ResearcherConfidenceReview = lazy(() => import("../pages/workflow/ConfidenceReviewPage").then((m) => ({default:m.ConfidenceReviewPage})));
const ResearcherCapturedAssets = lazy(() => import("../pages/workflow/ResearcherCapturedAssetsPage").then((m) => ({default:m.ResearcherCapturedAssetsPage})));
const ResearcherValidationIndex = lazy(() => import("../pages/workflow/ResearcherValidationPages").then((m) => ({default:m.ResearcherValidationIndexPage})));
const ResearcherValidationCreate = lazy(() => import("../pages/workflow/ResearcherValidationPages").then((m) => ({default:m.ResearcherValidationCreatePage})));
const ResearcherValidationWorkspace = lazy(() => import("../pages/workflow/ResearcherValidationPages").then((m) => ({default:m.ResearcherValidationWorkspacePage})));

function HomeRedirect() {
  const { profile } = useAuth();
  if (profile?.role === APP_ROLE.systemAdministrator) return <Navigate replace to="/admin/dashboard" />;
  if (profile?.role === APP_ROLE.researcher) return <Navigate replace to="/research/dashboard" />;
  if (profile?.role === APP_ROLE.droneOperator) return <Navigate replace to="/operator/dashboard" />;
  if (profile?.role === APP_ROLE.environmentalSpecialist) return <Navigate replace to="/environment/validation-dashboard" />;
}

function RedirectResearchValidationWorkspace() {
  const { validationSessionId } = useParams();
  return <Navigate replace to={`/environment/validation/${validationSessionId}`} />;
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
    <Route path="/share/:token" element={<PublicShare/>}/>
    <Route element={<ProtectedRoute/>}>
      <Route path="/set-password" element={<Navigate replace to="/change-password"/>}/>
      <Route element={<MainLayout/>}>
        <Route path="/change-password" element={<ChangePasswordPage/>}/>
        <Route index element={<HomeRedirect/>}/>
        <Route element={<PermissionRoute required={["ai_models.read"]}/>}>
          <Route path="/admin/dashboard" element={<AdminDashboard/>}/>
          <Route path="/admin/training-datasets" element={<TrainingDatasets/>}/>
          <Route path="/admin/training-datasets/:datasetId" element={<TrainingDatasets/>}/>
          <Route path="/admin/training-datasets/:datasetId/items" element={<TrainingDatasetItems/>}/>
        </Route>

        <Route element={<PermissionRoute required={["drones.read"]}/>}>
          <Route path="/admin/hardware" element={<Navigate replace to="/admin/hardware/drones"/>}/>
          <Route path="/admin/hardware/drones" element={<DronesDirectory/>}/>
          <Route path="/admin/hardware/drones/:droneId" element={<DronesDirectory/>}/>
        </Route>
        <Route element={<PermissionRoute required={["sensors.manage"]}/>}>
          <Route path="/admin/hardware/sensors" element={<SensorsDirectory/>}/>
          <Route path="/admin/hardware/sensors/:sensorId" element={<SensorsDirectory/>}/>
        </Route>
        <Route element={<PermissionRoute required={["sensor_calibrations.manage"]}/>}>
          <Route path="/admin/hardware/calibrations" element={<CalibrationsDirectory/>}/>
          <Route path="/admin/hardware/calibrations/:calibrationId" element={<CalibrationsDirectory/>}/>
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
          <Route path="/admin/survey-sites/:siteId/boundaries" element={<BoundaryDirectory/>}/>
          <Route path="/admin/survey-sites/:siteId/plots" element={<PlotDirectory/>}/>
          <Route path="/admin/survey-sites/:siteId/access" element={<Sites/>}/>
          <Route path="/admin/survey-sites/boundaries" element={<BoundaryDirectory/>}/>
          <Route path="/admin/survey-sites/plots" element={<PlotDirectory/>}/>
        </Route>
        <Route element={<PermissionRoute required={["missions.read"]}/>}>
          <Route path="/admin/missions" element={<MissionDirectory/>}/>
        </Route>

        <Route element={<PermissionRoute required={["results.read"]}/>}>
          <Route path="/research/dashboard" element={<RoleDashboard/>}/><Route path="/environment/dashboard" element={<Dashboard/>}/>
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
          <Route path="/research/confidence-review" element={<ResearcherConfidenceReview/>}/>
          <Route path="/research/confidence/*" element={<Confidence/>}/><Route path="/environment/confidence/*" element={<Confidence/>}/>
          <Route path="/results/trees/:treeObservationId" element={<TreeResultDetail/>}/>
        </Route>
        <Route element={<PermissionRoute required={["media.read"]}/>}>
          <Route path="/research/captured-assets" element={<ResearcherCapturedAssets/>}/>
          <Route path="/research/captured-assets/:mediaId" element={<ResearcherCapturedAssets/>}/>
        </Route>
        <Route element={<PermissionRoute required={["validation.read"]}/>}>
          <Route path="/research/validation" element={<Navigate replace to="/environment/validation"/>}/>
          <Route path="/research/validation/new" element={<Navigate replace to="/environment/validation/new"/>}/>
          <Route path="/research/validation/ground-truth" element={<Navigate replace to="/environment/validation"/>}/>
          <Route path="/research/validation/matches" element={<Navigate replace to="/environment/validation"/>}/>
          <Route path="/research/validation/:validationSessionId" element={<RedirectResearchValidationWorkspace/>}/>
          <Route path="/environment/validation" element={<ResearcherValidationIndex/>}/>
          <Route path="/environment/validation/new" element={<ResearcherValidationCreate/>}/>
          <Route path="/environment/validation/:validationSessionId" element={<ResearcherValidationWorkspace/>}/>
        </Route>
        <Route element={<PermissionRoute required={["reports.read"]}/>}>
          <Route path="/research/reports/*" element={<Reports/>}/><Route path="/research/exports" element={<Reports/>}/><Route path="/environment/reports/*" element={<Reports/>}/>
        </Route>
        <Route element={<PermissionRoute required={["share_links.manage"]}/>}>
          <Route path="/research/share-links" element={<ShareLinks/>}/>
        </Route>
        <Route element={<PermissionRoute required={["species.manage"]}/>}>
          <Route path="/environment/species/*" element={<Species/>}/>
        </Route>
        <Route element={<PermissionRoute required={["missions.read"]}/>}>
          <Route path="/operator/dashboard" element={<RoleDashboard/>}/>
          <Route path="/operator/missions" element={<MissionIndex/>}/>
          <Route path="/operator/missions/:missionId" element={<MissionWorkspace/>}/>
          <Route path="/operator/recapture" element={<Flights/>}/>
        </Route>
        <Route element={<PermissionRoute required={["validation.read"]}/>}>
          <Route path="/environment/validation-dashboard" element={<ValidationDashboard/>}/>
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
