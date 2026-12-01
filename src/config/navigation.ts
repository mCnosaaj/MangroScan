import {
  Bot, ClipboardCheck, FileOutput, Gauge, History, Images, Map, Plane, ShieldCheck, Trees, Users,
  type LucideIcon,
} from "lucide-react";
import { APP_ROLE, type AppRole, type PermissionCode } from "../lib/authz";

export interface NavigationItem {
  id: string;
  label: string;
  href?: string;
  icon?: LucideIcon;
  requiredPermissions?: PermissionCode[];
  allowedRoles?: AppRole[];
  allowNestedMatch?: boolean;
  children?: NavigationItem[];
}

export const navigation: NavigationItem[] = [
  { id: "admin-dashboard", label: "Dashboard", href: "/admin/dashboard", icon: Gauge, allowedRoles: [APP_ROLE.systemAdministrator] },
  { id: "research-dashboard", label: "Dashboard", href: "/research/dashboard", icon: Gauge, allowedRoles: [APP_ROLE.researcher], requiredPermissions: ["results.read"] },
  { id:"admin-survey-management",label:"Survey Management",icon:Map,allowedRoles:[APP_ROLE.systemAdministrator],children:[
    {id:"admin-survey-sites",label:"Survey Sites",href:"/admin/survey-sites",requiredPermissions:["sites.read"]},
    {id:"admin-site-boundaries",label:"Site Boundaries",href:"/admin/survey-sites/boundaries",requiredPermissions:["sites.read"]},
    {id:"admin-monitoring-plots",label:"Monitoring Plots",href:"/admin/survey-sites/plots",requiredPermissions:["sites.read"]},
    {id:"admin-missions",label:"Missions",href:"/admin/missions",requiredPermissions:["missions.read"]},
  ]},
  {
    id: "admin-ai-management", label: "AI & Analysis", icon: Bot, allowedRoles: [APP_ROLE.systemAdministrator],
    children: [
      { id: "admin-ai-models-overview", label: "AI Services & Models", href: "/admin/ai-models", requiredPermissions: ["ai_services.manage"] },
      { id: "admin-training-data", label: "Training Datasets", href: "/admin/training-datasets", requiredPermissions: ["ai_models.read"] },
      { id: "admin-processing-jobs", label: "Processing Jobs", href: "/admin/processing-jobs", requiredPermissions: ["processing_jobs.manage"] },
    ],
  },
  {
    id: "admin-hardware", label: "Hardware", icon: Plane, allowedRoles: [APP_ROLE.systemAdministrator],
    children: [
      { id: "admin-drones", label: "Drones", href: "/admin/hardware/drones", requiredPermissions: ["drones.read"] },
      { id: "admin-sensors", label: "Sensors", href: "/admin/hardware/sensors", requiredPermissions: ["sensors.manage"] },
      { id: "admin-calibrations", label: "Calibrations", href: "/admin/hardware/calibrations", requiredPermissions: ["sensor_calibrations.manage"] },
    ],
  },
  { id: "admin-users", label: "Users", href: "/admin/users", icon: Users, allowedRoles: [APP_ROLE.systemAdministrator], requiredPermissions: ["users.manage"] },
  { id: "admin-organizations", label: "Organizations", href: "/admin/organizations", icon: Users, allowedRoles: [APP_ROLE.systemAdministrator], requiredPermissions: ["organizations.manage"] },
  {
    id: "admin-access", label: "Access Control", icon: ShieldCheck, allowedRoles: [APP_ROLE.systemAdministrator],
    children: [
      { id: "admin-roles", label: "Roles", href: "/admin/access/roles", requiredPermissions: ["roles.manage"] },
      { id: "admin-permissions", label: "Permissions", href: "/admin/access/permissions", requiredPermissions: ["permissions.manage"] },
    ],
  },
  { id: "admin-audit", label: "Audit Logs", href: "/admin/audit-logs", icon: History, allowedRoles: [APP_ROLE.systemAdministrator], requiredPermissions: ["audit.read"] },

  {
    id: "research-survey-planning", label: "Survey Planning", icon: Map,
    allowedRoles: [APP_ROLE.researcher],
    children: [
      { id: "research-survey-sites", label: "Survey Sites", href: "/research/sites", requiredPermissions: ["sites.read"] },
      { id: "research-site-boundaries", label: "Site Boundaries", href: "/research/sites/boundaries", requiredPermissions: ["sites.read"] },
      { id: "research-monitoring-plots", label: "Monitoring Plots", href: "/research/sites/plots", requiredPermissions: ["sites.read"] },
    ],
  },
  {
    id: "research-mission-management", label: "Mission Management", icon: Plane,
    allowedRoles: [APP_ROLE.researcher],
    children: [
      { id: "research-missions", label: "Survey Missions", href: "/research/missions", requiredPermissions: ["missions.read"] },
      { id: "research-create-mission", label: "Create Mission", href: "/research/missions/new", requiredPermissions: ["missions.create"] },
      { id: "research-flight-progress", label: "Flight Progress", href: "/research/missions/flight-progress", requiredPermissions: ["flights.read"] },
      { id: "research-team-resources", label: "Team & Resources", href: "/research/missions/resources", requiredPermissions: ["mission_team.manage"] },
    ],
  },
  { id:"research-analysis",label:"Analysis",icon:Bot,allowedRoles:[APP_ROLE.researcher],requiredPermissions:["results.read"],children:[
    {id:"research-captured-assets",label:"Captured Assets",href:"/research/captured-assets",icon:Images,requiredPermissions:["media.read"]},
    {id:"research-tree-detection",label:"Tree Detection & Counting",href:"/research/analysis/tree-detection"},
    {id:"research-species-analysis",label:"Species Classification",href:"/research/analysis/species-classification"},
    {id:"research-height-analysis",label:"Canopy Height",href:"/research/analysis/canopy-height"},
    {id:"research-age-analysis",label:"Age Approximation",href:"/research/analysis/age-approximation"},
    {id:"research-confidence-analysis",label:"Confidence Review",href:"/research/confidence-review"},
  ]},
  {
    id: "research-reports-group", label: "Reports", icon: FileOutput,
    allowedRoles: [APP_ROLE.researcher],
    children: [
      { id: "research-reports", label: "Report Center", href: "/research/reports", requiredPermissions: ["reports.read"] },
      { id: "research-exports", label: "Generated Exports", href: "/research/exports", requiredPermissions: ["exports.download"] },
    ],
  },
  { id: "research-shares", label: "Share Results", href: "/research/share-links", icon: Map, allowedRoles: [APP_ROLE.researcher], requiredPermissions: ["share_links.manage"] },

  { id: "environment-dashboard", label: "Dashboard", href: "/environment/dashboard", icon: Gauge, allowedRoles: [APP_ROLE.environmentalSpecialist], requiredPermissions: ["results.read"] },
  { id: "environment-missions", label: "Missions", href: "/environment/missions", icon: Plane, allowedRoles: [APP_ROLE.environmentalSpecialist], requiredPermissions: ["missions.read"] },
  { id: "environment-approvals", label: "Mission Approvals", href: "/environment/validation-dashboard", icon: ClipboardCheck, allowedRoles: [APP_ROLE.environmentalSpecialist], requiredPermissions: ["validation.read"] },
  { id:"environment-analysis",label:"Analysis",icon:Bot,allowedRoles:[APP_ROLE.environmentalSpecialist],requiredPermissions:["results.read"],children:[
    {id:"environment-tree-detection",label:"Tree Detection & Counting",href:"/environment/analysis/tree-detection"},
    {id:"environment-species-analysis",label:"Species Classification",href:"/environment/analysis/species-classification"},
    {id:"environment-height-analysis",label:"Canopy Height",href:"/environment/analysis/canopy-height"},
    {id:"environment-age-analysis",label:"Age Approximation",href:"/environment/analysis/age-approximation"},
    {id:"environment-map-analysis",label:"Geospatial Results",href:"/environment/analysis/geospatial-results"},
  ]},
  { id: "environment-validation", label: "Ground-Truth Validation", href: "/environment/validation", icon: ClipboardCheck, allowedRoles: [APP_ROLE.environmentalSpecialist], requiredPermissions: ["validation.read"] },
  { id: "environment-species", label: "Species Reference", href: "/environment/species", icon: Trees, allowedRoles: [APP_ROLE.environmentalSpecialist], requiredPermissions: ["species.manage"] },
  { id: "environment-reports", label: "Reports", href: "/environment/reports", icon: FileOutput, allowedRoles: [APP_ROLE.environmentalSpecialist], requiredPermissions: ["reports.read"] },
  { id:"operator-dashboard",label:"Field Dashboard",href:"/operator/dashboard",icon:Gauge,allowedRoles:[APP_ROLE.droneOperator],requiredPermissions:["missions.read"] },
  { id:"operator-missions",label:"Assigned Missions",href:"/operator/missions",icon:Map,allowedRoles:[APP_ROLE.droneOperator],requiredPermissions:["missions.read"] },
  { id:"operator-flights",label:"Flight Operations",href:"/operator/flights",icon:Plane,allowedRoles:[APP_ROLE.droneOperator],requiredPermissions:["flights.read"] },
  { id:"operator-uploads",label:"Drone Media & Uploads",href:"/operator/uploads",icon:Images,allowedRoles:[APP_ROLE.droneOperator],requiredPermissions:["media.read"] },
  { id:"operator-fleet",label:"Drones & Equipment",href:"/operator/fleet",icon:Plane,allowedRoles:[APP_ROLE.droneOperator],requiredPermissions:["drones.read"] },
];

