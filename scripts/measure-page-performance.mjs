import { chromium } from "playwright-core";

const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const baseUrl = "http://localhost:5173";

async function run() {
  console.log("Launching headless browser to measure live page request counts...");
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
  });

  const context = await browser.newContext();
  const page = await context.newPage();

  // Helper to login
  async function login(email, password) {
    await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
    await page.fill('input[type="email"], input[name="email"]', email);
    await page.fill('input[type="password"], input[name="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForNavigation({ waitUntil: "networkidle" }).catch(() => {});
    await page.waitForTimeout(1000);
  }

  // Login as researcher
  console.log("Logging in as researcher@mangroscan.test...");
  await login("researcher@mangroscan.test", "MangroScan-Dev-2026!");

  const targetRoutes = [
    { name: "Survey Sites Catalog", path: "/research/sites" },
    { name: "Site Boundaries", path: "/research/sites/boundaries" },
    { name: "Monitoring Plots", path: "/research/sites/plots" },
    { name: "Survey Site Detail", path: "/research/sites/bf2a6760-5003-4a96-bcd7-34011b481a53" },
    { name: "Site Detail Boundaries", path: "/research/sites/bf2a6760-5003-4a96-bcd7-34011b481a53/boundaries" },
    { name: "Site Detail Plots", path: "/research/sites/bf2a6760-5003-4a96-bcd7-34011b481a53/plots" },
    { name: "Reports & Exports", path: "/research/reports" },
    { name: "Researcher Dashboard", path: "/research/dashboard" },
    { name: "Missions Index", path: "/research/missions" },
    { name: "New Mission Wizard", path: "/research/missions/new" },
    { name: "Captured Assets", path: "/research/captured-assets" },
    { name: "Tree Detection Analysis", path: "/research/analysis/tree-detection" },
  ];

  const results = [];

  for (const route of targetRoutes) {
    const apiRequests = [];
    const onReq = (req) => {
      const url = req.url();
      if (url.includes("/api/v1/")) {
        apiRequests.push({ url, method: req.method() });
      }
    };

    page.on("request", onReq);

    const startTime = performance.now();
    await page.goto(`${baseUrl}${route.path}`, { waitUntil: "networkidle" });
    // Allow brief settle for any micro-tasks
    await page.waitForTimeout(1200);
    const duration = performance.now() - startTime;

    page.off("request", onReq);

    const uniqueEndpoints = new Set(apiRequests.map((r) => r.url.split("?")[0]));
    results.push({
      name: route.name,
      path: route.path,
      totalRequests: apiRequests.length,
      uniqueEndpoints: uniqueEndpoints.size,
      durationMs: Math.round(duration),
      endpoints: apiRequests.map((r) => r.method + " " + r.url.replace(/^.*\/api\/v1/, "/api/v1")),
    });

    console.log(`[${route.name}] Requests: ${apiRequests.length}, Unique: ${uniqueEndpoints.size}, Time: ${Math.round(duration)}ms`);
  }

  // Admin routes
  console.log("\nLogging in as admin@mangroscan.test...");
  await page.goto(`${baseUrl}/logout`).catch(() => {});
  await login("admin@mangroscan.test", "MangroScan-Dev-2026!");

  const adminRoutes = [
    { name: "Admin Dashboard", path: "/admin/dashboard" },
    { name: "Admin Users Directory", path: "/admin/users" },
  ];

  for (const route of adminRoutes) {
    const apiRequests = [];
    const onReq = (req) => {
      const url = req.url();
      if (url.includes("/api/v1/")) {
        apiRequests.push({ url, method: req.method() });
      }
    };

    page.on("request", onReq);

    const startTime = performance.now();
    await page.goto(`${baseUrl}${route.path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1200);
    const duration = performance.now() - startTime;

    page.off("request", onReq);

    const uniqueEndpoints = new Set(apiRequests.map((r) => r.url.split("?")[0]));
    results.push({
      name: route.name,
      path: route.path,
      totalRequests: apiRequests.length,
      uniqueEndpoints: uniqueEndpoints.size,
      durationMs: Math.round(duration),
      endpoints: apiRequests.map((r) => r.method + " " + r.url.replace(/^.*\/api\/v1/, "/api/v1")),
    });

    console.log(`[${route.name}] Requests: ${apiRequests.length}, Unique: ${uniqueEndpoints.size}, Time: ${Math.round(duration)}ms`);
  }

  await browser.close();

  console.log("\n--- COMPLETE PERFORMANCE SUMMARY ---");
  console.log(JSON.stringify(results, null, 2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
