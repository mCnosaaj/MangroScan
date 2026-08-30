import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const host = "127.0.0.1";
const port = "5188";
const baseUrl = `http://${host}:${port}`;
const buildOutput = process.env.UX_BUILD_DIR ?? "ux-build";
const output = "ux-artifacts";
const password = process.env.UX_SEED_PASSWORD ?? "MangroScan-Dev-2026!";
const failures = [];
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

async function clearSession(page) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "domcontentloaded" });
}

async function signIn(page, { email, heading, path, roleLabel }) {
  await clearSession(page);
  await page.getByLabel("Email address").fill(email);
  await page.locator('input[type="password"]').fill(password);
  const loginResponsePromise = page.waitForResponse((response) => (
    response.request().method() === "POST" && response.url().endsWith("/auth/login")
  ));
  await page.getByRole("button", { name: "Sign in" }).click();
  const loginResponse = await loginResponsePromise;
  try {
    await page.getByRole("heading", { name: heading }).waitFor({ timeout: 20_000 });
  } catch {
    const alert = page.getByRole("alert");
    const errorText = await alert.count() ? await alert.first().innerText() : "No inline authentication error.";
    await page.screenshot({ path: `${output}/${roleLabel}-authentication-failure.png`, fullPage: false });
    throw new Error(`${roleLabel} sign-in did not reach ${heading}. Login HTTP ${loginResponse.status()}. URL: ${page.url()}. ${errorText}`);
  }
  if (new URL(page.url()).pathname !== path) failures.push(`${roleLabel}: default route was ${new URL(page.url()).pathname}, expected ${path}`);
  const firstLink = page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link").first();
  if (await firstLink.innerText() !== "Dashboard") failures.push(`${roleLabel}: Dashboard is not the first navigation link`);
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
    executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on("pageerror", (error) => failures.push(`runtime: ${error.message}`));

  await signIn(page, {
    email: process.env.UX_ADMIN_EMAIL ?? "seed.admin@example.test",
    heading: "Administration dashboard",
    path: "/admin/dashboard",
    roleLabel: "administrator",
  });
  await noOverflow(page, "administrator dashboard desktop");
  await page.goto(`${baseUrl}/admin/access/roles`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Roles and access profiles" }).waitFor({ timeout: 20_000 });
  await page.screenshot({ path: `${output}/administrator-roles.png`, fullPage: true });

  await signIn(page, {
    email: process.env.UX_RESEARCHER_EMAIL ?? "seed.researcher@example.test",
    heading: "Research dashboard",
    path: "/research/dashboard",
    roleLabel: "researcher",
  });
  await noOverflow(page, "researcher dashboard desktop");
  await page.screenshot({ path: `${output}/researcher-dashboard.png`, fullPage: true });

  await signIn(page, {
    email: process.env.UX_SPECIALIST_EMAIL ?? "seed.specialist@example.test",
    heading: "Environmental dashboard",
    path: "/environment/dashboard",
    roleLabel: "specialist",
  });
  await noOverflow(page, "specialist dashboard desktop");
  const specialistNav = page.getByRole("navigation", { name: "Primary navigation" });
  const specialistLinks = await specialistNav.getByRole("link").allInnerTexts();
  if (specialistLinks[1] !== "Missions") failures.push(`specialist: Missions is not the second navigation link (${specialistLinks.join(", ")})`);

  const notificationButton = page.getByRole("button", { name: "Open notifications" });
  if (await notificationButton.count()) {
    await notificationButton.click();
    await page.getByRole("dialog", { name: "Notifications" }).waitFor();
    if (await page.getByRole("button", { name: "All", exact: true }).count() !== 1) failures.push("notifications: All filter missing");
    if (await page.getByRole("button", { name: "Processing", exact: true }).count() !== 1) failures.push("notifications: Processing filter missing");
    await page.getByRole("dialog", { name: "Notifications" }).getByRole("button", { name: "Close notifications" }).click();
  }

  await page.goto(`${baseUrl}/environment/missions`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Mission context" }).waitFor({ timeout: 20_000 });
  if (await page.getByRole("link", { name: /Create Mission/i }).count()) failures.push("specialist: mission creation control is visible");
  await page.screenshot({ path: `${output}/specialist-missions.png`, fullPage: true });

  for (const [label, width, height] of [
    ["specialist-laptop", 1024, 768],
    ["specialist-tablet", 768, 900],
    ["specialist-mobile", 390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${baseUrl}/environment/dashboard`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Environmental dashboard" }).waitFor({ timeout: 20_000 });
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
    "administrator, researcher, and specialist default dashboards",
    "Dashboard-first role navigation and specialist Missions placement",
    "administrator role-management route",
    "specialist read-only mission directory",
    "notification filters when notifications are authorized",
    "specialist dashboard has no horizontal overflow at desktop, laptop, tablet, or mobile widths",
  ],
  screenshots: 7,
}, null, 2));
