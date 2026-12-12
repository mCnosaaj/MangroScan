import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { chromium } from "playwright-core";

const api = process.env.MANGROSCAN_SPECIES_LIVE_API ?? "http://127.0.0.1:8874/api/v1";
assert.equal(new URL(api).hostname, "127.0.0.1", "Use an isolated or development API on loopback.");
const tokenFile = process.env.MANGROSCAN_SPECIES_BROWSER_SESSION;
assert.ok(tokenFile, "Supply a temporary development specialist session file.");
const session = JSON.parse(await readFile(tokenFile, "utf8"));
const capture = process.env.MANGROSCAN_SPECIES_CAPTURE_DIR;
const base = "http://127.0.0.1:5226";
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5226", "--strictPort"], {
  stdio: "ignore", windowsHide: true, env: { ...process.env, VITE_API_BASE_URL: api },
});
const name = `Browser verification ${Date.now()}`;
let browser;
let fixtureId;
let cleanupRequired = false;

function png(shade) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(64, 0);
  header.writeUInt32BE(64, 4);
  header[8] = 8;
  const pixels = Buffer.alloc(65 * 64, shade);
  for (let row = 0; row < 64; row++) pixels[row * 65] = 0;
  const chunk = (kind, data) => {
    const body = Buffer.concat([Buffer.from(kind), data]);
    const length = Buffer.alloc(4);
    const checksum = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    checksum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, checksum]);
  };
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)), chunk("IEND", Buffer.alloc(0))]);
}

async function fillPhoto(dialog, label, shade) {
  await dialog.getByLabel(label, { exact: true }).setInputFiles({ name: `fixture-${shade}.png`, mimeType: "image/png", buffer: png(shade) });
  await dialog.getByLabel("Description", { exact: true }).fill(`Browser test photograph ${shade}`);
  await dialog.getByLabel("Photographer", { exact: true }).fill("Development test fixture");
  await dialog.getByLabel("Copyright holder").fill("Development test fixture");
  await dialog.getByLabel("Source URL").fill("https://example.test/species-fixture");
  await dialog.getByLabel("License category").selectOption("CC0");
  await dialog.getByLabel("License URL").fill("https://creativecommons.org/publicdomain/zero/1.0/");
  await dialog.getByLabel("Required attribution").fill("Development test fixture");
}

async function cleanup() {
  if (!cleanupRequired) return;
  const headers = { Authorization: `Bearer ${session.accessToken}`, "Content-Type": "application/json", Accept: "application/json" };
  if (!fixtureId) {
    const query = new URLSearchParams({ search: name, status: "all" });
    const response = await fetch(`${api}/species?${query}`, { headers });
    if (response.ok) fixtureId = (await response.json()).data.find((species) => species.scientific_name === name)?.species_id;
  }
  if (!fixtureId) return;
  const url = `${api}/species/${fixtureId}`;
  const gallery = await fetch(`${url}/photos`, { headers });
  if (gallery.ok) {
    for (const photo of (await gallery.json()).data) await fetch(`${url}/photos/${photo.photo_id}`, { method: "DELETE", headers });
  }
  await fetch(url, { method: "PATCH", headers, body: JSON.stringify({ is_active: false }) });
  const deleted = await fetch(url, { method: "DELETE", headers, body: JSON.stringify({ confirm_name: name }) });
  if (!deleted.ok && deleted.status !== 404) console.error("Fixture cleanup failed", fixtureId, deleted.status);
}

