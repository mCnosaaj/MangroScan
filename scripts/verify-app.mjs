import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const baseUrl = "http://127.0.0.1:5173";
const outputDir = join(tmpdir(), "mangroscan-verification");
mkdirSync(outputDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
});

const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(error.message));

await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Mangrove Monitoring Dashboard" }).waitFor();
await page.screenshot({
  path: `${outputDir}/dashboard-desktop.png`,
  fullPage: true,
});

await page.getByRole("button", { name: "Zoom in" }).click();
await page.getByText("Zoom 15").waitFor();
await page.getByRole("button", { name: "Switch map layer" }).click();
await page.getByText("NDVI layer").waitFor();

await page.getByRole("link", { name: "Map Explorer" }).click();
await page.getByRole("heading", { name: "3D Map Explorer" }).waitFor();
await page.getByText("Map telemetry").waitFor();
await page.getByRole("link", { name: "Dashboard" }).click();
await page.getByRole("heading", { name: "Mangrove Monitoring Dashboard" }).waitFor();

await page.getByRole("button", { name: "Open notifications" }).click();
await page.getByText("Notifications", { exact: true }).waitFor();
await page.getByRole("button", { name: "Mark all notifications read" }).click();

await page.getByRole("button", { name: "New Mission" }).first().click();
await page.getByLabel("Mission name").fill("Verification Canopy Survey");
await page.getByLabel("Survey location").fill("Test Sector Z-1");
await page.getByLabel("Pilot in command").fill("QA Pilot");
await page.getByLabel("Assigned drone").selectOption("DRN-V4-12");
await page.getByLabel("Survey date").fill("2026-06-26");
await page.getByLabel("Start time").fill("09:30");
await page
  .getByLabel("Mission brief")
  .fill("Browser verification mission for the capstone dashboard.");
await page.getByRole("button", { name: "Submit Mission" }).click();
await page.getByText("Mission created and saved locally.").waitFor();
await page.getByText("Verification Canopy Survey").waitFor();

await page.getByRole("link", { name: "Species Analysis" }).click();
await page.getByRole("heading", { name: "Species Analysis" }).waitFor();
await page.getByRole("button", { name: /View Rhizophora apiculata/ }).click();
await page.getByRole("dialog").waitFor();
await page.getByRole("button", { name: "Close dialog" }).click();

await page.getByRole("link", { name: "Biomass Data" }).click();
await page.getByRole("heading", { name: "Biomass & Age Data" }).waitFor();
await page.getByRole("button", { name: "Export CSV" }).click();
await page.getByText("Biomass CSV exported successfully.").waitFor();

await page.getByRole("link", { name: "Fleet Manager" }).click();
await page.getByRole("heading", { name: "Fleet Manager" }).waitFor();
await page.getByRole("button", { name: "Start Maintenance" }).first().click();
await page.getByText("Fleet maintenance state updated.").waitFor();

await page.getByRole("link", { name: "Settings" }).click();
await page.getByRole("heading", { name: "Settings" }).waitFor();
await page.getByRole("button", { name: "Dark" }).click();
await page.getByRole("button", { name: "Save Settings" }).click();
await page.getByText("Dashboard preferences saved.").waitFor();
const theme = await page.evaluate(() => document.documentElement.dataset.theme);
if (theme !== "dark") throw new Error(`Expected dark theme, received ${theme}`);

await page.getByRole("link", { name: "Support" }).click();
await page.getByRole("heading", { name: "Support" }).waitFor();
await page.getByLabel("Name").fill("Capstone Reviewer");
await page.getByLabel("Email").fill("reviewer@example.com");
await page
  .getByRole("textbox", { name: "Message", exact: true })
  .fill("Confirming the support workflow.");
await page.getByRole("button", { name: "Send Request" }).click();
await page.getByText(/mock ticket has been created/i).waitFor();

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Mangrove Monitoring Dashboard" }).waitFor();
await page.getByRole("button", { name: "Open navigation" }).click();
await page.getByRole("navigation", { name: "Primary navigation" }).waitFor();
await page.screenshot({
  path: `${outputDir}/dashboard-mobile.png`,
  fullPage: true,
});

const overflow = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
);
if (overflow > 1) {
  const offenders = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          className: element.className,
          tag: element.tagName,
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
        };
      })
      .filter((item) => item.right > window.innerWidth + 1 || item.left < -1)
      .slice(0, 12),
  );
  throw new Error(
    `Mobile viewport has ${overflow}px horizontal overflow: ${JSON.stringify(offenders)}`,
  );
}

const overlay = await page.evaluate(() =>
  document.querySelector(".vite-error-overlay") ? "ERROR_OVERLAY" : "OK",
);
if (overlay !== "OK") errors.push("Vite error overlay detected");

await browser.close();

if (errors.length) {
  console.error(JSON.stringify({ errors }, null, 2));
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      status: "pass",
      checks: [
        "desktop dashboard rendered",
        "dashboard and map explorer routes",
        "map zoom and layer controls",
        "notifications",
        "mission creation and persistence",
        "species details modal",
        "biomass export",
        "fleet maintenance action",
        "dark theme persistence",
        "support submission",
        "mobile navigation and overflow",
        "no console or Vite overlay errors",
      ],
    },
    null,
    2,
  ),
);
