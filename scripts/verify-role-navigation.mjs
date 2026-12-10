import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";

const source = async (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const vite = await createServer({
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
  root: process.cwd(),
  server: { middlewareMode: true },
});

try {
  const { APP_ROLE } = await vite.ssrLoadModule("/src/lib/authz.ts");
  const { resolveDefaultRoute } = await vite.ssrLoadModule("/src/lib/defaultRoute.ts");
  const { filterNavigation, flattenNavigation, navigation } = await vite.ssrLoadModule("/src/config/navigation.ts");
  const { createRoleDashboardSummaryLoader } = await vite.ssrLoadModule("/src/services/dashboardSummaryService.ts");
  const { loadWorkspaceData } = await vite.ssrLoadModule("/src/context/workspaceData.ts");

  assert.equal(resolveDefaultRoute(APP_ROLE.systemAdministrator, []), "/admin/dashboard");
  assert.equal(resolveDefaultRoute(APP_ROLE.researcher, ["results.read"]), "/research/dashboard");
  assert.equal(resolveDefaultRoute(APP_ROLE.researcher, ["missions.read"]), "/research/missions");
  assert.equal(resolveDefaultRoute(APP_ROLE.environmentalSpecialist, ["results.read"]), "/environment/dashboard");
  assert.equal(resolveDefaultRoute(APP_ROLE.droneOperator, ["missions.read"]), "/operator/dashboard");
  assert.equal(resolveDefaultRoute("unknown", []), "/unauthorized");

  const seededPermissions = {
    admin: ["ai_services.manage", "ai_models.read", "drones.read", "users.manage", "roles.manage", "audit.read"],
    researcher: ["results.read", "sites.read", "missions.read"],
    specialist: ["results.read", "validation.read", "missions.read"],
    operator: ["missions.read", "flights.create"],
  };
  const roleNavigation = [
    [APP_ROLE.systemAdministrator, seededPermissions.admin, "/admin/dashboard"],
    [APP_ROLE.researcher, seededPermissions.researcher, "/research/dashboard"],
    [APP_ROLE.environmentalSpecialist, seededPermissions.specialist, "/environment/dashboard"],
    [APP_ROLE.droneOperator, seededPermissions.operator, "/operator/dashboard"],
  ];

  for (const [role, permissions, expectedFirstRoute] of roleNavigation) {
    const filtered = filterNavigation(navigation, role, permissions);
    assert.equal(filtered[0]?.href, expectedFirstRoute);
    const dashboards = flattenNavigation(filtered).filter((item) => item.href?.endsWith("/dashboard"));
    assert.equal(dashboards.length, 1);
  }
  const researcherItems = flattenNavigation(filterNavigation(navigation, APP_ROLE.researcher, seededPermissions.researcher));
  assert.ok(researcherItems.some((item) => item.id === "research-survey-planning"));
  assert.ok(researcherItems.every((item) => !item.id.startsWith("admin-")));

  let dashboardRequests = 0;
  let resolveDashboard;
  const dashboardPromise = new Promise((resolve) => { resolveDashboard = resolve; });
  const loadDashboard = createRoleDashboardSummaryLoader(() => {
    dashboardRequests += 1;
    return dashboardPromise;
  });
  const firstDashboardRequest = loadDashboard();
  const duplicateDashboardRequest = loadDashboard();
  assert.strictEqual(firstDashboardRequest, duplicateDashboardRequest);
  assert.equal(dashboardRequests, 1);
  resolveDashboard({});
  await firstDashboardRequest;

  const resourceCalls = new Map();
  const resourceNames = [
    "missions", "surveySites", "drones", "sensors", "batteryPacks", "flightSessions",
    "checklists", "validationSessions", "reports", "speciesReferences", "growthModels",
    "capturedAssets", "processingJobs", "treeObservations",
  ];
  const loaders = Object.fromEntries(resourceNames.map((name) => [name, async () => {
    resourceCalls.set(name, (resourceCalls.get(name) ?? 0) + 1);
    return [];
  }]));
  await loadWorkspaceData(["missions.read", "results.read"], loaders);
  assert.deepEqual([...resourceCalls.keys()].sort(), ["missions", "treeObservations"]);

  const [authContext, appContext, header, mainLayout, routes] = await Promise.all([
    source("src/context/AuthContext.tsx"),
    source("src/context/AppContext.tsx"),
    source("src/components/layout/Header.tsx"),
    source("src/layouts/MainLayout.tsx"),
    source("src/routes/AppRoutes.tsx"),
  ]);
  assert.equal((authContext.match(/authApi\.me\(\)/g) ?? []).length, 1);
  assert.match(appContext, /ensureWorkspaceData/);
  assert.match(appContext, /loadWorkspaceData\(profile\.permissions\)/);
  assert.doesNotMatch(mainLayout, /dataLoading/);
  assert.match(header, /if \(nextOpen\) void refreshNotifications\(\)/);
  assert.match(routes, /resolveDefaultRoute/);
  assert.match(routes, /path="\/admin\/dashboard" element=\{<AdminDashboard\s*\/>\}/);
  assert.match(routes, /path="\/operator\/dashboard" element=\{<OperatorDashboard\s*\/>\}/);

  console.log(JSON.stringify({
    status: "pass",
    checks: [
      "central role and permission-aware default routes",
      "one first dashboard item for each dashboard web role",
      "administrator navigation isolation and researcher survey planning",
      "coalesced role-dashboard overview requests",
      "permission-gated deferred legacy workspace loading",
      "single session-restore identity request and lazy notification listing",
    ],
  }, null, 2));
} finally {
  await vite.close();
}
