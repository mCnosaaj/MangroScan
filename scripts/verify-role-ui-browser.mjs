import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const host = "127.0.0.1";
const port = "5191";
const baseUrl = `http://${host}:${port}`;
const buildOutput = process.env.ROLE_UI_BUILD_DIR ?? "dist";
const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const failures = [];

const identities = {
  "browser.admin@example.test": {
    user: { user_id: "user-admin", first_name: "Amina", last_name: "Administrator", email: "browser.admin@example.test", is_active: true },
    roles: ["System Administrator"],
    permissions: ["ai_services.manage", "roles.manage", "permissions.manage"],
  },
  "browser.researcher@example.test": {
    user: { user_id: "user-researcher", first_name: "Rina", last_name: "Researcher", email: "browser.researcher@example.test", is_active: true },
    roles: ["Researcher"],
    permissions: ["results.read"],
  },
  "browser.specialist@example.test": {
    user: { user_id: "user-specialist", first_name: "Elena", last_name: "Specialist", email: "browser.specialist@example.test", is_active: true },
    roles: ["Environmental Specialist"],
    permissions: ["results.read", "missions.read"],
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

const roles = [{
  role_id: "role-admin",
  role_name: "System Administrator",
  role_code: "system_administrator",
  description: "System administration",
  is_system_role: true,
}];

const permissions = [
  { permission_id: "permission-roles", permission_code: "roles.manage", permission_name: "Manage roles" },
  { permission_id: "permission-permissions", permission_code: "permissions.manage", permission_name: "Manage permissions" },
];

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

  page.on("pageerror", (error) => failures.push(`${label} runtime: ${error.message}`));
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api\/v1/, "");
    requests.push({ method: request.method(), path });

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
      return json(route, { data: {
        ...identity,
        access_token: `browser-token-${identity.user.user_id}`,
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
    if (request.method() === "GET" && path === "/missions") return json(route, { data: missions });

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
      await page.getByRole("button", { name: "Review" }).click();
      await page.getByText("Current assignments are unavailable", { exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: /save permissions/i }).count(), 0);
      assertRequest(requests, "GET", "/admin/ai-services", "administrator: AISVC-01 was not requested");
      assertRequest(requests, "GET", "/roles", "administrator: RBAC-01 was not requested");
      assertRequest(requests, "GET", "/permissions", "administrator: RBAC-02 was not requested");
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
    "Administrator AISVC-01 dashboard and safe RBAC read-contract blocker",
    "Researcher and Environmental Specialist DASH-01 evidence",
    "Environmental Specialist MSN-01 directory without SITE-01 or mission-creation controls",
    "Environmental Specialist mobile dashboard without horizontal overflow",
    "no unexpected API requests",
  ],
}, null, 2));