async function checkReferencedDeletion(page, protectedId) {
  assert.match(protectedId, /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i);
  await page.goto(`${base}/environment/species/${protectedId}`);
  const protectedName = "Archived verification taxon";
  const heading = page.getByRole("heading", { name: protectedName, exact: true, level: 1 });
  await heading.waitFor();
  await page.getByText("Isolated QA browser fixture (archived)", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const deletion = page.getByRole("dialog", { name: "Permanently delete species" });
  await deletion.getByLabel("Type the scientific name to confirm").fill(protectedName);
  const [response] = await Promise.all([
    page.waitForResponse((candidate) => candidate.request().method() === "DELETE" && candidate.url() === `${api}/species/${protectedId}`),
    deletion.getByRole("button", { name: "Delete species", exact: true }).click(),
  ]);
  assert.equal(response.status(), 409);
  await deletion.getByText("Scientific records still reference this species. Keep it archived.", { exact: true }).waitFor();
  assert.equal(await heading.innerText(), protectedName);
  console.log("Live PostgreSQL rejected deletion of the archived fixture referenced by a growth model.");
}

async function checkPredictionReference(page, treeId) {
  await page.goto(`${base}/results/trees/${encodeURIComponent(treeId)}?tab=species`);
  await page.getByRole("heading", { name: "Species classification evidence", exact: true }).waitFor({ timeout: 90000 });
  const prediction = page.getByRole("link", { name: "Rhizophora mucronata", exact: true }).first();
  assert.match(await prediction.getAttribute("href"), /^\/environment\/species\//);
  await prediction.click();
  await page.getByRole("heading", { name: "Rhizophora mucronata", exact: true, level: 1 }).waitFor();
  console.log("Opened the species profile from a persisted AI classification.");
}

async function checkExpandedCollection(page) {
  const material = [
    { name: "Sonneratia alba", image: "Section of a flower with pale stamens", source: /inaturalist\.org\/photos\//, captureName: "live-sonneratia-alba" },
    { name: "Brownlowia tersa", image: "Photograph of a preserved herbarium specimen from Philippines, voucher L.4220043", source: /gbif\.org\/occurrence\//, captureName: "live-brownlowia-voucher" },
  ];
  for (const entry of material) {
    await page.goto(`${base}/environment/species`);
    await page.getByRole("searchbox", { name: "Search by name" }).fill(entry.name);
    await page.getByRole("link", { name: new RegExp(entry.name) }).click();
    await page.getByRole("heading", { name: entry.name, exact: true, level: 1 }).waitFor();
    const photo = page.getByRole("img", { name: entry.image });
    await photo.waitFor();
    await photo.evaluate((element) => element.decode());
    assert.match(await page.getByRole("link", { name: "Source photograph" }).getAttribute("href"), entry.source);
    if (entry.name === "Sonneratia alba") {
      await page.getByText(/regional synthesis lists this taxon in .*Negros Oriental/i).waitFor();
      assert.match(await page.getByRole("link", { name: "Regional botanical evidence" }).getAttribute("href"), /mangrove-summit-proceedings/);
    }
    if (capture) await page.screenshot({ path: join(capture, `${entry.captureName}-1440.png`), fullPage: true });
  }
}

try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await fetch(base).then((response) => response.ok).catch(() => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (capture) await mkdir(capture, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((identity) => { sessionStorage.setItem("mangroscan.api.session", JSON.stringify(identity)); }, session);
  const protectedId = process.env.MANGROSCAN_SPECIES_PROTECTED_PROFILE;
  if (protectedId) await checkReferencedDeletion(page, protectedId);
  const predictionTreeId = process.env.MANGROSCAN_SPECIES_PREDICTION_TREE;
  if (predictionTreeId) await checkPredictionReference(page, predictionTreeId);
  await page.goto(`${base}/environment/species`);
  await page.getByRole("heading", { name: "Species Reference", exact: true }).waitFor();
  const cover = page.locator(".species-grid img").first();
  await cover.waitFor({ timeout: 90000 }).catch(async (error) => {
    console.error((await page.locator("main").innerText()).slice(0, 1000));
    throw error;
  });
  await cover.evaluate((element) => element.decode());
  if (capture) {
    await page.locator(".species-grid img").nth(7).waitFor({ timeout: 90000 });
    await page.screenshot({ path: join(capture, "live-species-catalog-1440.png") });
  }
  const search = page.getByRole("searchbox", { name: "Search by name" });
  const nipa = page.getByRole("link", { name: /Nypa fruticans/ });
  for (const searchTerm of ["Nypa fruticans", "Nipa palm", "nipa"]) {
    const [response] = await Promise.all([
      page.waitForResponse((candidate) => new URL(candidate.url()).searchParams.get("search") === searchTerm, { timeout: 10000 }),
      search.fill(searchTerm),
    ]);
    assert.ok(response.ok());
    await nipa.waitFor();
  }
  if (capture) await page.screenshot({ path: join(capture, "live-species-search-1440.png") });
  await nipa.click();
  await page.getByRole("heading", { name: "Nypa fruticans", level: 1 }).waitFor();
  const image = page.getByRole("img", { name: "Cluster of nipa palm fruit in Sarawak, Malaysia" });
  await image.waitFor();
  assert.ok(await image.evaluate((element) => element.complete && element.naturalWidth > 0));
  await page.getByText(/Bernard DUPONT, CC BY-SA 2.0/).waitFor();
  const source = page.getByRole("link", { name: "Source photograph" });
  assert.match(await source.getAttribute("href"), /^https:\/\/commons.wikimedia.org\//);
  const taxonomy = page.getByRole("link", { name: "Taxonomic record" });
  const taxonomyUrl = await taxonomy.getAttribute("href");
  assert.equal(new URL(taxonomyUrl).hostname, "powo.science.kew.org");
  const [reference] = await Promise.all([page.waitForEvent("popup"), taxonomy.click()]);
  await reference.waitForURL((url) => url.hostname === "powo.science.kew.org" && url.pathname === new URL(taxonomyUrl).pathname);
  await reference.close();
  if (capture) await page.screenshot({ path: join(capture, "live-nypa-1440.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  if (capture) await page.screenshot({ path: join(capture, "live-nypa-390.png"), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.getByRole("link", { name: "All species" }).click();
  await search.fill("Avicennia spp.");
  await page.getByRole("link", { name: /Avicennia spp\./ }).click();
  const growth = page.getByRole("region", { name: "Growth models" });
  await growth.locator("summary").click();
  await growth.getByText("Expression", { exact: true }).waitFor();
  if (capture) {
    await growth.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(capture, "live-growth-model-1440.png") });
  }
  await page.getByRole("link", { name: "All species" }).click();
  await page.getByRole("button", { name: "Add species", exact: true }).click();
  const create = page.getByRole("dialog", { name: "Add species" });
  await create.getByLabel("Scientific name (required)").fill(name);
  await create.getByLabel("Botanical description (Markdown)").fill("Temporary development browser fixture.");
  if (capture) await page.screenshot({ path: join(capture, "live-species-create-1440.png"), animations: "disabled" });
  cleanupRequired = true;
  await create.getByRole("button", { name: "Save species" }).click();
  await page.getByRole("heading", { name, exact: true, level: 1 }).waitFor({ timeout: 90000 });
  fixtureId = new URL(page.url()).pathname.split("/").at(-1);
  await page.getByRole("button", { name: "Add photograph" }).click();
  const upload = page.getByRole("dialog", { name: "Add photograph" });
  await fillPhoto(upload, "Photograph", 100);
  if (capture) await page.screenshot({ path: join(capture, "live-photo-management-1440.png") });
  await upload.getByRole("button", { name: "Save photograph" }).click();
  await page.getByRole("img", { name: "Browser test photograph 100" }).waitFor();
  await page.getByRole("button", { name: "Edit photograph" }).click();
  const replacement = page.getByRole("dialog", { name: "Edit photograph" });
  await fillPhoto(replacement, "Replacement image", 180);
  await replacement.getByRole("button", { name: "Save photograph" }).click();
  await page.getByRole("img", { name: "Browser test photograph 180" }).waitFor();
  await page.getByRole("button", { name: "Remove photograph", exact: true }).click();
  await page.getByRole("dialog", { name: "Remove reference photograph" }).getByRole("button", { name: "Remove photograph", exact: true }).click();
  await page.getByText("No verified photographs are available for this entry.").waitFor();
  await page.getByRole("button", { name: "Edit species" }).click();
  const edit = page.getByRole("dialog", { name: "Edit species" });
  await edit.getByLabel("Common name").fill("Live QA fixture");
  if (capture) await page.screenshot({ path: join(capture, "live-species-edit-1440.png") });
  await edit.getByRole("button", { name: "Save species" }).click();
  await page.getByText("Live QA fixture", { exact: true }).waitFor();
  for (const action of ["Archive", "Restore", "Archive"]) {
    await page.getByRole("button", { name: action, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: `${action} species` });
    await dialog.getByRole("button", { name: `${action} species` }).click();
    await dialog.waitFor({ state: "hidden" });
  }
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const deletion = page.getByRole("dialog", { name: "Permanently delete species" });
  await deletion.getByLabel("Type the scientific name to confirm").fill(name);
  await deletion.getByRole("button", { name: "Delete species", exact: true }).click();
  await page.getByRole("heading", { name: "Species Reference", exact: true }).waitFor();
  cleanupRequired = false;
  await checkExpandedCollection(page);
  assert.deepEqual(errors, []);
  console.log("Live PostgreSQL catalog, imported photo and attribution, complete species lifecycle and photo upload, replacement and removal passed.");
} finally {
  await cleanup();
  await browser?.close();
  server.kill();
}
