import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const workspace = process.env.MANGROSCAN_MANUAL_CAPTURE_DIR;
if (!workspace) throw new Error("Set MANGROSCAN_MANUAL_CAPTURE_DIR to a review directory.");
const web = process.env.MANGROSCAN_MANUAL_WEB ?? "http://127.0.0.1:5240";
const mobile = process.env.MANGROSCAN_MANUAL_MOBILE ?? "http://localhost:5241";
const user = { user_id: "training-operator", first_name: "Training", last_name: "Operator", email: "operator@example.test", is_active: true };
const permissions = ["missions.read", "flights.read", "sites.read", "drones.read", "checklists.submit", "flights.start", "flights.complete", "media.read", "media.upload"];
const identity = { user, roles: ["Drone Operator"], permissions, access_token: "documentation-fixture", expires_at: "2099-01-01T00:00:00Z" };
const mission = { mission_id: "training-mission", site_id: "training-site", mission_code: "MSN-TRAIN-01",
  mission_title: "Training shoreline survey", mission_objective: "Collect shoreline photographs and submit field records for review.",
  planned_start_at: "2026-12-14T08:00:00Z", status: "approved" };
const flight = { flight_session_id: "training-flight", mission_id: mission.mission_id, drone_id: "training-aircraft",
  pilot_user_id: user.user_id, flight_code: "SRT-TRAIN-01", flight_mode: "manual", status: "planned", quality_status: "pending" };
const aircraft = { drone_id: flight.drone_id, drone_name: "Training aircraft" };
const site = { site_id: mission.site_id, site_name: "Training survey area", site_code: "TRAIN-01", center_point: null };
const files = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });

async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready);
  const viewport = page.viewportSize();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), name);
  const file = join(workspace, name + ".png");
  await page.screenshot({ path: file, animations: "disabled" });
  files.push({ name, file, route: new URL(page.url()).pathname, viewport });
}

try {
  await mkdir(workspace, { recursive: true });
  const portal = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const [route, heading, name] of [
    ["/login", /Sign in to Portal/, "web-sign-in"],
    ["/register", /Register an organization/, "web-register-organization"],
    ["/register-user", /Join an organization/, "web-join-organization"],
    ["/forgot-password", /password/i, "web-password-recovery"],
  ]) {
    await portal.goto(web + route);
    await portal.getByRole("heading", { name: heading }).first().waitFor({ timeout: 90000 });
    await shot(portal, name);
  }
  await portal.close();

  const tablet = await browser.newPage({ viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: 2 });
  tablet.on("pageerror", (error) => console.error("Expo runtime:", error.message));
  await tablet.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/v1", "");
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
    const send = (data) => route.fulfill({ headers: cors, json: { data } });
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (path.startsWith("/auth/")) return send(identity);
    if (path === "/mobile/bootstrap") return send({ missions: [mission], flights: [flight], checklist_templates: [], settings: {}, tombstones: [] });
    if (path === "/missions/" + mission.mission_id) return send({ mission, team: [{ user_id: user.user_id, team_role: "pilot" }] });
    if (path === "/sites") return send([site]);
    if (path === "/drones") return send([aircraft]);
    return send([]);
  });
  await tablet.goto(mobile + "/login");
  await tablet.getByRole("button", { name: "Sign in", exact: true }).waitFor({ timeout: 90000 });
  await shot(tablet, "ipad-sign-in");
  await tablet.locator("input").first().fill(user.email);
  await tablet.locator('input[type="password"]').fill("PreviewFixture");
  await tablet.getByRole("button", { name: "Sign in", exact: true }).click();
  await tablet.waitForURL((url) => url.pathname !== "/login", { timeout: 90000 });
  await tablet.getByRole("tab", { name: /Missions/ }).click();
  await tablet.getByText(mission.mission_title, { exact: true }).first().waitFor({ timeout: 45000 });
  await shot(tablet, "ipad-assigned-mission");
  await tablet.getByText("Open pre-flight checklist", { exact: true }).click();
  await tablet.getByText("Pre-flight checklist", { exact: true }).last().waitFor({ timeout: 30000 });
  await shot(tablet, "ipad-preflight");
  for (const [tab, name] of [["Work", "ipad-work"], ["Uploads", "ipad-uploads-locked"], ["Sync", "ipad-sync"], ["Settings", "ipad-settings"]]) {
    const item = tablet.getByRole("tab", { name: new RegExp(tab) });
    const href = await item.getAttribute("href");
    await item.click({ timeout: 3500 }).catch(async (error) => {
      console.error("Expo tab pointer interaction:", tab, String(error).includes("error-toast") ? "development error overlay" : "unavailable");
      await tablet.goto(new URL(href, mobile).href);
      await tablet.getByRole("tab", { name: new RegExp(tab), selected: true }).waitFor();
    });
    await shot(tablet, name);
  }
} finally {
  await browser.close();
  await writeFile(join(workspace, "entry-field-captures.json"), JSON.stringify(files, null, 2));
}
console.log(`Captured ${files.length} actual Web and Expo screens.`);
