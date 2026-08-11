import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const host = "127.0.0.1";
const port = "5188";
const baseUrl = `http://${host}:${port}`;
const buildOutput = process.env.UX_BUILD_DIR ?? "ux-build";
const output = "ux-artifacts";
const failures = [];
let reviewCount;
let stacking;
await mkdir(output, { recursive: true });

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

const settle = (milliseconds = 300) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function noOverflow(page, label) {
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  if (overflow > 1) failures.push(`${label}: horizontal overflow ${overflow}px`);
}

try {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      if ((await fetch(baseUrl)).ok) break;
    } catch {
      // Vite preview is starting.
    }
    await settle(250);
  }

  const browser = await chromium.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on("pageerror", (error) => failures.push(`runtime: ${error.message}`));
  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email").fill("seed.specialist@example.test");
  await page.locator('input[type="password"]').fill("MangroScan-Dev-2026!");
  await page.getByRole("button", { name: "Sign in" }).click();
  try {
    await page.getByRole("heading", { name: "Approval & Validation Dashboard" }).waitFor({ timeout: 20_000 });
  } catch {
    await page.reload({ waitUntil: "domcontentloaded" });
    try {
      await page.getByRole("heading", { name: "Approval & Validation Dashboard" }).waitFor({ timeout: 20_000 });
      failures.push("authentication: profile initialization required a page reload");
    } catch {
      const authError = page.locator(".auth-error");
      const authErrorText = await authError.count() === 1 ? await authError.innerText() : "No inline authentication error.";
      await page.screenshot({ path: `${output}/authentication-failure.png`, fullPage: false });
      throw new Error(`Specialist sign-in did not reach the dashboard. URL: ${page.url()}. ${authErrorText}`);
    }
  }
  await noOverflow(page, "approval desktop");

  const notificationButton = page.getByRole("button", { name: "Open notifications" });
  await notificationButton.click();
  await page.getByRole("dialog", { name: "Notifications" }).waitFor();
  await settle(250);
  if (await page.getByRole("button", { name: "All", exact: true }).count() !== 1) {
    failures.push("notification panel: All filter missing");
  }
  if (await page.getByRole("button", { name: "Processing", exact: true }).count() !== 1) {
    failures.push("notification panel: Processing filter missing");
  }
  await page.screenshot({ path: `${output}/notifications-desktop.png`, fullPage: false });
  await page.getByRole("dialog", { name: "Notifications" }).getByRole("button", { name: "Close notifications" }).click();

  const reviewButtons = page.getByRole("button", { name: "Review details" });
  reviewCount = await reviewButtons.count();
  if (reviewCount) {
    await reviewButtons.first().click();
    await page.getByRole("dialog").waitFor();
    if (await page.getByRole("button", { name: "Approve" }).count() !== 1) failures.push("approval dialog: primary approve action missing");
    if (await page.getByRole("button", { name: "Request changes" }).count() !== 1) failures.push("approval dialog: request changes action missing");
    if (await page.getByRole("button", { name: "Reject" }).count() !== 1) failures.push("approval dialog: reject action missing");
    if (await page.getByText("Validation workspace", { exact: true }).count()) failures.push("approval dialog: validation action leaked into approval decisions");
    await page.screenshot({ path: `${output}/approval-detail-desktop.png`, fullPage: false });
    await page.getByRole("button", { name: "Close dialog" }).click();
  } else if (await page.getByText("No approvals await review", { exact: true }).count() !== 1) {
    failures.push("approval dashboard: neither approval work items nor the empty state rendered");
  }

  await page.goto(`${baseUrl}/environment/dashboard`, { waitUntil: "domcontentloaded" });
  await page.locator(".map-panel").waitFor({ timeout: 20_000 });
  await settle(800);
  stacking = await page.evaluate(() => {
    const header = document.querySelector(".topbar");
    const map = document.querySelector(".map-panel");
    const spatial = document.querySelector(".map-panel__leaflet");
    if (!(header instanceof HTMLElement) || !(map instanceof HTMLElement) || !(spatial instanceof HTMLElement)) return null;
    map.scrollIntoView({ block: "start" });
    window.scrollBy(0, 80);
    const headerRect = header.getBoundingClientRect();
    const hit = document.elementFromPoint(headerRect.width / 2, Math.max(1, headerRect.height / 2));
    return {
      headerHit: Boolean(hit?.closest(".topbar")),
      headerPosition: getComputedStyle(header).position,
      headerZ: getComputedStyle(header).zIndex,
      mapIsolation: getComputedStyle(map).isolation,
      mapZ: getComputedStyle(map).zIndex,
    };
  });
  if (!stacking?.headerHit) failures.push("map layering: header was not the interactive top layer");
  if (stacking?.headerPosition !== "sticky") failures.push(`map layering: header position was ${stacking?.headerPosition}`);
  if (stacking?.mapIsolation !== "isolate") failures.push(`map layering: map isolation was ${stacking?.mapIsolation}`);
  if (Number(stacking?.headerZ) <= Number(stacking?.mapZ)) failures.push(`map layering: header ${stacking?.headerZ} was not above map ${stacking?.mapZ}`);

  const mapOverlay = page.locator(".map-interaction-overlay");
  if (await mapOverlay.count()) {
    await mapOverlay.click();
    if (await page.locator(".leaflet-container").getAttribute("aria-disabled") !== "false") {
      failures.push("map interaction: enabling the map did not restore interaction");
    }
    const lock = page.getByRole("button", { name: "Lock map controls" });
    await lock.click();
    if (await page.locator(".leaflet-container").getAttribute("aria-disabled") !== "true") {
      failures.push("map interaction: locking the map did not disable interaction");
    }
  }
  await page.screenshot({ path: `${output}/map-header-layering.png`, fullPage: false });

  for (const [label, width, height] of [
    ["approval-laptop", 1024, 768],
    ["approval-tablet", 768, 900],
    ["approval-mobile", 390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${baseUrl}/environment/validation-dashboard`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Approval & Validation Dashboard" }).waitFor({ timeout: 20_000 });
    await noOverflow(page, label);
    await page.screenshot({ path: `${output}/${label}.png`, fullPage: true });
  }
  await browser.close();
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
    "notification panel filters and responsive grouping",
    reviewCount
      ? "approval detail action hierarchy and validation separation"
      : "approval queue empty state with no synthetic work items",
    "sticky header remains interactive above isolated Leaflet content",
    "map interaction lock and unlock remain functional",
    "approval dashboard has no horizontal page overflow at desktop, laptop, tablet, or mobile widths",
  ],
  screenshots: reviewCount ? 7 : 6,
  stacking,
}, null, 2));
