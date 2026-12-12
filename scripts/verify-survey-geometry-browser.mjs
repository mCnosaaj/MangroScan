import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const port = "5208";
const base = `http://127.0.0.1:${port}`;
const capture = process.env.MANGROSCAN_ACCESS_CAPTURE_DIR;
const server = spawn(process.execPath, [
  "node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", port, "--strictPort",
], { stdio: "ignore", windowsHide: true });
const identity = {
  user: { user_id: "browser-researcher", first_name: "Sam", last_name: "Fixture", email: "sam@example.test", is_active: true },
  roles: ["Researcher"], permissions: ["sites.read", "sites.manage", "boundaries.manage", "plots.manage"],
  access_token: "browser-fixture-token", expires_at: "2099-01-01T00:00:00Z",
};
const center = { type: "Point", coordinates: [123.125, 9.075] };
const coordinates = [[123.12, 9.07], [123.13, 9.08], [123.12, 9.08], [123.13, 9.07]];

let browser;
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await fetch(base).then((response) => response.ok).catch(() => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 125));
  }
  if (capture) await mkdir(capture, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    let created;
    let updates = 0;
    const plots = [];
    const page = await browser.newPage({ hasTouch: width <= 390, viewport: { width, height: width <= 390 ? 844 : 1000 } });
    await page.route("**/api/v1/**", (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.split("/api/v1")[1];
      const method = route.request().method();
      const send = (data, status = 200) => route.fulfill({ json: { data }, status });
      if (path === "/health") return url.port === "8001"
        ? route.fulfill({ json: { status: "healthy", models_loaded: { detection: true } } })
        : send({ status: "ok", db: "ok", storage: "ok", queue: "ok" });
      if (path === "/auth/login" || path === "/auth/me") return send(identity);
      if (path === "/sites" && method === "POST") {
        const body = route.request().postDataJSON();
        assert.equal(body.site_name, "Mangrove field station");
        assert.equal(body.center_point, undefined);
        assert.equal(body.area_hectares, undefined);
        assert.deepEqual(body.initial_boundary, { type: "Polygon", coordinates: [[coordinates[0], coordinates[3], coordinates[1], coordinates[2], coordinates[0]]] });
        created = {
          ...body, site_id: "fixture-site", center_point: center, area_hectares: 121.6,
          boundaries: [{ boundary_id: "fixture-boundary", boundary_name: "Survey area", boundary_type: "survey_area",
            area_square_meters: 1_216_000, boundary_geom: body.initial_boundary }], plots: [],
        };
        return send(created, 201);
      }
      if (path === "/boundaries/fixture-boundary" && method === "PATCH") {
        updates++;
        const body = route.request().postDataJSON();
        assert.equal(body.boundary_geom.coordinates[0].length, 5);
        assert.ok(body.boundary_geom.coordinates[0].some((point) => point[0] === 123.119));
        Object.assign(created.boundaries[0], body, { area_square_meters: 1_250_000 });
        return send(created.boundaries[0]);
      }
      if (path === "/sites") return send(created ? [created] : []);
      if (path === "/sites/fixture-site/boundaries") return send(created?.boundaries ?? []);
      if (path === "/sites/fixture-site/plots" && method === "POST") {
        const body = route.request().postDataJSON();
        assert.equal(body.site_boundary_id, "fixture-boundary");
        assert.equal(body.plot_code, "PLOT-01");
        const plot = { ...body, plot_id: "fixture-plot", area_square_meters: 49_800 };
        plots.push(plot);
        created.plots = plots;
        return send(plot, 201);
      }
      if (path === "/sites/fixture-site/plots") return send(plots);
      return send({});
    });
    await page.goto(`${base}/login`);
    await page.getByLabel("Email address").fill(identity.user.email);
    await page.getByLabel("Password", { exact: true }).fill("Fixture42!");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL((url) => url.pathname !== "/login");
    await page.goto(`${base}/research/sites/new`);
    await page.getByRole("heading", { name: "Register survey site" }).waitFor();
    const editor = page.getByTestId("geometry-editor");
    await editor.locator(".leaflet-container").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (capture) await page.screenshot({ path: join(capture, `site-create-${width}.png`), fullPage: true });
    if (![390, 1440].includes(width)) { await page.close(); continue; }

    const register = page.getByRole("button", { name: "Register site", exact: true });
    assert.equal(await register.isDisabled(), true);
    await editor.getByRole("button", { name: "Close boundary" }).click();
    await editor.getByRole("alert").getByText(/at least three vertices/).waitFor();
    await editor.getByRole("button", { name: "Draw boundary", exact: true }).click();
    const map = editor.locator(".leaflet-container");
    if (width === 390) await map.tap({ position: { x: 90, y: 140 } });
    else await map.click({ position: { x: 90, y: 140 } });
    await editor.getByText("1 vertex", { exact: true }).waitFor();
    await editor.getByRole("button", { name: "Undo", exact: true }).click();
    await page.getByLabel("Site code").fill("DUM-01");
    await page.getByLabel("Site name").fill("Mangrove field station");
    await page.getByLabel(/City \/ Municipality/).fill("Dumaguete");
    await editor.getByText("Locate and edit using coordinates").focus();
    await page.keyboard.press("Enter");
    const addPoint = editor.getByRole("group", { name: "Add vertex", exact: true });
    await addPoint.getByLabel("Latitude").fill("95");
    await addPoint.getByLabel("Longitude").fill("123.1");
    await addPoint.getByRole("button", { name: "Add vertex" }).click();
    await addPoint.getByRole("alert").getByText(/Enter valid WGS 84/).waitFor();
    const add = async ([longitude, latitude]) => {
      await addPoint.getByLabel("Latitude").fill(`${latitude}`);
      await addPoint.getByLabel("Longitude").fill(`${longitude}`);
      await addPoint.getByRole("button", { name: "Add vertex" }).click();
    };
    for (const vertex of coordinates) await add(vertex);
    await editor.getByText(/cross or touch/).waitFor();
    await editor.getByRole("button", { name: "Clear", exact: true }).click();
    for (const index of [0, 3, 1, 2]) await add(coordinates[index]);
    await editor.getByText(/Preview area/).waitFor();
    await editor.getByRole("button", { name: "Close boundary" }).click();
    await editor.getByRole("button", { name: "Confirm boundary" }).click();
    if (capture) await page.screenshot({ path: join(capture, `site-confirm-${width}.png`), fullPage: true });
    await register.click();
    await page.waitForURL("**/research/sites/fixture-site/boundaries");
    const saved = page.getByRole("row", { name: /Survey area/ });
    await saved.getByText("1,216,000 m²").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (capture) await page.screenshot({ path: join(capture, `site-boundary-${width}.png`), fullPage: true });
    await saved.getByRole("button", { name: "Edit geometry" }).click();
    await editor.getByText("Locate and edit using coordinates").click();
    const position = editor.getByRole("group", { name: "Selected position" });
    await position.getByLabel("Longitude").fill("123.119");
    await position.getByRole("button", { name: "Move selected point" }).click();
    await editor.getByRole("button", { name: "Close boundary" }).click();
    await editor.getByRole("button", { name: "Confirm boundary" }).click();
    await page.getByRole("button", { name: "Save boundary" }).click();
    await saved.getByText("1,250,000 m²").waitFor();
    assert.equal(updates, 1);
    await page.goto(`${base}/research/sites/fixture-site/plots`);
    await page.getByLabel("Plot code").fill("PLOT-01");
    await page.getByLabel("plot name").fill("Transect A");
    assert.equal(await page.getByLabel("Site boundary").inputValue(), "fixture-boundary");
    await editor.getByText("Locate and edit using coordinates").click();
    for (const vertex of [[123.122, 9.072], [123.124, 9.072], [123.124, 9.074], [123.122, 9.074]]) await add(vertex);
    await editor.getByRole("button", { name: "Close boundary" }).click();
    await editor.getByRole("button", { name: "Confirm boundary" }).click();
    await page.getByRole("button", { name: "Save monitoring plot" }).click();
    await page.getByRole("row", { name: /Transect A/ }).getByText("49,800 m²").waitFor();
    await page.close();
  }
  console.log("Survey registration layout at six widths and boundary create/edit and plot registration at 390 and 1440 px passed.");
} finally {
  await browser?.close();
  server.kill();
}
