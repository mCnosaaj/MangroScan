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
  const { filterNavigation, flattenNavigation, navigation } = await vite.ssrLoadModule("/src/config/navigation.ts");
  const { createMissionDirectoryLoader } = await vite.ssrLoadModule("/src/services/missionDirectoryService.ts");

  const mission = {
    mission_id: "mission-1",
    site_id: "site-1",
    mission_code: "MSN-001",
    mission_title: "Coastal evidence review",
    mission_objective: "Review linked ecological evidence",
    status: "planned",
  };
  let missionCalls = 0;
  let siteCalls = 0;
  const loadDirectory = createMissionDirectoryLoader({
    listMissions: async () => { missionCalls += 1; return [mission]; },
    listSites: async () => { siteCalls += 1; return [{ site_id: "site-1", site_name: "North Coast" }]; },
  });

  const specialistRequest = loadDirectory(["missions.read"]);
  const strictModeReplay = loadDirectory(["missions.read"]);
  assert.strictEqual(specialistRequest, strictModeReplay);
  const specialistDirectory = await specialistRequest;
  assert.equal(missionCalls, 1);
  assert.equal(siteCalls, 0);
  assert.equal(specialistDirectory.rows[0].mission_id, "mission-1");
  assert.equal(specialistDirectory.rows[0].site_name, null);
  assert.equal(specialistDirectory.siteLookup, "not_authorized");

  const researcherDirectory = await loadDirectory(["missions.read", "sites.read"]);
  assert.equal(siteCalls, 1);
  assert.equal(researcherDirectory.rows[0].site_name, "North Coast");

  const siteFailureDirectory = await createMissionDirectoryLoader({
    listMissions: async () => [mission],
    listSites: async () => { throw new Error("site service unavailable"); },
  })(["missions.read", "sites.read"]);
  assert.equal(siteFailureDirectory.rows.length, 1);
  assert.equal(siteFailureDirectory.siteLookup, "unavailable");

  const specialistNavigation = flattenNavigation(filterNavigation(
    navigation,
    APP_ROLE.environmentalSpecialist,
    ["results.read", "missions.read", "validation.read"],
  ));
  assert.equal(specialistNavigation[0].href, "/environment/dashboard");
  assert.ok(specialistNavigation.some((item) => item.href === "/environment/missions"));
  assert.ok(specialistNavigation.every((item) => item.href !== "/research/missions/new"));

  const [missionIndex, missionWorkspace, workflowService, mapService, routes, manual] = await Promise.all([
    source("src/pages/workflow/MissionIndexPage.tsx"),
    source("src/pages/workflow/MissionWorkspacePage.tsx"),
    source("src/services/workflowService.ts"),
    source("src/services/mapVisualizationService.ts"),
    source("src/routes/AppRoutes.tsx"),
    source("docs/FRONTEND_API_MANUAL.md"),
  ]);
  assert.doesNotMatch(missionIndex, /surveyPlanningApi/);
  assert.match(missionIndex, /specialist \? "\/environment"/);
  assert.match(missionIndex, /location\.pathname === "\/research\/missions"/);
  assert.match(missionIndex, /permissions\.includes\("missions\.delete"\)/);
  assert.match(missionIndex, /operationsApi\.deleteMission\(missionToDelete\.mission_id\)/);
  assert.match(missionWorkspace, /mission_team\.manage/);
  assert.match(missionWorkspace, /analyticsPrefix.*missions.*results/);
  assert.match(workflowService, /can\(permissions, "sites\.read"\)/);
  assert.match(workflowService, /can\(permissions, "flights\.read"\)/);
  assert.match(mapService, /permissions\.includes\("sites\.read"\)/);
  assert.match(routes, /path="\/environment\/missions" element=\{<MissionIndex\s*\/>\}/);
  assert.match(routes, /path="\/environment\/missions\/:missionId" element=\{<MissionWorkspace\s*\/>\}/);
  assert.match(routes, /path="\/environment\/missions\/:missionId\/results" element=\{<MissionStatusGuard><MissionResultsMap\s*\/><\/MissionStatusGuard>\}/);
  assert.match(manual, /Environmental Specialist[\s\S]*?Seeded permissions:[^\n]*`missions\.read`/);

  console.log(JSON.stringify({
    status: "pass",
    checks: [
      "MSN-01 remains usable without the ungranted sites.read permission",
      "Strict Mode mission-directory requests are coalesced",
      "site-name lookup failure no longer discards mission records",
      "Specialist mission list, detail, and results routes",
      "read-oriented navigation and management-action permission gates",
      "permission-gated site, flight, media, and map context requests",
    ],
  }, null, 2));
} finally {
  await vite.close();
}
