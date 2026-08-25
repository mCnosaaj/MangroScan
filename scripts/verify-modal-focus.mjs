import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const executableCandidates = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);

let executablePath = "";
for (const candidate of executableCandidates) {
  try {
    await access(candidate);
    executablePath = candidate;
    break;
  } catch {
    // Try the next supported browser installation.
  }
}
assert.ok(executablePath, "Chrome or Edge is required for the modal focus regression test.");

const server = await createServer({
  root: process.cwd(),
  server: { host: "127.0.0.1", port: 0 },
});
let browser;

try {
  await server.listen();
  const baseUrl = server.resolvedUrls?.local[0];
  assert.ok(baseUrl, "The Vite focus-test server did not expose a local URL.");

  browser = await chromium.launch({ executablePath, headless: true });
  const page = await browser.newPage();
  await page.goto(new URL("scripts/fixtures/modal-focus.html", baseUrl).href, { waitUntil: "domcontentloaded" });

  const siteTrigger = page.getByRole("button", { name: "Open site form" });
  await siteTrigger.click();
  const siteName = page.getByLabel("Site name");
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Site name");
  assert.equal(await siteName.evaluate((element) => element === document.activeElement), true);
  await siteName.pressSequentially("Mangrove monitoring site");
  assert.equal(await siteName.inputValue(), "Mangrove monitoring site");
  assert.equal(await siteName.evaluate((element) => element === document.activeElement), true);
  await siteName.press("ArrowLeft");
  await siteName.press("Backspace");
  assert.equal(await siteName.evaluate((element) => element === document.activeElement), true);
  await siteName.press("Tab");
  assert.equal(await page.getByLabel("Site notes").evaluate((element) => element === document.activeElement), true);
  await page.getByRole("button", { name: "Close dialog" }).click();
  assert.equal(await siteTrigger.evaluate((element) => element === document.activeElement), true);

  const missionTrigger = page.getByRole("button", { name: "Open mission form" });
  await missionTrigger.click();
  const objective = page.getByLabel("Mission objective");
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Mission objective");
  assert.equal(await objective.evaluate((element) => element === document.activeElement), true);
  await objective.pressSequentially("Survey restored mangrove plots at low tide.");
  assert.equal(await objective.inputValue(), "Survey restored mangrove plots at low tide.");
  assert.equal(await objective.evaluate((element) => element === document.activeElement), true);
  await objective.press("Control+A");
  await objective.pressSequentially("Validate canopy observations.");
  assert.equal(await objective.inputValue(), "Validate canopy observations.");
  assert.equal(await objective.evaluate((element) => element === document.activeElement), true);
  await objective.press("Escape");
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await missionTrigger.evaluate((element) => element === document.activeElement), true);

  console.log("Shared modal focus regression verification passed for site and mission forms.");
} finally {
  await browser?.close();
  await server.close();
}
