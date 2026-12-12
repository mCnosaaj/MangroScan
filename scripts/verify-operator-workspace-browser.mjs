import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const port = "5214";
const base = `http://127.0.0.1:${port}`;
const capture = process.env.MANGROSCAN_ACCESS_CAPTURE_DIR;
const before = process.env.MANGROSCAN_OPERATOR_BASELINE === "1";
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", port, "--strictPort"], { stdio: "ignore", windowsHide: true });
const identity = {
  user: { user_id: "fixture-pilot", first_name: "Pilot", last_name: "Fixture", email: "pilot@example.test", is_active: true },
  roles: ["Drone Operator"], permissions: ["missions.read", "sites.read", "flights.read", "drones.read", "media.read", "media.upload", "checklists.submit", "flights.start", "flights.complete"],
  access_token: "operator-fixture-token", expires_at: "2099-01-01T00:00:00Z",
};
const area = { type: "Polygon", coordinates: [[[123.12, 9.07], [123.13, 9.07], [123.13, 9.08], [123.12, 9.08], [123.12, 9.07]]] };
const missions = [
  { mission_id: "active-mission", site_id: "site-a", mission_code: "MSN-01", mission_title: "Canopy Survey", mission_objective: "Collect shoreline canopy evidence.",
    planned_coverage: area, planned_start_at: "2099-01-01T08:00:00Z", status: "in_progress" },
  { mission_id: "second-mission", site_id: "site-b", mission_code: "MSN-02", mission_title: "Revisit Station", mission_objective: "Repeat captures over the monitoring plot.",
    planned_coverage: area, planned_start_at: "2099-01-02T08:00:00Z", status: "approved" },
];
const flights = new Map([
  ["active-mission", { flight_session_id: "active-flight", mission_id: "active-mission", drone_id: "fixture-drone", pilot_user_id: "fixture-pilot", flight_code: "SRT-01", flight_mode: "manual", status: "completed" }],
  ["second-mission", { flight_session_id: "next-flight", mission_id: "second-mission", drone_id: "fixture-drone", pilot_user_id: "fixture-pilot", flight_code: "SRT-02", flight_mode: "autonomous", status: "planned" }],
]);
const sites = [{ site_id: "site-a", site_name: "North station", boundaries: [] }, { site_id: "site-b", site_name: "South station", boundaries: [] }];
const drone = { drone_id: "fixture-drone", drone_name: "Canopy aircraft", status: "available" };

let browser;
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await fetch(base).then((response) => response.ok).catch(() => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 125));
  }
  if (capture) await mkdir(capture, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
  for (const width of before ? [390, 1440] : [360, 390, 768, 1024, 1440, 1920]) {
    const page = await browser.newPage({ viewport: { width, height: width < 768 ? 844 : 1000 } });
    const flightLists = new Set();
    let nextStatus = "planned";
    let aborts = 0;
    await page.route("**/api/v1/**", (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.split("/api/v1")[1];
      const send = (data) => route.fulfill({ json: { data } });
      if (path === "/health") return url.port === "8001"
        ? route.fulfill({ json: { status: "healthy", models_loaded: { detection: true } } })
        : send({ status: "ok", db: "ok", storage: "ok", queue: "ok" });
      if (path === "/auth/login" || path === "/auth/me") return send(identity);
      if (path === "/missions") return send(missions);
      const missionDetail = missions.find((mission) => path === `/missions/${mission.mission_id}`);
      if (missionDetail) return send({ mission: missionDetail, team: [], flight_summary: {} });
      if (path === "/sites") return send(sites);
      if (path.startsWith("/sites/")) return send({ site: sites.find((site) => path.endsWith(site.site_id)), counts: {} });
      if (path === "/drones") return send([drone]);
      if (path === "/drones/fixture-drone") return send({ drone, sensors: [{ sensor_id: "camera", sensor_name: "Survey camera", status: "active", calibration_required: true }] });
      for (const [missionId, flight] of flights) {
        if (path === `/missions/${missionId}/flights`) {
          flightLists.add(missionId);
          return send([flight]);
        }
        if (path === `/flights/${flight.flight_session_id}`) return send({ flight: missionId === "second-mission" ? { ...flight, status: nextStatus } : flight,
          checklists: missionId === "second-mission" ? [
            { checklist_id: "old-checklist", checklist_type: "pre_flight", overall_status: "passed", created_at: "2099-01-01T08:00:00Z" },
            { checklist_id: "latest-checklist", checklist_type: "pre_flight", overall_status: "failed", created_at: "2099-01-01T08:15:00Z" },
          ] : [], waypoints: [], media_count: flight.status === "completed" ? 1 : 0 });
        if (path === `/flights/${flight.flight_session_id}/media`) return send(flight.status === "completed" ? [
          { media_asset_id: "capture", file_name: "shoreline.jpg", processing_status: "queued", quality_status: "pending" },
        ] : []);
      }
      if (path === "/flights/next-flight/fail") {
        aborts++;
        assert.equal(route.request().postDataJSON().reason, "Rain entered the survey area.");
        nextStatus = "aborted";
        return send({ status: nextStatus });
      }
      return send([]);
    });
    await page.goto(`${base}/login`);
    await page.getByLabel("Email address").fill(identity.user.email);
    await page.getByLabel("Password", { exact: true }).fill("Fixture42!");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/operator/dashboard");
    await page.getByRole("heading", { name: "Canopy Survey", exact: true }).waitFor();
    if (!before) await page.getByText("shoreline.jpg", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (capture) await page.screenshot({ path: join(capture, `operator-dashboard-${width}.png`), fullPage: true });
    if (before || ![390, 1440].includes(width)) { await page.close(); continue; }
    await page.getByText("shoreline.jpg", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Upload captures", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: /Revisit Station/ }).click();
    await page.getByRole("heading", { name: "Revisit Station", exact: true }).waitFor();
    await page.getByText("Pre-flight checklist failed", { exact: true }).waitFor();
    await page.getByRole("link", { name: "Open checklist" }).waitFor();
    await page.getByText("Canopy aircraft", { exact: true }).waitFor();
    await page.getByText("Survey camera", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Upload captures", exact: true }).count(), 0);
    assert.deepEqual([...flightLists].sort(), ["active-mission", "second-mission"]);
    await page.getByRole("link", { name: "Open checklist" }).click();
    await page.waitForURL("**/missions/second-mission/flights/next-flight");
    await page.getByRole("heading", { name: "SRT-02", exact: true }).waitFor();
    await page.getByText("Pre-flight checklist failed", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Start flight", exact: true }).count(), 0);
    nextStatus = "flying";
    await page.reload();
    await page.getByRole("button", { name: "Abort flight", exact: true }).click();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    assert.equal(aborts, 0);
    await page.getByRole("button", { name: "Abort flight", exact: true }).click();
    await page.getByLabel("Reason for aborting").fill("Rain entered the survey area.");
    await page.getByRole("button", { name: "Confirm abort" }).click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.equal(aborts, 1);
    await page.close();
  }
  console.log(before ? "Captured the earlier operator dashboard." : "Operator dashboard passed six widths and assignment switching, flight readiness, and contextual upload at 390 and 1440 px.");
} finally {
  await browser?.close();
  server.kill();
}
