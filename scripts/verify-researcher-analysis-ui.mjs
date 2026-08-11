import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";

const host = "127.0.0.1";
const port = "5186";
const baseUrl = `http://${host}:${port}`;
const output = "tmp/verification/researcher-analysis";
const missionId = "50000000-0000-4000-8000-000000000001";
const flightId = "51000000-0000-4000-8000-000000000001";
const routes = [
  ["tree-detection", "Tree Detection & Counting"],
  ["species-classification", "Species Classification"],
  ["canopy-height", "Canopy Height Estimation"],
  ["age-approximation", "Age Approximation"],
];
await mkdir(output, { recursive: true });

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", host, "--port", port], {
  cwd: process.cwd(),
  stdio: "ignore",
});
const failures = [];
const settle = (milliseconds = 450) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function noOverflow(page, name) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) failures.push(`${name}: horizontal overflow ${overflow}px`);
}

try {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try { if ((await fetch(baseUrl)).ok) break; } catch { /* preview is starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const browser = await chromium.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on("pageerror", (error) => failures.push(`runtime: ${error.message}`));

  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email").fill("seed.researcher@example.test");
  await page.locator('input[type="password"]').fill("MangroScan-Dev-2026!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Research Intelligence Dashboard" }).waitFor({ timeout: 20000 });

  for (const [route, heading] of routes) {
    await page.evaluate(({ nextRoute, selectedMission }) => {
      history.pushState(null, "", `/research/analysis/${nextRoute}?mission=${selectedMission}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, { nextRoute: route, selectedMission: missionId });
    await page.getByRole("heading", { name: heading, exact: true }).waitFor({ timeout: 20000 });
    await page.locator(".analysis-loading").waitFor({ state: "hidden", timeout: 30000 });
    if (await page.locator(".enterprise-error").count()) failures.push(`${route}: analysis error rendered`);
    await page.locator(".leaflet-container").waitFor({ timeout: 20000 });
    if (await page.locator(".analysis-chart-card").count() !== 4) failures.push(`${route}: expected four chart cards`);
    if (await page.locator(".analysis-context-strip article").count() !== 6) failures.push(`${route}: expected six context cards`);
    if (await page.locator(".analysis-records tbody tr").count() < 1) failures.push(`${route}: result archive is empty`);
    if (await page.locator('.sidebar__nav a.active').count() !== 1) failures.push(`${route}: sidebar active leaf is not unique`);
    await noOverflow(page, `${route} desktop`);
    await page.screenshot({ path: `${output}/${route}-desktop.png`, fullPage: true });
  }

  await page.evaluate((selectedMission) => {
    history.pushState(null, "", `/research/analysis/tree-detection?mission=${selectedMission}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, missionId);
  await page.locator(".analysis-loading").waitFor({ state: "hidden", timeout: 30000 });
  await page.getByLabel("Flight", { exact: true }).selectOption(flightId);
  await page.waitForURL((current) => current.searchParams.get("flight") === flightId, { timeout: 10000 });
  await page.locator(".analysis-loading").waitFor({ state: "hidden", timeout: 30000 });
  let actionsButton = page.getByRole("button", { name: /^Actions for / }).first();
  if (!(await actionsButton.count())) {
    // Some hosted seed snapshots have mission-level observations without a
    // flight_session_id. Keep the flight-filter check above, then clear it to
    // verify the record-detail workflow against those valid legacy records.
    await page.getByLabel("Flight", { exact: true }).selectOption("");
    await page.waitForURL((current) => !current.searchParams.get("flight"), { timeout: 10000 });
    await page.locator(".analysis-loading").waitFor({ state: "hidden", timeout: 30000 });
    actionsButton = page.getByRole("button", { name: /^Actions for / }).first();
  }
  if (await actionsButton.count()) {
    await actionsButton.click();
    const detailLink = page.getByRole("menuitem", { name: "Inspect result" }).first();
    await detailLink.click();
    await page.getByRole("heading", { name: /TREE-/ }).waitFor({ timeout: 20000 });
    await page.getByRole("button", { name: "Species predictions" }).click();
    await page.getByRole("heading", { name: "Species classification evidence" }).waitFor();
  } else {
    failures.push("tree-detection: no detail link available");
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate((selectedMission) => {
    history.pushState(null, "", `/research/analysis/age-approximation?mission=${selectedMission}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, missionId);
  await page.locator(".analysis-loading").waitFor({ state: "hidden", timeout: 30000 });
  await settle();
  await noOverflow(page, "age approximation mobile");
  await page.screenshot({ path: `${output}/age-approximation-mobile.png`, fullPage: true });

  await browser.close();
} finally {
  server.kill();
}

if (failures.length) {
  console.error(JSON.stringify({ status: "fail", failures }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ status: "pass", routes: routes.length, screenshots: routes.length + 1, filterPersistence: true, detailNavigation: true }, null, 2));