export function filterNavigation(
  items: NavigationItem[],
  role: AppRole | null,
  permissions: readonly PermissionCode[],
): NavigationItem[] {
  return items.flatMap((item) => {
    if (item.allowedRoles && (!role || !item.allowedRoles.includes(role))) return [];
    if (item.requiredPermissions?.some((permission) => !permissions.includes(permission))) return [];
    const children = item.children ? filterNavigation(item.children, role, permissions) : undefined;
    if (item.children && !children?.length) return [];
    return [{ ...item, children }];
  });
}

export function flattenNavigation(items: NavigationItem[]): NavigationItem[] {
  return items.flatMap((item) => [item, ...(item.children ? flattenNavigation(item.children) : [])]);
}

function normalizePath(path: string): string {
  const normalized = `/${path}`.replaceAll(/\/+/g, "/").replace(/\/$/, "");
  return normalized || "/";
}

export function findActiveNavigationItem(pathname: string, items: NavigationItem[]): string | null {
  const path = normalizePath(pathname);
  const routes = flattenNavigation(items)
    .filter((item) => item.href)
    .sort((a, b) => b.href!.length - a.href!.length);
  const exact = routes.find((item) => normalizePath(item.href!) === path);
  if (exact) return exact.id;
  return routes.find((item) => {
    const href = normalizePath(item.href!);
    return item.allowNestedMatch !== false && path.startsWith(`${href}/`);
  })?.id ?? null;
}

export function findNavigationAncestors(items: NavigationItem[], activeId: string | null): string[] {
  if (!activeId) return [];
  for (const item of items) {
    if (item.id === activeId) return [];
    if (item.children) {
      if (flattenNavigation(item.children).some((child) => child.id === activeId)) {
        return [item.id, ...findNavigationAncestors(item.children, activeId)];
      }
    }
  }
  return [];
}
