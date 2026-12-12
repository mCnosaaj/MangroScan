import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = "http://127.0.0.1:5224";
const capture = process.env.MANGROSCAN_SPECIES_CAPTURE_DIR;
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5224", "--strictPort"], {
  stdio: "ignore", windowsHide: true, env: { ...process.env, VITE_API_BASE_URL: `${base}/api/v1` },
});
const user = { user_id: "fixture-specialist", first_name: "Pilar", last_name: "Reyes", email: "pilar@example.test", is_active: true };
const identity = { user, roles: ["Environmental Specialist"], permissions: ["results.read", "species.manage", "validation.read"],
  access_token: "fixture-species-token", expires_at: "2099-01-01T00:00:00Z" };
const species = {
  species_id: "40be8fa2-1544-411c-a73e-80e9c26619d2", scientific_name: "Rhizophora apiculata", common_name: null, local_name: "Bakhaw lalaki",
  description: "## Taxonomy\n\n[Kew Plants of the World Online](https://powo.science.kew.org/taxon/719801-1)",
  is_active: true, typical_growth_rate_cm_per_year: null, cover_photo: null,
  growth_models: [{ growth_model_id: "fixture", model_name: "Fixture model", formula_type: "lookup_table",
    formula_expression: "See fixture values", source_reference: "Fixture source", confidence_notes: "Example only", is_active: false }],
};

let browser;
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await fetch(base).then((response) => response.ok).catch(() => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (capture) await mkdir(capture, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
  for (const width of [390, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 950 } });
    const errors = [];
    let editable;
    let hasReferences = true;
    const editableId = "3b7fe856-a336-49c8-a058-a82e25ace9c7";
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/v1/**", (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.replace("/api/v1", "");
      const send = (data, meta = {}) => route.fulfill({ json: { data, meta } });
      if (path === "/auth/login" || path === "/auth/me") return send(identity);
      if (path === "/health") return send({ status: "ok", db: "ok", storage: "ok", queue: "ok" });
      if (path === "/species") {
        if (route.request().method() === "POST") {
          editable = { ...route.request().postDataJSON(), species_id: editableId, cover_photo: null };
          return send(editable);
        }
        const search = url.searchParams.get("search")?.toLowerCase() ?? "";
        const found = url.searchParams.get("status") !== "archived" && [species.scientific_name, species.local_name].some((value) => value.toLowerCase().includes(search));
        return send(found ? [species] : [], { total: found ? 1 : 0, page: 1, last_page: 1 });
      }
      if (path === `/species/${species.species_id}`) return send(species);
      if (path === `/species/${editableId}`) {
        if (route.request().method() === "PATCH") editable = { ...editable, ...route.request().postDataJSON() };
        if (route.request().method() === "DELETE") {
          assert.equal(route.request().postDataJSON().confirm_name, "Browser fixture");
          if (hasReferences) return route.fulfill({ status: 409, json: { error: { code: "CONFLICT", message: "This species is referenced by existing records." } } });
          editable = undefined;
          return send({ species_id: editableId });
        }
        return send(editable);
      }
      if (path.endsWith("/photos")) return send([], { cover_photo_id: null });
      return send([]);
    });
    await page.goto(`${base}/login`);
    await page.getByLabel("Email address").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill("Fixture42!");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL((url) => url.pathname !== "/login");
    await page.goto(`${base}/environment/species`);
    await page.getByRole("heading", { name: "Species Reference", exact: true }).waitFor();
    const openNavigation = page.getByRole("button", { name: "Open navigation" });
    if (width < 900) await openNavigation.click();
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Species Reference" }).click();
    const search = page.getByRole("searchbox", { name: "Search by name" });
    await search.fill("missing");
    await page.getByText("No species match this search.").waitFor();
    await search.fill("BAKHAW");
    await page.getByRole("link", { name: /Rhizophora apiculata/ }).waitFor();
    await page.getByLabel("Status", { exact: true }).selectOption("archived");
    await page.getByText("No species match this search.").waitFor();
    await page.getByLabel("Status", { exact: true }).selectOption("active");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.getByRole("link", { name: /Rhizophora apiculata/ }).waitFor();
    if (capture) await page.screenshot({ path: join(capture, `species-catalog-${width}.png`) });
    await page.getByRole("link", { name: /Rhizophora apiculata/ }).click();
    await page.getByRole("heading", { name: "Rhizophora apiculata" }).waitFor();
    const reference = page.getByRole("link", { name: "Kew Plants of the World Online" });
    try {
      assert.match(await reference.getAttribute("href", { timeout: 5000 }), /^https:\/\/powo.science.kew.org/);
    } catch (error) {
      console.error(page.url(), (await page.locator("body").innerText()).slice(-2800), errors);
      throw error;
    }
    await page.getByText("Fixture model (archived)", { exact: true }).click();
    await page.getByText("Example only").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.deepEqual(errors, []);
    if (capture) await page.screenshot({ path: join(capture, `species-detail-${width}.png`) });
    if (width === 1440) {
      await page.getByRole("link", { name: "All species" }).click();
      await page.getByRole("button", { name: "Add species", exact: true }).click();
      const editor = page.getByRole("dialog", { name: "Add species" });
      await editor.getByLabel("Scientific name (required)").fill("Browser fixture");
      await editor.getByLabel("Botanical description (Markdown)").fill("## Browser fixture");
      if (capture) await page.screenshot({ path: join(capture, "species-create-1440.png") });
      await editor.getByRole("button", { name: "Save species" }).click();
      await page.getByRole("heading", { name: "Browser fixture", level: 1 }).waitFor();
      await page.getByRole("button", { name: "Edit species", exact: true }).click();
      const editing = page.getByRole("dialog", { name: "Edit species" });
      await editing.getByLabel("Common name").fill("Browser edit");
      if (capture) await page.screenshot({ path: join(capture, "species-edit-1440.png") });
      await editing.getByRole("button", { name: "Save species" }).click();
      await page.getByText("Browser edit", { exact: true }).waitFor();
      for (const action of ["Archive", "Restore", "Archive"]) {
        await page.getByRole("button", { name: action, exact: true }).click();
        await page.getByRole("dialog", { name: `${action} species` }).getByRole("button", { name: `${action} species` }).click();
        await page.getByRole("dialog", { name: `${action} species` }).waitFor({ state: "hidden" });
      }
      await page.getByRole("button", { name: "Delete", exact: true }).click();
      const deletion = page.getByRole("dialog", { name: "Permanently delete species" });
      await deletion.getByLabel("Type the scientific name to confirm").fill("Browser fixture");
      await deletion.getByRole("button", { name: "Delete species" }).click();
      await deletion.getByText("This species is referenced by existing records.", { exact: true }).waitFor();
      assert.ok(editable, "A rejected deletion keeps the record available.");
      hasReferences = false;
      await deletion.getByRole("button", { name: "Delete species" }).click();
      await page.getByRole("heading", { name: "Species Reference", exact: true }).waitFor();
      assert.equal(editable, undefined);
    }
    await page.close();
  }
  console.log("Specialist catalog and profile checks passed at 390, 768 and 1440 px.");
} finally {
  await browser?.close();
  server.kill();
}
