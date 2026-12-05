import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const host = "127.0.0.1";
const port = "5191";
const baseUrl = `http://${host}:${port}`;
const buildOutput = process.env.ROLE_UI_BUILD_DIR ?? "dist";
const captureDir = process.env.ROLE_UI_CAPTURE_DIR;
const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const failures = [];
if (captureDir) await mkdir(captureDir, { recursive: true });

const identities = {
  "browser.admin@example.test": {
    user: { user_id: "user-admin", first_name: "Amina", last_name: "Administrator", email: "browser.admin@example.test", is_active: true },
    roles: ["System Administrator"],
    permissions: ["ai_services.manage", "ai_models.read", "ai_models.manage", "roles.manage", "permissions.manage"],
  },
  "browser.researcher@example.test": {
    user: { user_id: "user-researcher", first_name: "Rina", last_name: "Researcher", email: "browser.researcher@example.test", is_active: true },
    roles: ["Researcher"],
    permissions: ["results.read"],
  },
  "browser.specialist@example.test": {
    user: { user_id: "user-specialist", first_name: "Elena", last_name: "Specialist", email: "browser.specialist@example.test", is_active: true },
    roles: ["Environmental Specialist"],
    permissions: ["results.read", "missions.read", "validation.read"],
  },
};

const overview = {
  missions: { total: 3, by_status: { planned: 1, in_progress: 1, completed: 1, cancelled: 0, failed: 0 } },
  trees: { total: 128, validated: 96, unvalidated: 30, rejected: 2 },
  species: { distinct: 4 },
  validation: { sessions: 6, open_sessions: 2, completed_sessions: 4, ground_truth_records: 54 },
  processing: { jobs: 8, queued: 1, running: 1, completed: 6, failed: 0, cancelled: 0 },
};

const missions = [{
  mission_id: "mission-1",
  site_id: "site-1",
  mission_code: "MSN-BROWSER-001",
  mission_title: "Estuary health survey",
  mission_objective: "Review mission-linked ecological evidence.",
  planned_start_at: "2026-08-25T01:00:00Z",
  status: "in_progress",
  coverage_target_hectares: 12.5,
}];

const roles = [
  {
    role_id: "role-admin",
    role_name: "System Administrator",
    role_code: "system_administrator",
    description: "System administration",
    is_system_role: true,
  },
  {
    role_id: "role-specialist",
    organization_id: "organization-1",
    role_name: "Environmental Review Team",
    role_code: "environmental_review_team",
    description: "Organization-scoped ecological review access",
    is_system_role: false,
  },
];

const permissions = [
  { permission_id: "permission-roles", permission_code: "roles.manage", permission_name: "Manage roles" },
  { permission_id: "permission-permissions", permission_code: "permissions.manage", permission_name: "Manage permissions" },
];

const initialDatasets = [{
  training_dataset_id: "dataset-1",
  dataset_name: "Coastal crown labels",
  dataset_type: "species_classification",
  source: "mission_media",
  description: "Mission-linked crown labels for model evaluation.",
  version_label: "v1",
  item_count: 4,
  created_at: "2026-08-20T02:00:00Z",
}];

const initialProjects = [{
  annotation_project_id: "project-1",
  name: "Estuary annotation review",
  dataset_type: "species_classification",
  mission_id: "mission-1",
  status: "active",
  item_count: 4,
  object_count: 18,
  created_at: "2026-08-21T02:00:00Z",
}];

const validationSession = {
  validation_session_id: "validation-1",
  mission_id: "mission-1",
  site_id: "site-1",
  plot_id: null,
  validated_by: "user-specialist",
  validation_date: "2026-08-25",
  method: "expert_review",
  status: "open",
  notes: "Review canonical mission evidence.",
  completed_at: null,
  completed_by: null,
  created_at: "2026-08-25T02:00:00Z",
  updated_at: "2026-08-25T02:00:00Z",
};

const validationScopes = {
  missions: [{
    mission_id: "mission-1",
    mission_code: "MSN-BROWSER-001",
    mission_title: "Estuary health survey",
    status: "in_progress",
    site: { site_id: "site-1", site_code: "SITE-001", site_name: "Estuary monitoring site" },
    plots: [],
  }],
  species: [],
  assignees: [{ user_id: "user-specialist", display_name: "Elena Specialist", position_title: "Environmental Specialist" }],
  sessions: [validationSession],
};

