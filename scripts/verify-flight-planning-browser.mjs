import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const port = "5210";
const base = `http://127.0.0.1:${port}`;
const baseline = process.env.MANGROSCAN_MISSION_BASELINE_DIR;
const capture = process.env.MANGROSCAN_ACCESS_CAPTURE_DIR;
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", port, "--strictPort",
  ...(baseline ? ["--outDir", baseline] : [])], { stdio: "ignore", windowsHide: true });
const user = { user_id: "researcher", first_name: "Sam", last_name: "Fixture", email: "sam@example.test", is_active: true };
const identity = { user, roles: ["Researcher"], permissions: ["sites.read", "missions.read", "missions.create", "mission_team.manage", "flights.read", "flights.create", "flights.update"],
  access_token: "fixture-token", expires_at: "2099-01-01T00:00:00Z" };
const polygon = { type: "Polygon", coordinates: [[[123.12, 9.07], [123.13, 9.07], [123.13, 9.08], [123.12, 9.08], [123.12, 9.07]]] };
const site = { site_id: "fixture-site", site_name: "Mangrove field station", site_code: "DUM-01", province: "Negros Oriental", city_municipality: "Dumaguete",
  center_point: { type: "Point", coordinates: [123.125, 9.075] }, boundaries: [{ boundary_id: "fixture-area", boundary_name: "Survey area", boundary_type: "survey_area", boundary_geom: polygon }], plots: [] };
const candidates = [
  { user_id: "researcher", name: "Sam Fixture", roles: [{ code: "researcher", name: "Researcher" }] },
  { user_id: "pilot", name: "Pilot Fixture", roles: [{ code: "drone_operator", name: "Drone operator" }] },
  { user_id: "specialist", name: "Specialist Fixture", roles: [{ code: "environmental_specialist", name: "Environmental specialist" }] },
];
const lookups = { sites: [site], team_candidates: candidates, sensors: [], batteries: [], drones: [{ drone_id: "aircraft", drone_name: "Field drone", manufacturer: "Fixture", model: "Survey", status: "available" }] };

