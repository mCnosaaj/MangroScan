import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
const server = spawn("npm.cmd", ["run", "dev", "--", "--host", "127.0.0.1", "--port", "5173"], { cwd: process.cwd(), shell: true, stdio: "ignore" });
for (let attempt = 0; attempt < 30; attempt += 1) {
  try { const response = await fetch("http://127.0.0.1:5173"); if (response.ok) break; } catch { /* server is starting */ }
  await new Promise((resolve) => setTimeout(resolve, 250));
}
const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
page.on("pageerror", (error) => errors.push(error.message));
await page.goto("http://127.0.0.1:5173", { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "MangroScan Operations Overview" }).waitFor();
const routes = [
  ["Survey Sites","Survey Site Management"],["Missions","Mission Planning"],["Flight Sessions","Flight Sessions & Sorties"],
  ["Captured Data","Captured Data Upload & Storage"],["AI Processing","AI Processing Job Monitor"],["Tree Observations","Tree Detection & Counting Results"],
  ["Species Classification","Mangrove Species Classification"],["Height & Age Estimates","Canopy Height & Age Estimates"],["Geospatial Map","Geospatial Mangrove Map"],
  ["Field Validation","Field Validation & Ground Truth"],["Accuracy Metrics","Accuracy Metrics"],["Reports & Exports","Reports & Export Center"],
  ["Drones & Sensors","Drones, Sensors & Batteries"],["Users & Roles","Users & Role-Based Access"],["Audit Logs","Audit Logs & System Activity"],["Settings","System Settings & Reference Data"],
];
for (const [link, heading] of routes) { await page.getByRole("link", { name: link, exact: true }).click(); await page.getByRole("heading", { name: heading, exact: true }).waitFor(); }
const modalChecks = [
  ["/survey-sites","Add Survey Site","Add Survey Site"],["/flight-sessions","Add Flight Session","Add Flight Session"],
  ["/captured-data","Upload Dataset","Upload Dataset"],["/ai-processing","Start Processing Job","Start Processing Job"],
  ["/field-validation","Create Validation Session","Create Validation Session"],["/reports-exports","Generate Report","Generate Report"],
  ["/hardware","Add Drone","Add Drone"],["/users-roles","Create User","Create User"],["/settings","Add Species","Add Mangrove Species"],
];
for (const [route, button, title] of modalChecks) { await page.goto(`http://127.0.0.1:5173${route}`, { waitUntil: "networkidle" }); await page.getByRole("button", { name: button, exact: true }).first().click(); await page.getByRole("heading", { name: title, exact: true }).waitFor(); await page.getByRole("button", { name: "Close dialog" }).click(); }
await page.goto("http://127.0.0.1:5173/missions", { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Create Mission", exact: true }).last().click();
await page.getByLabel("Mission title").fill("Verification Mangrove Survey");
await page.getByLabel("Mission objective").selectOption({ label: "Species classification and distribution" });
await page.getByRole("button", { name: /Continue/ }).click();
await page.getByLabel("Survey site").selectOption("site-01");
await page.getByLabel("Coverage target").fill("8"); await page.getByRole("button", { name: /Continue/ }).click();
await page.getByLabel("Assigned drone").selectOption("DRN-M3E-02"); await page.getByLabel("Assigned pilot").selectOption({ label: "Paolo Reyes" }); await page.getByLabel("Approved by").selectOption({ label: "Dr. Mara Villanueva" });
await page.getByRole("button", { name: /Continue/ }).click();
await page.getByLabel("Planned start").fill("2026-07-10T06:00"); await page.getByLabel("Planned end").fill("2026-07-10T09:00");
await page.getByRole("button", { name: "Create Mission", exact: true }).last().click();
await page.getByText(/created and saved locally/i).waitFor();
await page.goto("http://127.0.0.1:5173/missions", { waitUntil: "networkidle" }); await page.getByText("Verification Mangrove Survey").waitFor();
await page.goto("http://127.0.0.1:5173/flight-sessions", { waitUntil: "networkidle" }); await page.getByRole("button", { name: "Review Failed Checklist" }).click(); await page.getByText("Flight cannot proceed", { exact: false }).waitFor(); await page.getByRole("button", { name: "Close dialog" }).click();
await page.goto("http://127.0.0.1:5173/captured-data", { waitUntil: "networkidle" }); await page.getByRole("button", { name: "Retry SDS-0442" }).click(); await page.getByText(/upload retried successfully/i).waitFor();
await page.goto("http://127.0.0.1:5173/ai-processing", { waitUntil: "networkidle" }); await page.getByRole("button", { name: "Retry Processing Job" }).click(); await page.getByText(/queued for retry/i).waitFor();
await page.setViewportSize({ width: 390, height: 844 }); await page.goto("http://127.0.0.1:5173", { waitUntil: "networkidle" }); await page.getByRole("button", { name: "Open navigation" }).click();
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (overflow > 1) errors.push(`Mobile horizontal overflow: ${overflow}px`);
await browser.close(); server.kill(); if (errors.length) { console.error(JSON.stringify({ errors }, null, 2)); process.exit(1); }
console.log(JSON.stringify({ status: "pass", checks: ["17 routes", "9 create modals", "four-step mission creation", "failed checklist gate", "upload retry", "AI retry", "mobile navigation and overflow", "no browser errors"] }, null, 2));
