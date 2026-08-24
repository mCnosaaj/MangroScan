import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";

const host = "127.0.0.1";
const port = "5182";
const baseUrl = `http://${host}:${port}`;
const output = "tmp/verification/authenticated";
await mkdir(output, { recursive: true });
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", host, "--port", port], {
  cwd: process.cwd(), stdio: "ignore",
});
const failures = [];
const settle = (milliseconds = 350) => new Promise((resolve) => setTimeout(resolve, milliseconds));
let expandedRect;
let collapsedRect;
let expandedBrandState;
let collapsedBrandState;
let aiServiceCards;

async function noOverflow(page, name) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) failures.push(`${name}: horizontal overflow ${overflow}px`);
}

async function waitForHeading(page, name) {
  try {
    await page.getByRole("heading", { name }).waitFor({ timeout: 20000 });
  } catch (error) {
    const headings = await page.getByRole("heading").allTextContents();
    const alert = await page.getByRole("alert").allTextContents();
    throw new Error(`Expected heading "${name}" at ${page.url()}; rendered headings: ${headings.join(" | ") || "none"}; alerts: ${alert.join(" | ") || "none"}`, { cause: error });
  }
}

try {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try { if ((await fetch(baseUrl)).ok) break; } catch { /* preview starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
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
  await page.getByLabel("Email").fill("seed.admin@example.test");
  await page.locator('input[type="password"]').fill("MangroScan-Dev-2026!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await waitForHeading(page, "AI services and model registry");
  await page.getByRole("button", { name: "Register service" }).waitFor({ timeout: 20000 });
  await page.locator(".loading-state").waitFor({ state: "hidden", timeout: 20000 });
  await settle();
  if (await page.getByText("AI operation could not be completed", { exact: true }).count()) {
    failures.push("AI overview: deployed service integration returned an error");
  }
  aiServiceCards = await page.locator(".ai-registry-page .table-panel").first().locator("tbody > tr").count();
  if (!aiServiceCards && await page.getByText("No AI service is registered", { exact: true }).count() !== 1) {
    failures.push("AI overview: expected a registered service row or the explicit empty state");
  }
  if (await page.locator(".model-family-card").count() !== 0) {
    failures.push("AI overview: legacy static model-family cards are still rendered");
  }
  const activeLeaves = await page.locator(".sidebar__nav a.active").count();
  if (activeLeaves !== 1) failures.push(`sidebar: expected one active leaf, found ${activeLeaves}`);
  const currentPages = await page.locator('.sidebar__nav [aria-current="page"]').count();
  if (currentPages !== 1) failures.push(`sidebar: expected one current page, found ${currentPages}`);
  expandedRect = await page.locator(".sidebar").evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, width: rect.width };
  });
  expandedBrandState = await page.locator(".sidebar").evaluate((element) => {
    const brand = element.querySelector(".brand-logo");
    const navLabel = element.querySelector(".sidebar__nav span");
    return {
      className: element.className,
      logoWidth: brand?.getBoundingClientRect().width ?? 0,
      logoRect: brand ? { left: brand.getBoundingClientRect().left, right: brand.getBoundingClientRect().right, top: brand.getBoundingClientRect().top, bottom: brand.getBoundingClientRect().bottom } : null,
      logoVisibility: brand ? getComputedStyle(brand).visibility : "missing",
      navLabelDisplay: navLabel ? getComputedStyle(navLabel).display : "missing",
      navLabelRect: navLabel ? { left: navLabel.getBoundingClientRect().left, right: navLabel.getBoundingClientRect().right, top: navLabel.getBoundingClientRect().top, bottom: navLabel.getBoundingClientRect().bottom } : null,
      navLabelColor: navLabel ? getComputedStyle(navLabel).color : "missing",
      opacity: getComputedStyle(element).opacity,
      overflowX: getComputedStyle(element).overflowX,
      scrollLeft: element.scrollLeft,
    };
  });
  const expandedWidth = expandedRect.width;
  if (expandedWidth < 220 || expandedWidth > 232) failures.push(`sidebar: expanded width was ${expandedWidth}px`);
  if (expandedRect.left < -1) failures.push(`sidebar: expanded left edge was ${expandedRect.left}px`);
  await noOverflow(page, "AI overview expanded");
  await page.screenshot({ path: `${output}/ai-management-expanded.png`, fullPage: true });
  await page.locator(".sidebar").screenshot({ path: `${output}/sidebar-expanded.png` });

  await page.getByRole("button", { name: "Hardware" }).click();
  const openGroups = await page.locator(".nav-group > button[aria-expanded=true]").count();
  if (openGroups < 2) failures.push(`sidebar: expected independently open groups, found ${openGroups}`);
  await page.getByRole("button", { name: "Collapse navigation" }).click();
  await settle();
  collapsedRect = await page.locator(".sidebar").evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, width: rect.width };
  });
  collapsedBrandState = await page.locator(".sidebar").evaluate((element) => {
    const brand = element.querySelector(".brand-logo");
    const full = element.querySelector(".brand-logo__full");
    const drone = element.querySelector(".brand-logo__drone");
    return {
      className: element.className,
      logoWidth: brand?.getBoundingClientRect().width ?? 0,
      fullDisplay: full ? getComputedStyle(full).display : "missing",
      droneDisplay: drone ? getComputedStyle(drone).display : "missing",
    };
  });
  const collapsedWidth = collapsedRect.width;
  if (collapsedWidth < 64 || collapsedWidth > 80) failures.push(`sidebar: collapsed width was ${collapsedWidth}px`);
  if (collapsedRect.left < -1) failures.push(`sidebar: collapsed left edge was ${collapsedRect.left}px`);
  await noOverflow(page, "AI overview collapsed");
  await page.screenshot({ path: `${output}/ai-management-collapsed.png`, fullPage: true });
  await page.locator(".sidebar").screenshot({ path: `${output}/sidebar-collapsed.png` });

  await page.evaluate(() => {
    history.pushState(null, "", "/admin/survey-sites/30000000-0000-4000-8000-000000000001");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await page.locator(".leaflet-container").waitFor({ timeout: 20000 });
  await page.locator(".map-loading").waitFor({ state: "hidden", timeout: 20000 });
  await page.waitForFunction(() => [...document.querySelectorAll(".map-layer-controls strong")].some((element) => Number(element.textContent) > 0), undefined, { timeout: 20000 });
  await settle(900);
  if (await page.getByText("© OpenStreetMap contributors", { exact: true }).count() < 1) failures.push("site map: OSM attribution missing");
  const mapOverlay = page.locator(".map-interaction-overlay");
  if (!(await mapOverlay.isVisible())) failures.push("site map: interaction guard was not visible by default");
  if (await page.locator(".leaflet-container").getAttribute("aria-disabled") !== "true") failures.push("site map: Leaflet interactions were not disabled by default");
  await mapOverlay.click();
  await settle();
  if (await page.locator(".leaflet-container").getAttribute("aria-disabled") !== "false") failures.push("site map: click did not enable Leaflet interactions");
  const lockMap = page.getByRole("button", { name: "Lock map controls" });
  if (!(await lockMap.isVisible())) failures.push("site map: lock control was not exposed after enabling interactions");
  await lockMap.click();
  await settle();
  if (await page.locator(".leaflet-container").getAttribute("aria-disabled") !== "true") failures.push("site map: lock control did not disable Leaflet interactions");
  await noOverflow(page, "site map desktop");
  await page.screenshot({ path: `${output}/survey-site-map.png`, fullPage: true });

  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor({ timeout: 20000 });
  await page.getByLabel("Email").fill("seed.researcher@example.test");
  await page.locator('input[type="password"]').fill("MangroScan-Dev-2026!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Research Intelligence Dashboard" }).waitFor({ timeout: 20000 });
  await page.evaluate(() => {
    history.pushState(null, "", "/research/missions/50000000-0000-4000-8000-000000000001/results");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await page.getByRole("heading", { name: "AI results explorer" }).waitFor({ timeout: 20000 });
  await page.locator(".leaflet-container").waitFor({ timeout: 20000 });
  await page.getByRole("heading", { name: "100 trees" }).waitFor({ timeout: 20000 });
  if (await page.locator(".result-mode-tabs button").count() !== 5) failures.push("mission results: expected five analysis modes");
  await page.setViewportSize({ width: 390, height: 844 });
  await settle();
  const mobileSidebarRight = await page.locator(".sidebar").evaluate((element) => element.getBoundingClientRect().right);
  if (mobileSidebarRight > 1) failures.push(`mobile sidebar remained visible by ${mobileSidebarRight}px`);
  await noOverflow(page, "mission results mobile");
  await page.screenshot({ path: `${output}/mission-results-mobile.png`, fullPage: true });
  await browser.close();
} finally {
  server.kill();
}

if (failures.length) {
  console.error(JSON.stringify({ status: "fail", failures }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ status: "pass", screenshots: 6, aiServiceCards, activeLeaves: 1, openGroups: "2+", expandedRect, collapsedRect, expandedBrandState, collapsedBrandState, horizontalOverflow: 0 }, null, 2));