let browser;
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await fetch(base).then((response) => response.ok).catch(() => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 125));
  }
  if (capture) await mkdir(capture, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
  for (const width of [390, 1440]) {
    let mission;
    const plans = [];
    const writes = [];
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 1000 } });
    await page.route("**/api/v1/**", (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.split("/api/v1")[1];
      const method = route.request().method();
      const send = (data, status = 200) => route.fulfill({ json: { data }, status });
      if (path === "/health") return url.port === "8001"
        ? route.fulfill({ json: { status: "healthy", models_loaded: { detection: true } } })
        : send({ status: "ok", db: "ok", storage: "ok", queue: "ok" });
      if (path === "/auth/login" || path === "/auth/me") return send(identity);
      if (path === "/lookups") return send(lookups);
      if (path === "/sites") return send([site]);
      if (path === "/sites/fixture-site") return send({ site, counts: {} });
      if (path.endsWith("/plots") || path === "/sensors" || path === "/batteries") return send([]);
      if (path.endsWith("/boundaries")) return send(site.boundaries);
      if (path === "/missions" && method === "POST") {
        const body = route.request().postDataJSON();
        assert.deepEqual(body.planned_coverage, polygon);
        mission = { ...body, mission_id: "fixture-mission", status: "planned" };
        return send(mission, 201);
      }
      if (path === "/missions") return send(mission ? [mission] : []);
      if (path === "/missions/fixture-mission") return send({ mission, team: [], flight_summary: {} });
      if (path === "/missions/fixture-mission/flights" && method === "POST") {
        const body = route.request().postDataJSON();
        writes.push(body);
        const flight = { ...body, flight_session_id: `fixture-${body.flight_mode}`, mission_id: "fixture-mission", status: "planned", quality_status: "pending" };
        plans.push(flight);
        return send(flight, 201);
      }
      if (path === "/missions/fixture-mission/flights") return send(plans);
      if (path === "/flights/fixture-autonomous") {
        const flight = plans[1];
        if (method === "PATCH") {
          const body = route.request().postDataJSON();
          assert.equal(body.waypoints, undefined);
          Object.assign(flight, body);
          return send(flight);
        }
        return send({ flight, waypoints: flight.waypoints, checklists: [], waypoint_count: flight.waypoints.length, media_count: 0 });
      }
      return send([]);
    });
    await page.goto(`${base}/login`);
    await page.getByLabel("Email address").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill("Fixture42!");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL((url) => url.pathname !== "/login");
    await page.goto(`${base}/research/missions/new?site=fixture-site`);
    const next = page.getByRole("button", { name: "Continue", exact: true });
    await next.click();
    await page.getByLabel("Mission code").fill("SURVEY-01");
    await page.getByLabel("Mission title").fill("Canopy survey");
    await page.getByRole("textbox", { name: "Mission objective", exact: true }).fill("Capture canopy and survey edge evidence.");
    const date = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    await page.getByLabel("Planned start", { exact: true }).fill(`${date}T08:00`);
    await page.getByLabel("Planned end", { exact: true }).fill(`${date}T11:00`);
    await next.click();
    await page.getByRole("button", { name: "Use entire site boundary" }).click();
    await next.click();
    await page.getByLabel("Drone Operator", { exact: true }).selectOption("pilot");
    await page.getByLabel("Environmental Specialist", { exact: true }).selectOption("specialist");
    await next.click();
    await page.locator(".resource-card-grid button.resource-card").click();
    await next.click();
    await next.click();

    const mode = page.getByLabel("Flight mode", { exact: true });
    await mode.selectOption("manual");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (capture) await page.screenshot({ path: join(capture, `mission-manual-${width}.png`), fullPage: true });
    if (baseline) { await page.close(); continue; }
    assert.equal(await page.getByTestId("geometry-editor").count(), 0);
    assert.equal(await page.getByLabel("Sortie altitude").count(), 0);
    await page.getByLabel("Sortie code").fill("MAN-01");
    await page.getByRole("textbox", { name: "Flight objective", exact: true }).fill("Collect manual coverage imagery.");
    await page.getByLabel("Sortie planned start").fill(`${date}T08:15`);
    await page.getByRole("button", { name: "Add planned flight" }).click();
    await page.getByRole("button", { name: "Edit MAN-01" }).waitFor();

    await mode.selectOption("autonomous");
    await page.getByLabel("Sortie code").fill("AUT-01");
    await page.getByRole("textbox", { name: "Flight objective", exact: true }).fill("Plan two canopy capture positions.");
    await page.getByRole("button", { name: "Add planned flight" }).click();
    await page.getByText(/at least two distinct locations/).waitFor();
    const editor = page.getByTestId("geometry-editor");
    await editor.getByText("Locate and edit using coordinates").click();
    const add = editor.getByRole("group", { name: "Add waypoint", exact: true });
    for (const [longitude, latitude] of [[123.122, 9.072], [123.128, 9.078]]) {
      await add.getByLabel("Latitude").fill(`${latitude}`);
      await add.getByLabel("Longitude").fill(`${longitude}`);
      await add.getByRole("button", { name: "Add waypoint" }).click();
    }
    await mode.selectOption("manual");
    await mode.selectOption("autonomous");
    await editor.getByText("2 waypoints", { exact: true }).waitFor();
    await page.getByLabel(/Speed \(meters per second\)/).fill("3.5");
    if (capture) await page.screenshot({ path: join(capture, `mission-autonomous-${width}.png`), fullPage: true });
    await page.getByRole("button", { name: "Add planned flight" }).click();
    await next.click();
    await page.getByRole("button", { name: "Create Mission", exact: true }).click();
    await page.waitForURL("**/research/missions/fixture-mission");
    assert.equal(writes.length, 2);
    assert.equal(writes[0].flight_mode, "manual");
    assert.equal(writes[0].waypoints, undefined);
    assert.equal(writes[0].planned_altitude_meters, undefined);
    assert.deepEqual(writes[1].waypoints.map((waypoint) => [waypoint.sequence_no, waypoint.speed_mps, waypoint.location.coordinates]),
      [[0, 3.5, [123.122, 9.072]], [1, 3.5, [123.128, 9.078]]]);
    await page.goto(`${base}/missions/fixture-mission/flights/fixture-autonomous`);
    await page.getByRole("button", { name: "Edit flight", exact: true }).click();
    assert.equal(await mode.inputValue(), "autonomous");
    await editor.getByText("2 waypoints", { exact: true }).waitFor();
    await mode.selectOption("manual");
    await page.getByRole("button", { name: "Save flight plan" }).click();
    await page.getByText("Manual flight", { exact: true }).waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Edit flight", exact: true }).click();
    assert.equal(await mode.inputValue(), "manual");
    await mode.selectOption("autonomous");
    await editor.getByText("2 waypoints", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Save flight plan" }).click();
    await page.getByText("2 planned waypoints", { exact: true }).waitFor();
    await page.close();
  }
  console.log(baseline ? "Captured the earlier mission flight planner." : "Manual and autonomous plan creation, mode switches, stored waypoint readback, and flight editing passed at 390 and 1440 px.");
} finally {
  await browser?.close();
  server.kill();
}
