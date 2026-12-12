import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const port = "5212";
const web = `http://127.0.0.1:${port}`;
const ai = process.env.MANGROSCAN_REFERENCE_AI_URL ?? "http://localhost:8001";
const reference = "/api/v1/spatial/datasets/site-001";
const capture = process.env.MANGROSCAN_ACCESS_CAPTURE_DIR;
const before = process.env.MANGROSCAN_SPATIAL_BASELINE === "1";
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", port, "--strictPort"], { stdio: "ignore", windowsHide: true });

const read = async (url) => {
  const response = await fetch(url);
  assert.ok(response.ok, `${response.status} for ${url}`);
  return response.json();
};

let browser;
try {
  const [analysis, manifest, pointCloud, scenes, inventory] = await Promise.all(
    ["analysis", "manifest", "point-cloud", "scenes", "trees"].map((path) => read(`${ai}${reference}/${path}`)),
  );
  const summary = analysis.dataset_analysis;
  const measuredTrees = inventory.trees.filter((tree) => tree.lifecycle_status === "active" && tree.measurements?.height?.value_m != null);
  const sample = measuredTrees.find((tree) => tree.measurements?.trunk_diameter?.value_m != null && tree.species?.scientific_name) ?? measuredTrees[0];
  assert.equal(summary.scene_count, scenes.scenes.length);
  assert.equal(summary.renderable_point_count, pointCloud.point_count);
  assert.ok(sample);
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await fetch(web).then((response) => response.ok).catch(() => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 125));
  }
  if (capture) await mkdir(capture, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  const standalone = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  await standalone.goto(`${ai}/spatial?dataset=site-001`);
  await standalone.locator("#trees").getByText(sample.tree_id, { exact: false }).first().waitFor({ timeout: 60_000 });
  if (capture && before) await standalone.screenshot({ path: join(capture, "spatial-reference-1440.png"), fullPage: true });
  await standalone.close();

  for (const width of before ? [390, 1440, 1920] : [360, 390, 768, 1024, 1440, 1920]) {
    const page = await browser.newPage({ viewport: { width, height: width < 768 ? 844 : 960 } });
    const seen = new Set();
    const identity = {
      user: { user_id: "spatial-fixture", first_name: "Sam", last_name: "Fixture", email: "sam@example.test", is_active: true },
      roles: ["Researcher"], permissions: ["missions.read", "sites.read", "media.read"],
      access_token: "spatial-fixture-token", expires_at: "2099-01-01T00:00:00Z",
    };
    await page.route("**/api/v1/**", async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.split("/api/v1")[1];
      if (path === "/health") return route.fulfill({ json: url.port === "8001"
        ? { status: "healthy", models_loaded: { detection: true } }
        : { data: { status: "ok", db: "ok", storage: "ok", queue: "ok" } } });
      if (path === "/auth/login" || path === "/auth/me") return route.fulfill({ json: { data: identity } });
      if (path === "/sensor-datasets" || path.includes("/sensor-datasets?") || path.endsWith("/sensor-datasets")) return route.fulfill({ json: { data: [] } });
      const endpoint = path.match(/^\/sensor-datasets\/reference-dataset\/spatial\/(.+)$/)?.[1];
      if (!endpoint) return route.fulfill({ json: { data: [] } });
      assert.equal(route.request().headers().authorization, `Bearer ${identity.access_token}`);
      if (endpoint === "status") return route.fulfill({ json: { data: {
        sensor_dataset_id: "reference-dataset", file_name: "point_cloud.e57", processing_stage: "ready", processing_status: "ready",
        progress_percent: 100, processing_profile: analysis.profile.profile_id, checksum_sha256: analysis.source?.sha256,
        mission_id: "fixture-mission", mission_code: "MSN-E57", site_name: "Reference site", flight_code: "SRT-E57",
      } } });
      const referencePath = endpoint.startsWith("assets/")
        ? `/outputs/spatial/site-001/${endpoint.slice("assets/".length)}` : `${reference}/${endpoint}`;
      const response = await fetch(`${ai}${referencePath}`);
      seen.add(endpoint.split("/")[0]);
      const payload = endpoint === "analysis" ? analysis : endpoint === "manifest" ? manifest : null;
      if (response.ok && payload) return route.fulfill({ json: { data: payload } });
      return route.fulfill({ status: response.status, contentType: response.headers.get("content-type") ?? "application/octet-stream", body: Buffer.from(await response.arrayBuffer()) });
    });
    await page.goto(`${web}/login`);
    await page.getByLabel("Email address").fill(identity.user.email);
    await page.getByLabel("Password", { exact: true }).fill("Fixture42!");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL((url) => url.pathname !== "/login");
    await page.goto(`${web}/research/spatial-datasets/reference-dataset`);
    await page.getByRole("heading", { name: "point_cloud.e57", exact: true }).waitFor();
    await page.getByLabel("Panorama scene selector").waitFor({ timeout: 60_000 });
    assert.equal(await page.getByLabel("Panorama scene selector").locator("option").count(), summary.scene_count);
    if (!before) {
      await page.locator('[data-testid="e57-panorama"][data-state="ready"]').waitFor({ timeout: 60_000 });
      await page.getByTestId("e57-panorama").locator("canvas").first().waitFor();
      await page.waitForFunction(() => !document.querySelector(".spatial-scene-controls")?.textContent.includes("Loading tree observations"));
      if (width === 1440) {
        await page.getByRole("button", { name: "Next scene", exact: true }).click();
        assert.equal(await page.getByLabel("Panorama scene selector").inputValue(), "1");
        await page.locator('[data-testid="e57-panorama"][data-state="ready"]').waitFor({ timeout: 60_000 });
        await page.waitForFunction(() => !document.querySelector(".spatial-scene-controls")?.textContent.includes("Loading tree observations"));
      }
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (capture) await page.screenshot({ path: join(capture, `spatial-panorama-${width}.png`), fullPage: false });
    if (![390, 1440, 1920].includes(width)) { await page.close(); continue; }
    if (before) await page.getByRole("button", { name: sample.tree_id, exact: true }).click();
    else {
      await page.getByLabel("Inspect tree").selectOption(sample.tree_id);
      const inspection = page.getByRole("article", { name: `Measurements for ${sample.tree_id}` });
      if (sample.species?.scientific_name) await inspection.getByText(sample.species.scientific_name, { exact: false }).waitFor();
      if (sample.measurements?.trunk_diameter?.value_m != null) {
        await inspection.getByText(`${sample.measurements.trunk_diameter.value_m} m`, { exact: false }).first().waitFor();
      }
      if (sample.presentation_age?.value_years != null) {
        await inspection.getByText(`≈ ${sample.presentation_age.value_years} years`, { exact: false }).first().waitFor();
      }
      await page.getByText("Dataset summary and provenance", { exact: true }).click();
      await page.getByText(analysis.source.sha256, { exact: true }).waitFor();
      const sourceCount = await page.evaluate((count) => count.toLocaleString(), summary.recorded_point_count);
      await page.getByText(sourceCount, { exact: true }).waitFor();
      await page.getByText("Dataset summary and provenance", { exact: true }).click();
      if (width === 1440) {
        await page.getByRole("button", { name: "Full screen", exact: true }).click();
        await page.getByRole("button", { name: "Exit full screen", exact: true }).click();
      }
      await page.locator('[data-testid="e57-point-cloud"][data-state="ready"]').waitFor({ timeout: 60_000 });
    }
    await page.getByText(`${sample.measurements.height.value_m} m`, { exact: false }).last().waitFor();
    await page.locator(".spatial-stage-panel canvas:visible").first().waitFor({ timeout: 60_000 });
    assert.ok(seen.has("tree-instances-preview"));
    if (capture) {
      await page.locator(".spatial-stage-panel canvas:visible").first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(capture, `spatial-tree-${width}.png`), fullPage: false });
    }
    if (!before && width === 1440) {
      await page.goto(`${web}/research/spatial-datasets/reference-dataset?tree=${encodeURIComponent(sample.tree_id)}`);
      await page.getByRole("article", { name: `Measurements for ${sample.tree_id}` }).waitFor({ timeout: 60_000 });
      await page.locator('[data-testid="e57-point-cloud"][data-state="ready"]').waitFor({ timeout: 60_000 });
    }
    await page.close();
  }
  console.log(`Spatial reference: ${summary.scan_count} scans, ${summary.recorded_point_count} source points, ${summary.scene_count} panoramas, ${summary.active_tree_count} active trees.`);
} finally {
  await browser?.close();
  server.kill();
}
