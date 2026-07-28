import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { mkdir, readFile } from "node:fs/promises";
import { spawn } from "node:child_process";

const host = "127.0.0.1";
const port = "5185";
const baseUrl = `http://${host}:${port}`;
const output = "tmp/verification/researcher-workflow";
const password = "MangroScan-Dev-2026!";
const stamp = Date.now().toString(36).toUpperCase();
await mkdir(output, { recursive: true });
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", host, "--port", port], {
  cwd: process.cwd(),
  stdio: "ignore",
});
const failures = [];
let missionId = "";
let siteId = "";

const settle = (milliseconds = 450) => new Promise((resolve) => setTimeout(resolve, milliseconds));
async function spa(page, path) {
  await page.evaluate((nextPath) => {
    history.pushState(null, "", nextPath);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);
}
async function noOverflow(page, name) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) failures.push(`${name}: horizontal overflow ${overflow}px`);
}
async function mapClicks(page, ariaLabel, points) {
  const editor = page.locator(`[aria-label="${ariaLabel}"]`);
  const interactionGuard = editor.locator(".map-interaction-overlay");
  const map = editor.locator(".leaflet-container");
  await map.waitFor({ state: "visible", timeout: 20000 });
  if (await interactionGuard.isVisible()) await interactionGuard.click();
  if (await map.getAttribute("aria-disabled") !== "false") throw new Error(`${ariaLabel}: map did not unlock after activating its interaction guard.`);
  const box = await map.boundingBox();
  if (!box) throw new Error(`${ariaLabel}: map has no bounding box.`);
  for (const [xRatio, yRatio] of points) {
    await page.mouse.click(box.x + box.width * xRatio, box.y + box.height * yRatio);
    await settle(180);
  }
}
async function clickUnique(locator, label) {
  const count = await locator.count();
  if (count !== 1) throw new Error(`${label}: expected one element, found ${count}.`);
  await locator.click();
}
async function signIn(page, email) {
  await page.getByLabel("Email").fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
async function cleanupFixture() {
  const env = Object.fromEntries((await readFile(".env.local", "utf8")).split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    return match ? [[match[1], match[2].replace(/^["']|["']$/g, "")]] : [];
  }));
  const cleanupClient = createClient(
    env.VITE_SUPABASE_URL,
    env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const signedIn = await cleanupClient.auth.signInWithPassword({ email: "seed.researcher@example.test", password });
  if (signedIn.error) throw signedIn.error;
  const staleSites = await cleanupClient
    .from("survey_sites")
    .select("site_id")
    .like("name", "UI Workflow Site %");
  if (staleSites.error) throw staleSites.error;
  const siteIds = [...new Set([
    ...((staleSites.data ?? []).map((item) => item.site_id)),
    ...(siteId ? [siteId] : []),
  ])];
  if (siteIds.length) {
    const missions = await cleanupClient.from("survey_missions").select("mission_id").in("site_id", siteIds);
    if (missions.error) throw missions.error;
    const missionIds = [...new Set([
      ...((missions.data ?? []).map((item) => item.mission_id)),
      ...(/^[0-9a-f-]{36}$/i.test(missionId) ? [missionId] : []),
    ])];
    if (missionIds.length) {
      const deletedMissions = await cleanupClient.from("survey_missions").delete().in("mission_id", missionIds);
      if (deletedMissions.error) throw deletedMissions.error;
    }
    const deletedSites = await cleanupClient.from("survey_sites").delete().in("site_id", siteIds);
    if (deletedSites.error) throw deletedSites.error;
  }
  await cleanupClient.auth.signOut();
}

try {
  await cleanupFixture();
  siteId = "";
  missionId = "";
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      if ((await fetch(baseUrl)).ok) break;
    } catch {
      // Preview is still starting.
    }
    await settle(250);
  }

  const browser = await chromium.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on("pageerror", (error) => failures.push(`runtime: ${error.message}`));

  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "domcontentloaded" });
  await signIn(page, "seed.researcher@example.test");
  await page.getByRole("heading", { name: "Research Intelligence Dashboard" }).waitFor({ timeout: 20000 });

  await spa(page, "/research/sites/new");
  await page.getByRole("heading", { name: "Register Survey Site" }).waitFor({ timeout: 20000 });
  await page.getByLabel("Site code").fill(`UI-${stamp}`);
  await page.getByLabel("Site name").fill(`UI Workflow Site ${stamp}`);
  await page.getByLabel("City / Municipality").fill("Siaton");
  await page.getByLabel("Barangay").fill("Si-it");
  await page.getByLabel("Site access information").fill("UI verification access notes.");
  await mapClicks(page, "Set survey-site center", [[.5, .5]]);
  if (await page.locator(".sidebar__nav a.active").count() !== 1) failures.push("site creation: expected exactly one active sidebar leaf");
  await noOverflow(page, "site creation desktop");
  await page.screenshot({ path: `${output}/01-site-create.png`, fullPage: true });
  await clickUnique(page.getByRole("button", { name: "Create Site & Define Boundary" }), "create site");
  await page.getByRole("heading", { name: "Site Boundaries" }).waitFor({ timeout: 20000 });
  siteId = new URL(page.url()).pathname.split("/")[3];
  if (!siteId) throw new Error("Created site ID was not present in the boundary route.");

  await page.getByLabel("boundary name").fill("UI Main Boundary");
  await page.getByLabel("Boundary type").selectOption("main");
  await mapClicks(page, "Draw boundary", [[.34, .34], [.66, .34], [.66, .66], [.34, .66]]);
  await page.screenshot({ path: `${output}/02-boundary-drawn.png`, fullPage: true });
  await clickUnique(page.getByRole("button", { name: "Save Boundary" }), "save boundary");
  await page.getByText("Boundary saved to Supabase.", { exact: true }).waitFor({ timeout: 20000 });

  await spa(page, `/research/sites/${siteId}/plots`);
  await page.getByRole("heading", { name: "Monitoring Plots", exact: true }).waitFor({ timeout: 20000 });
  await page.getByLabel("Plot code").fill(`PLOT-${stamp}`);
  await page.getByLabel("plot name").fill("UI Validation Plot");
  await mapClicks(page, "Draw plot", [[.42, .42], [.58, .42], [.58, .58], [.42, .58]]);
  await clickUnique(page.getByRole("button", { name: "Save Monitoring Plot" }), "save plot");
  await page.getByText("Monitoring plot saved to Supabase.", { exact: true }).waitFor({ timeout: 20000 });
  await page.screenshot({ path: `${output}/03-plot-saved.png`, fullPage: true });

  await spa(page, `/research/missions/new?site=${siteId}`);
  await page.getByRole("heading", { name: "Create Survey Mission" }).waitFor({ timeout: 20000 });
  await page.getByText(`UI Workflow Site ${stamp}`, { exact: true }).waitFor({ timeout: 20000 });
  if (await page.locator(".mission-journey-steps button").count() !== 8) failures.push("mission journey: expected eight steps");
  if (await page.locator(".sidebar__nav a.active").count() !== 1) failures.push("mission journey: expected exactly one active sidebar leaf");
  const openGroups = await page.locator(".nav-group > button[aria-expanded=true]").count();
  if (openGroups < 2) failures.push(`mission journey: expected independently open groups, found ${openGroups}`);
  await clickUnique(page.getByRole("button", { name: "Continue" }), "continue site");

  await page.getByLabel("Mission code").fill(`UI-MISSION-${stamp}`);
  await page.getByLabel("Mission title").fill("UI Researcher Workflow Mission");
  await page.getByLabel("Mission objective").fill("Verify complete journey-based mission planning.");
  await page.getByLabel("Planned start").fill("2026-08-12T06:00");
  await page.getByLabel("Planned end").fill("2026-08-12T10:00");
  await clickUnique(page.getByRole("button", { name: "Continue" }), "continue details");

  await clickUnique(page.getByRole("button", { name: "Use entire site boundary" }), "use boundary");
  const plotCheckboxes = page.locator(".mission-choice-section input[type=checkbox]");
  if (await plotCheckboxes.count() !== 1) throw new Error("coverage: expected one monitoring plot checkbox.");
  await plotCheckboxes.check();
  await clickUnique(page.getByRole("button", { name: "Continue" }), "continue coverage");

  await page.getByLabel("Drone Operator", { exact: true }).selectOption({ label: "Seed Drone Operator" });
  const specialistOptions = await page.getByLabel("Environmental Specialist", { exact: true }).locator("option").count();
  if (specialistOptions > 1) await page.getByLabel("Environmental Specialist", { exact: true }).selectOption({ index: 1 });
  await clickUnique(page.getByRole("button", { name: "Continue" }), "continue team");

  const droneCards = page.locator(".mission-step .resource-card-grid button.resource-card");
  if (await droneCards.count() !== 1) throw new Error("resources: expected one mission-ready drone.");
  await droneCards.click();
  const sensorCards = page.locator(".mission-step label.resource-card");
  if (await sensorCards.count() !== 1) throw new Error("resources: expected one compatible sensor.");
  await sensorCards.click();
  await clickUnique(page.getByRole("button", { name: "Continue" }), "continue drone and sensors");

  const batteryCards = page.locator(".mission-step label.resource-card");
  if (await batteryCards.count() !== 1) throw new Error("batteries: expected one mission-ready battery.");
  await batteryCards.click();
  await clickUnique(page.getByRole("button", { name: "Continue" }), "continue batteries");

  await page.getByLabel("Sortie code").fill(`UI-SORTIE-${stamp}-01`);
  await page.getByLabel("Sortie planned start").fill("2026-08-12T06:15");
  await mapClicks(page, "Draw planned sortie route", [[.3, .4], [.5, .62], [.7, .4]]);
  await clickUnique(page.getByRole("button", { name: "Add Planned Sortie" }), "add first sortie");
  await page.getByLabel("Sortie code").fill(`UI-SORTIE-${stamp}-02`);
  await page.getByLabel("Sortie planned start").fill("2026-08-12T07:00");
  await mapClicks(page, "Draw planned sortie route", [[.3, .6], [.5, .38], [.7, .6]]);
  await clickUnique(page.getByRole("button", { name: "Add Planned Sortie" }), "add second sortie");
  if (await page.locator(".planned-sorties article").count() !== 2) failures.push("sorties: expected two planned sorties");
  await clickUnique(page.getByRole("button", { name: "Continue" }), "continue sorties");

  await page.getByRole("heading", { name: "Review & Create" }).waitFor({ timeout: 10000 });
  if (await page.getByText("All required assignments are complete", { exact: true }).count() !== 1) failures.push("review: missing readiness confirmation");
  await noOverflow(page, "mission review desktop");
  await page.screenshot({ path: `${output}/04-mission-review.png`, fullPage: true });
  await clickUnique(page.getByRole("button", { name: "Create Mission" }), "create mission");
  await page.waitForURL(/\/research\/missions\/[0-9a-f-]{36}$/i, { timeout: 30000 });
  await page.getByRole("heading", { name: "UI Researcher Workflow Mission", exact: true }).waitFor({ timeout: 30000 });
  missionId = new URL(page.url()).pathname.split("/")[3];
  await page.waitForFunction(() =>
    document.querySelectorAll(".relationship-list > div").length >= 2
    && document.querySelectorAll(".mission-workspace-page .table-panel tbody tr").length === 2,
  undefined, { timeout: 20000 });
  if (await page.getByText("Spatial route saved", { exact: true }).count() !== 2) failures.push("mission workspace: expected two persisted spatial routes");
  if (await page.locator(".relationship-list > div").count() < 2) failures.push("mission workspace: persisted team is missing");
  if (await page.locator(".mission-workspace-page .table-panel tbody tr").count() !== 2) failures.push("mission workspace: expected two persisted sorties");
  await page.reload({ waitUntil: "domcontentloaded" });
  try {
    await page.getByRole("heading", { name: "UI Researcher Workflow Mission", exact: true }).waitFor({ timeout: 30000 });
  } catch (error) {
    await page.screenshot({ path: `${output}/reload-failure.png`, fullPage: true });
    const mainText = await page.locator("main").count() ? await page.locator("main").innerText() : "No main element";
    throw new Error(`Mission reload failed at ${page.url()}: ${mainText}. ${error instanceof Error ? error.message : ""}`, { cause: error });
  }
  await page.waitForFunction(() =>
    document.querySelectorAll(".relationship-list > div").length >= 2
    && document.querySelectorAll(".mission-workspace-page .table-panel tbody tr").length === 2,
  undefined, { timeout: 20000 });
  if (await page.locator(".relationship-list > div").count() < 2) failures.push("mission refresh: team relationships were not preserved");
  if (await page.locator(".mission-workspace-page .table-panel tbody tr").count() !== 2) failures.push("mission refresh: sorties were not preserved");
  await page.screenshot({ path: `${output}/05-mission-workspace-refresh.png`, fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await settle();
  await noOverflow(page, "mission workspace mobile");
  await page.screenshot({ path: `${output}/06-mission-workspace-mobile.png`, fullPage: true });

  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor({ timeout: 20000 });
  await signIn(page, "seed.operator@example.test");
  await page.getByRole("heading", { name: "Flight Operations Dashboard" }).waitFor({ timeout: 20000 });
  await spa(page, "/research/missions/new");
  await page.getByRole("heading", { name: "You do not have permission to view this page" }).waitFor({ timeout: 20000 });
  await browser.close();
} finally {
  server.kill();
  if (siteId || missionId) {
    try {
      await cleanupFixture();
    } catch (error) {
      failures.push(`cleanup: ${error instanceof Error ? error.message : "failed"}`);
    }
  }
}

if (failures.length) {
  console.error(JSON.stringify({ status: "fail", failures, siteId, missionId }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({
  status: "pass",
  screenshots: 6,
  journeySteps: 8,
  sorties: 2,
  refreshPersistence: true,
  unauthorizedRoleDenied: true,
  horizontalOverflow: 0,
  cleanup: true,
}, null, 2));