const validationWorkspace = {
  context: {
    session: validationSession,
    mission: { mission_id: "mission-1", mission_code: "MSN-BROWSER-001", mission_title: "Estuary health survey", status: "in_progress" },
    site: { site_id: "site-1", site_code: "SITE-001", site_name: "Estuary monitoring site" },
    plot: null,
    validator: { user_id: "user-specialist", display_name: "Elena Specialist", position_title: "Environmental Specialist" },
  },
  observations: [],
  ground_truth_records: [],
  matches: [],
  metrics: [],
  layers: [],
};

const server = spawn(process.execPath, [
  "node_modules/vite/bin/vite.js",
  "preview",
  "--outDir",
  buildOutput,
  "--host",
  host,
  "--port",
  port,
], { cwd: process.cwd(), stdio: "ignore" });

const settle = (milliseconds = 250) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForPreview() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      if ((await fetch(baseUrl)).ok) return;
    } catch {
      // Vite preview is still starting.
    }
    await settle();
  }
  throw new Error(`Vite preview did not start at ${baseUrl}.`);
}

function json(route, data, status = 200) {
  return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
}

async function createRolePage(browser, label) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const requests = [];
  const datasets = structuredClone(initialDatasets);
  const projects = structuredClone(initialProjects);
  let rolePermissionIds = new Set(["permission-roles"]);
  let expectedToken = "";

  page.on("pageerror", (error) => failures.push(`${label} runtime: ${error.message}`));
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api\/v1/, "");
    requests.push({ method: request.method(), path });

    if (!["/health", "/meta/capabilities", "/auth/login"].includes(path)) {
      const authorization = await request.headerValue("authorization");
      if (!expectedToken || authorization !== `Bearer ${expectedToken}`) {
        failures.push(`${label}: ${request.method()} ${path} did not use the authenticated role token`);
      }
    }

    if (request.method() === "GET" && path === "/health") {
      return json(route, { data: { status: "ok", db: "ok", storage: "ok", queue: "ok", time: "2026-08-25T02:00:00Z" } });
    }
    if (request.method() === "GET" && path === "/meta/capabilities") {
      return json(route, { data: { api_version: "v1", features: {}, limits: {} } });
    }
    if (request.method() === "POST" && path === "/auth/login") {
      const body = request.postDataJSON();
      const identity = identities[body.email];
      assert.ok(identity, `${label}: unknown test identity ${body.email}`);
      assert.equal(body.device_name, "MangroScan Web");
      expectedToken = `browser-token-${identity.user.user_id}`;
      return json(route, { data: {
        ...identity,
        access_token: expectedToken,
        expires_at: "2099-01-01T00:00:00Z",
      } });
    }
    if (request.method() === "GET" && path === "/admin/ai-services") {
      return json(route, { data: {
        services: [],
        models: { total: 0, deployed: 0, versions: 0 },
        jobs: { total: 0, queued: 0, running: 0, completed: 0, failed: 0 },
      } });
    }
    if (request.method() === "GET" && path === "/dashboard/overview") return json(route, { data: overview });
    if (request.method() === "GET" && path === "/roles") return json(route, { data: roles });
    if (request.method() === "GET" && path === "/permissions") return json(route, { data: permissions });
    if (request.method() === "GET" && path === "/roles/role-specialist/permissions") {
      return json(route, { data: {
        role_id: "role-specialist",
        permissions: permissions.filter((permission) => rolePermissionIds.has(permission.permission_id)),
      } });
    }
    if (request.method() === "PUT" && path === "/roles/role-specialist/permissions") {
      const body = request.postDataJSON();
      assert.deepEqual([...body.permission_ids].sort(), [...new Set(body.permission_ids)].sort(), "administrator: RBAC-04 submitted duplicate permission IDs");
      rolePermissionIds = new Set(body.permission_ids);
      return json(route, { data: {
        role_id: "role-specialist",
        permissions: permissions.filter((permission) => rolePermissionIds.has(permission.permission_id)),
      } });
    }
    if (request.method() === "GET" && path === "/missions") return json(route, { data: missions });
    if (request.method() === "GET" && path === "/training-datasets") return json(route, { data: datasets });
    if (request.method() === "POST" && path === "/training-datasets") {
      const body = request.postDataJSON();
      const created = { training_dataset_id: "dataset-2", ...body, item_count: 0, created_at: "2026-08-25T03:00:00Z" };
      datasets.push(created);
      return json(route, { data: created }, 201);
    }
    if (request.method() === "POST" && path === "/training-datasets/dataset-1/items") {
      return json(route, { data: { dataset_item_id: "item-1", training_dataset_id: "dataset-1", ...request.postDataJSON(), created_at: "2026-08-25T03:05:00Z" } }, 201);
    }
    if (request.method() === "GET" && path === "/annotation/projects") return json(route, { data: projects });
    if (request.method() === "POST" && path === "/annotation/projects") {
      const body = request.postDataJSON();
      const created = { annotation_project_id: "project-2", ...body, item_count: 0, object_count: 0, created_at: "2026-08-25T03:10:00Z" };
      projects.push(created);
      return json(route, { data: created }, 201);
    }
    if (request.method() === "PUT" && path === "/annotation/items/item-1/objects") {
      return json(route, { data: { count: request.postDataJSON().objects.length } });
    }
    if (request.method() === "POST" && path === "/annotation/projects/project-1/exports") {
      return json(route, { data: { export_id: "export-1", file_name: "estuary-annotations.coco.json", storage_key: "private/never-render-this-key", status: "completed" } }, 201);
    }
    if (request.method() === "GET" && path === "/validation/scopes") return json(route, { data: validationScopes });
    if (request.method() === "GET" && path === "/validation-sessions") return json(route, { data: [validationSession] });
    if (request.method() === "GET" && path === "/validation-sessions/validation-1") return json(route, { data: validationWorkspace });
    if (request.method() === "GET" && path === "/user/settings") return json(route, { data: null });
    if (request.method() === "PUT" && path === "/user/settings") {
      return json(route, { data: request.postDataJSON() });
    }

    failures.push(`${label}: unexpected ${request.method()} ${path}`);
    return json(route, { message: "Unexpected browser-test request." }, 404);
  });

  return { context, page, requests };
}

