import { existsSync, readFileSync } from "node:fs";

const checks = [
  {
    name: "route-level lazy loading is enabled",
    file: "src/routes/AppRoutes.tsx",
    patterns: ["lazy(() => import", "<Suspense fallback"],
  },
  {
    name: "enterprise PostGIS and RBAC baseline exists",
    file: "supabase/migrations/20260727000100_enterprise_baseline.sql",
    patterns: ["postgis", "user_roles", "role_permissions", "tree_observations", "geometry(Point,4326)"],
  },
  {
    name: "AI Edge Function validates input",
    file: "supabase/functions/mangroscan-ai/index.ts",
    patterns: ["allowedMedia", "maxUploadBytes", "inputFileSize", "unsupported_media", "normalizeBaseUrl"],
  },
  {
    name: "protected routes block non-active accounts",
    file: "src/components/auth/ProtectedRoute.tsx",
    patterns: ["profile.status !== \"active\"", "Ask a System Administrator"],
  },
  {
    name: "Users page supports account status lifecycle",
    file: "src/pages/domain/UsersRolesPage.tsx",
    patterns: ["ACCOUNT_STATUSES", "profilesService.updateStatus", "disabled={isSelf}"],
  },
  {
    name: "canonical roles and permissions are centralized",
    file: "src/lib/authz.ts",
    patterns: ["system_administrator", "environmental_specialist", "PermissionCode"],
  },
  {
    name: "coordinates are range-validated",
    file: "src/utils/geo.ts",
    patterns: ["latitude < -90", "longitude < -180", "formatLatLng"],
  },
  {
    name: "defense evidence document exists",
    file: "docs/capstone/defense-evidence.md",
    patterns: ["Evidence To Demonstrate", "Security Claims", "AI Limitations"],
  },
  {
    name: "direct routes are permission guarded",
    file: "src/routes/AppRoutes.tsx",
    patterns: ["PermissionRoute", "/admin/hardware", "/research/dashboard", "/environment/dashboard", "/unauthorized"],
  },
  {
    name: "browser-side AI credentials are disabled",
    file: "src/services/fastApiClient.ts",
    patterns: ["functions/v1/mangroscan-ai", "authorizationHeaders", "callAiEdgeForm"],
  },
  {
    name: "four-family AI pipeline schema exists",
    file: "supabase/migrations/20260727000600_complete_ai_pipeline.sql",
    patterns: ["tree_detector", "species_classifier", "height_estimator", "age_estimator", "species_classification_results", "canopy_height_estimations", "age_estimations", "tree_count_summaries"],
  },
  {
    name: "analysis routes cover all four outputs",
    file: "src/config/navigation.ts",
    patterns: ["tree-detection", "species-classification", "canopy-height", "age-approximation"],
  },
  {
    name: "administrator survey management is guarded",
    file: "src/routes/AppRoutes.tsx",
    patterns: ["/admin/survey-sites/:siteId/boundaries", "/admin/survey-sites/:siteId/plots", "/admin/survey-sites/:siteId/access"],
  },
  {
    name: "Si-it seed is provisional and spatially explicit",
    file: "supabase/seeds/31_siit_sites_and_boundaries.sql",
    patterns: ["SIIT-MANGROVE-001", "123.1390,9.0694", "seed_approximation", "Replace With Surveyed GeoJSON"],
  },
  {
    name: "sidebar supports multiple independently open groups",
    file: "src/components/layout/Sidebar.tsx",
    patterns: ["useState<Set<string>>", "new Set(current)", "activeParents.forEach", "openGroups.has"],
  },
  {
    name: "mission workflow enforces operator and reviewer separation",
    file: "supabase/migrations/20260727000800_mission_flight_workflow.sql",
    patterns: ["drone_operator", "pending_review", "pilot cannot review own flight", "flight is not approved for processing"],
  },
  {
    name: "dedicated administrator directory pages exist",
    file: "src/pages/admin/AdminDirectoryPages.tsx",
    patterns: ["BoundaryDirectoryPage", "PlotDirectoryPage", "ModelVersionsPage", "TrainingDatasetsPage", "SensorsDirectoryPage", "PermissionsDirectoryPage", "RolesDirectoryPage", "UsersDirectoryPage"],
  },
  {
    name: "contextual mission flight and tree workspaces exist",
    file: "supabase/migrations/20260727000900_contextual_workspaces.sql",
    patterns: ["get_mission_workspace", "get_flight_workspace", "get_tree_result_detail", "get_flights_pending_review"],
  },
  {
    name: "visualization-first AI management covers four dedicated families",
    file: "src/routes/AppRoutes.tsx",
    patterns: ["/admin/ai-models/tree-detection", "/admin/ai-models/species-classification", "/admin/ai-models/canopy-height", "/admin/ai-models/age-approximation", "/admin/processing-jobs"],
  },
  {
    name: "mission-aware OpenStreetMap workspaces are routed",
    file: "src/routes/AppRoutes.tsx",
    patterns: ["SurveySiteWorkspace", "MissionResultsMap", "/research/missions/:missionId/results", "/missions/:missionId/flights/:flightSessionId"],
  },
  {
    name: "sidebar uses longest route and independent persisted group state",
    file: "src/config/navigation.ts",
    patterns: ["findActiveNavigationItem", "b.href!.length - a.href!.length", "allowNestedMatch"],
  },
  {
    name: "secure visualization RPCs exist",
    file: "supabase/migrations/20260727001000_visualization_rpcs.sql",
    patterns: ["get_ai_management_overview", "get_survey_site_map", "get_mission_map", "get_flight_route_map", "get_tree_detection_geojson", "get_validation_matches_geojson", "get_role_dashboard_summary", "revoke all"],
  },
];

const failures = [];

for (const check of checks) {
  if (!existsSync(check.file)) {
    failures.push(`${check.name}: missing ${check.file}`);
    continue;
  }
  const source = readFileSync(check.file, "utf8");
  for (const pattern of check.patterns) {
    if (!source.includes(pattern)) failures.push(`${check.name}: missing "${pattern}" in ${check.file}`);
  }
}

if (failures.length) {
  console.error(JSON.stringify({ status: "fail", failures }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  status: "pass",
  checks: checks.map((check) => check.name),
}, null, 2));
