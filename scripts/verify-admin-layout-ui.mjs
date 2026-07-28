import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";

const host = "127.0.0.1";
const port = "5186";
const baseUrl = `http://${host}:${port}`;
const output = "tmp/verification/admin-layout";
await mkdir(output, { recursive: true });

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", host, "--port", port], {
  cwd: process.cwd(),
  stdio: "ignore",
});
const failures = [];

async function navigate(page, path, heading) {
  await page.evaluate((nextPath) => {
    history.pushState(null, "", nextPath);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);
  await page.getByRole("heading", { name: heading }).waitFor({ timeout: 20000 });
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
  await page.getByLabel("Email").fill("seed.admin@example.test");
  await page.locator('input[type="password"]').fill("MangroScan-Dev-2026!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "System Administration" }).waitFor({ timeout: 20000 });

  const registryRoutes = [
    ["/admin/survey-sites/boundaries", "Survey Site Boundaries"],
    ["/admin/survey-sites/plots", "Monitoring Plots"],
    ["/admin/ai-models/registry", "AI Model Registry"],
    ["/admin/ai-models/versions", "AI Model Versions"],
    ["/admin/training-datasets", "Training Datasets"],
    ["/admin/processing-jobs", "Processing Jobs"],
    ["/admin/hardware/drones", "Drone Fleet"],
    ["/admin/hardware/sensors", "Sensors"],
    ["/admin/hardware/calibrations", "Sensor Calibrations"],
    ["/admin/access/permissions", "Permission Catalog"],
  ];
  for (const [path, heading] of registryRoutes) {
    await navigate(page, path, heading);
    const styledSearch = page.locator(".toolbar .toolbar__search input");
    if (await styledSearch.count() !== 1) failures.push(`${path}: shared styled search control missing`);
  }

  await navigate(page, "/admin/users", "Users & Role-Based Access");
  if (await page.locator(".toolbar .toolbar__search input").count() !== 1) {
    failures.push("/admin/users: shared styled search control missing");
  }

  await navigate(page, "/admin/access/roles", "Roles and Access Profiles");
  await page.waitForFunction(
    () => !document.querySelector(".table-meta")?.textContent?.includes("Loading"),
    undefined,
    { timeout: 20000 },
  );
  if (await page.locator(".toolbar .toolbar__search input").count() !== 1) {
    failures.push("/admin/access/roles: shared styled search control missing");
  }
  const rolesLayout = await page.evaluate(() => {
    const panel = document.querySelector(".table-panel");
    const scroller = panel?.querySelector(".table-scroll");
    const headers = [...(panel?.querySelectorAll("thead th") ?? [])].map((item) => item.textContent?.trim().toLowerCase());
    return {
      headers,
      overflow: scroller ? scroller.scrollWidth - scroller.clientWidth : 999,
      rawPermissionCodesVisible: headers.includes("permission codes"),
    };
  });
  if (rolesLayout.rawPermissionCodesVisible) failures.push("roles: raw permission-code column is still visible");
  if (rolesLayout.overflow > 1) failures.push(`roles: table overflows by ${rolesLayout.overflow}px`);
  await page.screenshot({ path: `${output}/roles-layout.png`, fullPage: true });

  await navigate(page, "/admin/dashboard", "System Administration");
  const dashboardLayout = await page.evaluate(() => {
    const dataset = document.querySelector(".admin-dataset-health");
    const activity = document.querySelector(".admin-activity");
    const feed = document.querySelector(".activity-feed");
    if (!dataset || !activity || !feed) return null;
    const datasetBefore = dataset.getBoundingClientRect().height;
    for (let index = 0; index < 40; index += 1) {
      const item = document.createElement("article");
      item.innerHTML = `<span class="activity-dot"></span><div><strong>Stress event ${index + 1}</strong><p>Long module and record content used to verify independent card sizing.</p><small>Verification activity</small></div>`;
      feed.append(item);
    }
    return {
      datasetBefore,
      datasetAfter: dataset.getBoundingClientRect().height,
      activityHeight: activity.getBoundingClientRect().height,
      feedClientHeight: feed.clientHeight,
      feedScrollHeight: feed.scrollHeight,
      gridAlignItems: getComputedStyle(document.querySelector(".admin-dashboard-grid")).alignItems,
    };
  });
  if (!dashboardLayout) failures.push("dashboard: management cards missing");
  else {
    if (Math.abs(dashboardLayout.datasetAfter - dashboardLayout.datasetBefore) > 1) {
      failures.push("dashboard: dataset readiness still stretches with activity");
    }
    if (dashboardLayout.feedScrollHeight <= dashboardLayout.feedClientHeight) {
      failures.push("dashboard: long activity does not scroll independently");
    }
    if (dashboardLayout.activityHeight > 621) {
      failures.push(`dashboard: activity card exceeded height cap (${dashboardLayout.activityHeight}px)`);
    }
    if (dashboardLayout.gridAlignItems !== "start") failures.push("dashboard: cards are not top-aligned");
  }
  await page.screenshot({ path: `${output}/dashboard-long-activity.png`, fullPage: true });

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
  registriesWithSharedSearch: 12,
  roles: { rawPermissionColumn: "hidden", horizontalOverflow: 0 },
  dashboard: { independentCardSizing: true, longActivityScroll: true },
  screenshots: [
    `${output}/roles-layout.png`,
    `${output}/dashboard-long-activity.png`,
  ],
}, null, 2));
