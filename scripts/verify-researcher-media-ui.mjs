import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const host = "127.0.0.1";
const port = "5191";
const baseUrl = `http://${host}:${port}`;
const output = "tmp/verification/researcher-media";
const failures = [];
await mkdir(output, { recursive: true });
const env = Object.fromEntries((await readFile(".env.local", "utf8")).split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^["']|["']$/g, "")]] : [];
}));

async function authorization(email) {
  const client = createClient(
    env.VITE_SUPABASE_URL,
    env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const login = await client.auth.signInWithPassword({ email, password: "MangroScan-Dev-2026!" });
  if (login.error) throw login.error;
  const response = await client.rpc("get_current_authorization").single();
  if (response.error) throw response.error;
  return response.data.permissions ?? [];
}

const researcherPermissions = await authorization("seed.researcher@example.test");
const specialistPermissions = await authorization("seed.specialist@example.test");
const operatorPermissions = await authorization("seed.operator@example.test");
if (!researcherPermissions.includes("media_assets.read") || !researcherPermissions.includes("media_assets.process")) {
  failures.push("authorization: researcher media permissions are incomplete");
}
if (!specialistPermissions.includes("media_assets.read") || specialistPermissions.includes("media_assets.process")) {
  failures.push("authorization: specialist is not read-only");
}
if (operatorPermissions.includes("media_assets.read") || operatorPermissions.includes("media_assets.process")) {
  failures.push("authorization: drone operator received researcher workspace permissions");
}

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", host, "--port", port], {
  cwd: process.cwd(),
  stdio: "ignore",
});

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
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  page.on("pageerror", (error) => failures.push(`runtime: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) {
      failures.push(`console: ${message.text()}`);
    }
  });

  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email").fill("seed.researcher@example.test");
  await page.locator('input[type="password"]').fill("MangroScan-Dev-2026!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Research Intelligence Dashboard" }).waitFor({ timeout: 20000 });
  await page.goto(`${baseUrl}/research/captured-assets`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Captured Assets", exact: true }).waitFor({ timeout: 20000 });
  await page.locator(".analysis-loading").waitFor({ state: "hidden", timeout: 30000 });
  if (await page.locator(".enterprise-error").count()) {
    failures.push(`directory: ${await page.locator(".enterprise-error").innerText()}`);
  }
  const rows = page.locator(".captured-media-table tbody tr");
  const rowCount = await rows.count();
  if (rowCount < 1) {
    failures.push("directory: no synchronized media assets are visible to the seed researcher");
  }
  if (await page.getByLabel("Captured asset filters").count() !== 1) {
    failures.push("directory: filter workspace missing");
  }
  await noOverflow(page, "directory desktop");
  await page.screenshot({ path: `${output}/directory-desktop.png`, fullPage: true });

  if (rowCount > 0) {
    const links = page.getByRole("link", { name: "Open workspace" });
    const linkCount = await links.count();
    if (linkCount < 1) {
      failures.push("directory: asset workspace link missing");
    } else {
      await links.nth(0).click();
      await page.locator(".captured-preview-panel").waitFor({ timeout: 20000 });
      await page.locator(".analysis-loading").waitFor({ state: "hidden", timeout: 30000 }).catch(() => undefined);
      if (await page.locator(".enterprise-error").count()) {
        failures.push(`detail: ${await page.locator(".enterprise-error").innerText()}`);
      }
      if (await page.locator(".captured-capability-card").count() !== 3) {
        failures.push("detail: expected three capability choices");
      }
      if (await page.getByRole("button", { name: "Start processing" }).count() !== 1) {
        failures.push("detail: processing action missing");
      }
      if (await page.locator(".captured-preview-shell img,.captured-preview-shell video").count() !== 1) {
        failures.push("detail: secure image/video preview missing");
      } else {
        const preview = page.locator(".captured-preview-shell img,.captured-preview-shell video");
        let previewLoaded = false;
        for (let attempt = 0; attempt < 40 && !previewLoaded; attempt += 1) {
          previewLoaded = await preview.evaluate((element) =>
            element instanceof HTMLImageElement
              ? element.complete && element.naturalWidth > 0
              : element instanceof HTMLVideoElement && element.readyState > 0
          );
          if (!previewLoaded) await new Promise((resolve) => setTimeout(resolve, 250));
        }
        if (!previewLoaded) failures.push("detail: secure preview did not load media bytes");
      }
      await noOverflow(page, "detail desktop");
      await page.screenshot({ path: `${output}/detail-desktop.png`, fullPage: true });

      await page.setViewportSize({ width: 390, height: 844 });
      await noOverflow(page, "detail mobile");
      await page.screenshot({ path: `${output}/detail-mobile.png`, fullPage: true });
    }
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
  assets: "visible",
  checks: ["desktop directory", "filters", "secure detail preview", "capabilities", "processing action", "mobile overflow"],
  screenshots: 3,
}, null, 2));
