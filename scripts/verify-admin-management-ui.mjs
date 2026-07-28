import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";

const host = "127.0.0.1";
const port = "5184";
const baseUrl = `http://${host}:${port}`;
const output = "tmp/verification/admin-management";
const stamp = Date.now().toString().slice(-8);
await mkdir(output, { recursive: true });

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", host, "--port", port], {
  cwd: process.cwd(),
  stdio: "ignore",
});
const failures = [];

async function open(page, path, heading, createButton) {
  await page.evaluate((nextPath) => {
    history.pushState(null, "", nextPath);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);
  try {
    await page.getByRole("heading", { name: heading }).waitFor({ timeout: 20000 });
  } catch (error) {
    await page.screenshot({ path: `${output}/route-failure.png`, fullPage: true });
    console.error(JSON.stringify({
      path,
      url: page.url(),
      text: await page.locator("#root").innerText().catch(() => "root unavailable"),
    }, null, 2));
    throw error;
  }
  const search = page.locator(".toolbar__search input, .dataset-toolbar input");
  if (await search.count() === 1) {
    await search.fill("");
    await page.waitForTimeout(250);
  }
  if (await page.locator(".table-pagination").count() !== 1) failures.push(`${path}: pagination missing`);
  if (createButton && await page.getByRole("button", { name: createButton }).count() !== 1) {
    failures.push(`${path}: ${createButton} missing`);
  }
}

async function create(page, buttonName, values) {
  await page.getByRole("button", { name: buttonName }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  for (const [label, value] of Object.entries(values)) {
    const control = dialog.getByLabel(label);
    if (Array.isArray(value)) await control.selectOption(value);
    else if (typeof value === "object") await control.selectOption(value);
    else await control.fill(value);
  }
  await dialog.getByRole("button", { name: "Save record" }).click();
  await page.waitForTimeout(1200);
  if (await page.getByRole("dialog").isVisible()) {
    throw new Error(`Save failed: ${await page.locator(".error-message").innerText().catch(() => "no visible error")}`);
  }
}

async function remove(page, marker) {
  await reveal(page, marker);
  const row = page.locator("tbody tr").filter({ hasText: marker });
  if (await row.count() !== 1) {
    failures.push(`cleanup: could not uniquely find ${marker}`);
    return;
  }
  const button = row.locator("button.button--danger");
  if (await button.count() !== 1) {
    failures.push(`cleanup: delete action missing for ${marker}`);
    return;
  }
  await button.click();
  await row.waitFor({ state: "hidden", timeout: 20000 });
}

async function reveal(page, marker) {
  const match = page.getByText(marker, { exact: true });
  if (await match.count() === 0) {
    const search = page.locator(".toolbar__search input, .dataset-toolbar input");
    if (await search.count() === 1) await search.fill(marker);
  }
  await page.waitForTimeout(1200);
  if (await page.getByText(marker, { exact: true }).count() === 0) {
    throw new Error(JSON.stringify({
      marker,
      error: await page.locator(".error-message").innerText().catch(() => ""),
      rows: await page.locator("tbody").innerText().catch(() => ""),
    }));
  }
}

async function purge(page, path, heading, createButton, prefix) {
  await open(page, path, heading, createButton);
  const search = page.locator(".toolbar__search input, .dataset-toolbar input");
  await search.fill(prefix);
  await page.waitForTimeout(500);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const rows = page.locator("tbody tr").filter({ hasText: prefix });
    const count = await rows.count();
    if (count === 0) return;
    const row = rows.first();
    const button = row.locator("button.button--danger");
    if (await button.count() !== 1 || !await button.isEnabled()) return;
    await button.click();
    await page.waitForTimeout(500);
  }
  failures.push(`cleanup: too many stale records for ${prefix}`);
}

try {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try { if ((await fetch(baseUrl)).ok) break; } catch { /* preview starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  const browser = await chromium.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on("pageerror", (error) => failures.push(`runtime: ${error.message}`));
  page.on("dialog", (dialog) => void dialog.accept());

  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email").fill("seed.admin@example.test");
  await page.locator('input[type="password"]').fill("MangroScan-Dev-2026!");
  await page.getByRole("button", { name: "Sign in" }).click();
  try {
    await page.getByRole("heading", { name: "System Administration" }).waitFor({ timeout: 20000 });
  } catch (error) {
    await page.screenshot({ path: `${output}/login-failure.png`, fullPage: true });
    console.error(JSON.stringify({
      url: page.url(),
      body: await page.locator("main").innerText().catch(() => "main unavailable"),
    }, null, 2));
    throw error;
  }

  const modelName = `UI Model ${stamp}`;
  await open(page, "/admin/ai-models/registry", "AI Model Registry", "Create AI model");
  await create(page, "Create AI model", {
    "Model name": modelName,
    "Task type": { value: "species_classifier" },
    "Description": "Temporary authenticated management verification",
    "Status": { value: "active" },
  });
  await reveal(page, modelName);

  const versionName = `0.0.${stamp}`;
  await open(page, "/admin/ai-models/versions", "AI Model Versions", "Create model version");
  await create(page, "Create model version", {
    "AI model": { label: modelName },
    "Version": versionName,
    "Artifact path": `verification/${stamp}/model.onnx`,
    "Status": { value: "draft" },
  });
  await reveal(page, versionName);

  const droneCode = `UI-DRN-${stamp}`;
  const droneName = `Verification Drone ${stamp}`;
  await open(page, "/admin/hardware/drones", "Drone Fleet", "Create drone");
  await create(page, "Create drone", {
    "Asset code": droneCode,
    "Drone name": droneName,
    "Manufacturer": "MangroScan QA",
    "Model": "Verifier",
    "Serial number": `SN-${stamp}`,
    "Status": { value: "available" },
  });
  await reveal(page, droneCode);

  const sensorCode = `UI-SNS-${stamp}`;
  const sensorName = `Verification Sensor ${stamp}`;
  await open(page, "/admin/hardware/sensors", "Sensors", "Create sensor");
  await create(page, "Create sensor", {
    "Assigned drone": { label: droneName },
    "Asset code": sensorCode,
    "Sensor name": sensorName,
    "Sensor type": "multispectral",
    "Manufacturer": "MangroScan QA",
    "Model": "Verifier",
    "Serial number": `SNS-${stamp}`,
    "Status": { value: "active" },
  });
  await reveal(page, sensorCode);

  const calibrationMethod = `UI calibration ${stamp}`;
  await open(page, "/admin/hardware/calibrations", "Sensor Calibrations", "Record calibration");
  await create(page, "Record calibration", {
    "Sensor": { label: sensorName },
    "Calibrated at": "2026-07-27T09:00",
    "Calibrated by": "Automated administrator verification",
    "Method": calibrationMethod,
    "Valid until": "2027-07-27T09:00",
    "Evidence file path": `verification/${stamp}/calibration.pdf`,
    "Notes": "Temporary record; removed after verification",
  });
  await reveal(page, calibrationMethod);

  const permissionCode = `custom.ui_verify_${stamp}`;
  await open(page, "/admin/access/permissions", "Permission Catalog", "Create permission");
  await create(page, "Create permission", {
    "Permission code": permissionCode,
    "Description": "Temporary UI verification permission",
  });
  await reveal(page, permissionCode);

  const roleCode = `ui_verifier_${stamp}`;
  await open(page, "/admin/access/roles", "Roles and Access Profiles", "Create role");
  await create(page, "Create role", {
    "Role code": roleCode,
    "Display name": `UI Verifier ${stamp}`,
    "Granted permissions": [permissionCode],
  });
  await reveal(page, roleCode);

  await open(page, "/admin/users", "Users & Role-Based Access", "Invite User");
  await page.getByRole("button", { name: "Invite User" }).click();
  await page.getByRole("dialog").waitFor();
  await page.getByLabel("Assigned role").selectOption(roleCode);
  await page.getByRole("button", { name: "Cancel" }).click();

  const missionCode = `UI-MSN-${stamp}`;
  await open(page, "/admin/missions", "Mission Management", "Create mission");
  await page.getByRole("button", { name: "Create mission" }).click();
  const missionDialog = page.getByRole("dialog");
  await missionDialog.waitFor();
  const site = missionDialog.getByLabel("Survey site");
  await site.selectOption({ index: 1 });
  await missionDialog.getByLabel("Mission code").fill(missionCode);
  await missionDialog.getByLabel("Mission title").fill(`Verification Mission ${stamp}`);
  await missionDialog.getByLabel("Objective").fill("Temporary administrator workflow verification");
  await missionDialog.getByLabel("Planned start").fill("2026-08-01T08:00");
  await missionDialog.getByLabel("Planned end").fill("2026-08-01T12:00");
  await missionDialog.getByLabel("Coverage target (ha)").fill("1.25");
  await missionDialog.getByLabel("Status").selectOption("planned");
  await missionDialog.getByRole("button", { name: "Save record" }).click();
  await missionDialog.waitFor({ state: "hidden", timeout: 20000 });
  await reveal(page, missionCode);
  await page.screenshot({ path: `${output}/mission-management.png`, fullPage: true });

  await remove(page, missionCode);
  await open(page, "/admin/access/roles", "Roles and Access Profiles", "Create role");
  await remove(page, roleCode);
  await open(page, "/admin/access/permissions", "Permission Catalog", "Create permission");
  await remove(page, permissionCode);
  await open(page, "/admin/hardware/calibrations", "Sensor Calibrations", "Record calibration");
  await remove(page, calibrationMethod);
  await open(page, "/admin/hardware/sensors", "Sensors", "Create sensor");
  await remove(page, sensorCode);
  await open(page, "/admin/hardware/drones", "Drone Fleet", "Create drone");
  await remove(page, droneCode);
  await open(page, "/admin/ai-models/versions", "AI Model Versions", "Create model version");
  await remove(page, versionName);
  await open(page, "/admin/ai-models/registry", "AI Model Registry", "Create AI model");
  await remove(page, modelName);

  await purge(page, "/admin/missions", "Mission Management", "Create mission", "UI-MSN-");
  await purge(page, "/admin/access/roles", "Roles and Access Profiles", "Create role", "ui_verifier_");
  await purge(page, "/admin/access/permissions", "Permission Catalog", "Create permission", "custom.ui_verify_");
  await purge(page, "/admin/hardware/calibrations", "Sensor Calibrations", "Record calibration", "UI calibration");
  await purge(page, "/admin/hardware/sensors", "Sensors", "Create sensor", "UI-SNS-");
  await purge(page, "/admin/hardware/drones", "Drone Fleet", "Create drone", "UI-DRN-");
  await purge(page, "/admin/ai-models/versions", "AI Model Versions", "Create model version", "verification/");
  await purge(page, "/admin/ai-models/registry", "AI Model Registry", "Create AI model", "UI Model");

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
  verified: ["missions", "ai_models", "ai_model_versions", "drones", "sensors", "calibrations", "users", "roles", "permissions", "pagination"],
  cleanup: "pass",
  screenshot: `${output}/mission-management.png`,
}, null, 2));