async function signIn(page, email, expectedHeading, expectedPath) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email address").fill(email);
  await page.locator('input[type="password"]').fill("browser-test-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: expectedHeading }).waitFor({ timeout: 15_000 });
  assert.equal(new URL(page.url()).pathname, expectedPath);

  const navigation = page.getByRole("navigation", { name: "Primary navigation" });
  assert.equal(await navigation.getByRole("link").first().innerText(), "Dashboard");
}

function assertRequest(requests, method, path, message) {
  assert.ok(requests.some((request) => request.method === method && request.path === path), message);
}

try {
  await waitForPreview();
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  try {
    {
      const { context, page, requests } = await createRolePage(browser, "administrator");
      await signIn(page, "browser.admin@example.test", "Administration dashboard", "/admin/dashboard");
      await page.getByRole("region", { name: "Authorized administration modules" }).waitFor();
      await page.getByRole("link", { name: /Access control/i }).click();
      await page.getByRole("heading", { name: "Roles and access profiles" }).waitFor();
      await page.getByRole("button", { name: "Review Environmental Review Team" }).click();
      const rolePermissionRegion = page.getByLabel("Permissions for Environmental Review Team");
      await rolePermissionRegion.waitFor();
      const rolesPermission = rolePermissionRegion.getByRole("checkbox", { name: "roles.manage" });
      const catalogPermission = rolePermissionRegion.getByRole("checkbox", { name: "permissions.manage" });
      assert.equal(await rolesPermission.isChecked(), true, "administrator: RBAC-05 assignment was not pre-checked");
      assert.equal(await catalogPermission.isChecked(), false, "administrator: an unassigned catalog permission was incorrectly checked");
      assert.equal(await rolesPermission.isDisabled(), true, "administrator: view mode must be read-only");
      if (captureDir) await page.screenshot({ path: `${captureDir}/role-permissions-view.png`, fullPage: true });

      await page.getByRole("button", { name: "Edit permissions" }).click();
      await catalogPermission.check();
      await page.getByRole("button", { name: "Review changes" }).click();
      const confirmation = page.getByRole("dialog", { name: "Update permissions for Environmental Review Team?" });
      await confirmation.waitFor();
      await confirmation.getByText("Manage permissions", { exact: true }).waitFor();
      if (captureDir) await page.screenshot({ path: `${captureDir}/role-permissions-confirmation.png`, fullPage: true });
      await confirmation.getByRole("button", { name: "Confirm changes" }).click();
      await page.getByText("Permissions for Environmental Review Team were updated and verified.").waitFor();
      assert.equal(await catalogPermission.isChecked(), true, "administrator: server-confirmed assignment was not retained after save");

      await page.getByRole("button", { name: "Edit permissions" }).click();
      await rolesPermission.uncheck();
      await page.getByRole("button", { name: "Cancel" }).click();
      assert.equal(await rolesPermission.isChecked(), true, "administrator: Cancel did not restore the server-confirmed assignment set");
      assert.equal(await catalogPermission.isChecked(), true, "administrator: Cancel changed an unchanged assignment");

      assertRequest(requests, "GET", "/admin/ai-services", "administrator: AISVC-01 was not requested");
      assertRequest(requests, "GET", "/roles", "administrator: RBAC-01 was not requested");
      assertRequest(requests, "GET", "/permissions", "administrator: RBAC-02 was not requested");
      assertRequest(requests, "PUT", "/roles/role-specialist/permissions", "administrator: RBAC-04 replacement was not requested");
      assert.equal(
        requests.filter((request) => request.method === "GET" && request.path === "/roles/role-specialist/permissions").length,
        2,
        "administrator: RBAC-05 must load initially and read back after replacement",
      );

      await page.getByRole("button", { name: "AI & Analysis" }).click();
      await page.getByRole("link", { name: "Training Datasets" }).click();
      await page.getByRole("heading", { name: "Training data and annotations" }).waitFor();
      await page.locator("tbody strong").filter({ hasText: "Coastal crown labels" }).first().waitFor();
      await page.locator("tbody strong").filter({ hasText: "Estuary annotation review" }).first().waitFor();

      await page.getByRole("button", { name: "New dataset" }).click();
      const datasetDialog = page.getByRole("dialog", { name: "Create training dataset" });
      await datasetDialog.getByLabel("Dataset name").fill("Mangrove canopy benchmark");
      await datasetDialog.getByLabel("Dataset type").fill("tree_detection");
      await datasetDialog.getByLabel("Source").fill("validated_mission_media");
      await datasetDialog.getByRole("textbox", { name: "Dataset description", exact: true })
        .fill("Validated mission-linked canopy observations.");
      await datasetDialog.getByRole("button", { name: "Create dataset" }).click();
      await page.getByText("Mangrove canopy benchmark was added to the dataset registry.").waitFor();

      await page.getByRole("button", { name: "New project" }).click();
      const projectDialog = page.getByRole("dialog", { name: "Create annotation project" });
      await projectDialog.getByLabel("Project name").fill("Canopy benchmark annotations");
      await projectDialog.getByLabel("Dataset type").fill("tree_detection");
      await projectDialog.getByLabel("Status").selectOption("draft");
      await projectDialog.getByRole("button", { name: "Create project" }).click();
      await page.getByText("Canopy benchmark annotations was added to the annotation queue.").waitFor();

      await page.getByLabel("Label file path").fill("labels/mission-1/crowns.geojson");
      await page.getByLabel("Label format").fill("geojson");
      await page.getByRole("button", { name: "Attach sample" }).click();
      await page.getByText("Dataset item item-1 was attached and is ready for annotation.").waitFor();
      await page.getByLabel("Objects JSON").fill('[{"class_id":"rhizophora","bbox":[10,20,40,50]}]');
      await page.getByRole("button", { name: "Replace objects" }).click();
      await page.getByText("1 annotation object saved transactionally for this item.").waitFor();
      await page.getByRole("button", { name: "Create private export" }).click();
      await page.getByText("estuary-annotations.coco.json was created as export export-1. The private storage path remains server-side.").waitFor();
      assert.equal(await page.getByText("private/never-render-this-key", { exact: false }).count(), 0);

      for (const [method, path, endpoint] of [
        ["GET", "/training-datasets", "DATASET-01"],
        ["POST", "/training-datasets", "DATASET-02"],
        ["POST", "/training-datasets/dataset-1/items", "DATASET-03"],
        ["GET", "/annotation/projects", "ANN-01"],
        ["POST", "/annotation/projects", "ANN-02"],
        ["PUT", "/annotation/items/item-1/objects", "ANN-03"],
        ["POST", "/annotation/projects/project-1/exports", "ANN-04"],
      ]) assertRequest(requests, method, path, `administrator: ${endpoint} was not requested`);
      await context.close();
    }

    {
      const { context, page, requests } = await createRolePage(browser, "researcher");
      await signIn(page, "browser.researcher@example.test", "Research dashboard", "/research/dashboard");
      await page.getByRole("region", { name: "Evidence overview" }).waitFor();
      assertRequest(requests, "GET", "/dashboard/overview", "researcher: DASH-01 was not requested");
      assert.equal(requests.some((request) => request.path === "/admin/ai-services"), false);
      await context.close();
    }

    {
      const { context, page, requests } = await createRolePage(browser, "specialist");
      await signIn(page, "browser.specialist@example.test", "Environmental dashboard", "/environment/dashboard");
      const specialistLinks = await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link").allInnerTexts();
      assert.equal(specialistLinks[1], "Missions");

      await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Missions" }).click();
      await page.getByRole("heading", { name: "Mission context" }).waitFor();
      await page.getByText("Estuary health survey", { exact: true }).waitFor();
      assert.equal(await page.getByRole("link", { name: /create mission/i }).count(), 0);
      assertRequest(requests, "GET", "/missions", "specialist: MSN-01 was not requested");
      assert.equal(requests.some((request) => request.path === "/sites"), false, "specialist: SITE-01 must not be requested without sites.read");

      await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Ground-Truth Validation" }).click();
      await page.getByRole("heading", { name: "Validation Sessions" }).waitFor();
      await page.getByText("MSN-BROWSER-001 validation", { exact: true }).waitFor();
      assert.equal(await page.getByRole("link", { name: "Create validation session" }).count(), 0);
      await page.getByRole("link", { name: "Open session", exact: true }).click();
      await page.getByRole("heading", { name: "MSN-BROWSER-001 validation" }).waitFor();
      await page.getByText("Estuary monitoring site · MSN-BROWSER-001", { exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "Save ground-truth record" }).isDisabled(), true);
      assert.equal(await page.getByRole("button", { name: "Save correction" }).isDisabled(), true);
      assertRequest(requests, "GET", "/validation/scopes", "specialist: VAL-01 was not requested");
      assertRequest(requests, "GET", "/validation-sessions", "specialist: VAL-02 was not requested");
      assertRequest(requests, "GET", "/validation-sessions/validation-1", "specialist: VAL-03 was not requested");

      await page.getByRole("button", { name: "All sessions" }).click();
      await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Dashboard" }).click();
      await page.getByRole("heading", { name: "Environmental dashboard" }).waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 1, `specialist mobile: horizontal overflow ${overflow}px`);
      await context.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
}

if (failures.length) {
  console.error(JSON.stringify({ status: "fail", failures }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  status: "pass",
  checks: [
    "contract-shaped login and role-specific default routes",
    "Dashboard-first navigation for Administrator, Researcher, and Environmental Specialist",
    "Administrator AISVC-01 dashboard and RBAC-05 preload/edit/diff/RBAC-04/read-back journey",
    "Administrator DATASET-01..03 and ANN-01..04 browser lifecycle without exposing private storage keys",
    "Researcher and Environmental Specialist DASH-01 evidence",
    "Environmental Specialist MSN-01 directory without SITE-01 or mission-creation controls",
    "Environmental Specialist VAL-01..03 session directory and read-only validation workspace",
    "Environmental Specialist mobile dashboard without horizontal overflow",
    "no unexpected API requests",
  ],
}, null, 2));
