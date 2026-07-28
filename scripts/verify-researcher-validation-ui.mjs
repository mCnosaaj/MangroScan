import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { mkdir, readFile } from "node:fs/promises";
import { spawn } from "node:child_process";

const host = "127.0.0.1";
const port = "5187";
const baseUrl = `http://${host}:${port}`;
const output = "tmp/verification/researcher-validation";
const password = "MangroScan-Dev-2026!";
const stamp = Date.now().toString(36).toUpperCase();
const sessionName = `UI Confidence Validation ${stamp}`;
const reviewNote = `UI validation review ${stamp}`;
await mkdir(output, { recursive: true });

const env = Object.fromEntries((await readFile(".env.local", "utf8")).split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^["']|["']$/g, "")]] : [];
}));
const api = createClient(
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", host, "--port", port], {
  cwd: process.cwd(),
  stdio: "ignore",
});
const failures = [];
let sessionId = "";
let flagId = "";
let missionId = "";
let candidateId = "";
let assigneeId = "";

const settle = (milliseconds = 450) => new Promise((resolve) => setTimeout(resolve, milliseconds));
async function rpc(name, args = {}) {
  const result = await api.rpc(name, args);
  if (result.error) throw result.error;
  return result.data;
}
async function apiSignIn(email = "seed.researcher@example.test") {
  const signedIn = await api.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
}
async function cleanupFixture() {
  await api.auth.signOut();
  await apiSignIn();
  const sessions = await api.from("validation_sessions").select("validation_session_id").like("session_name", "UI Confidence Validation %");
  if (sessions.error) throw sessions.error;
  const ids = [...new Set([...(sessions.data ?? []).map((item) => item.validation_session_id), ...(sessionId ? [sessionId] : [])])];
  if (ids.length) {
    const removed = await api.from("validation_sessions").delete().in("validation_session_id", ids);
    if (removed.error) throw removed.error;
  }
  const flags = await api.from("confidence_review_flags").select("flag_id").like("review_note", "UI validation review %");
  if (flags.error) throw flags.error;
  const flagIds = [...new Set([...(flags.data ?? []).map((item) => item.flag_id), ...(flagId ? [flagId] : [])])];
  if (flagIds.length) {
    const removed = await api.from("confidence_review_flags").delete().in("flag_id", flagIds);
    if (removed.error) throw removed.error;
  }
  await api.auth.signOut();
}
async function prepareCandidate() {
  await apiSignIn();
  const scopes = await rpc("get_researcher_validation_scopes");
  const mission = scopes.missions.find((item) => item.mission_code === "MISSION-SIIT-BASELINE-001") ?? scopes.missions[0];
  const specialist = scopes.assignees.find((item) => item.role_code === "environmental_specialist")
    ?? scopes.assignees.find((item) => item.role_code === "researcher");
  if (!mission || !specialist) throw new Error("Validation UI fixture lacks a mission or assignee.");
  const queue = await rpc("get_confidence_review_queue", {
    p_mission_id: mission.mission_id,
    p_result_type: "detection",
    p_page: 1,
    p_page_size: 100,
  });
  const candidate = queue.records.find((item) => !item.flag_id && item.tree_observation_id);
  if (!candidate) throw new Error("No unflagged low-confidence detection is available for UI verification.");
  missionId = mission.mission_id;
  candidateId = candidate.result_id;
  assigneeId = specialist.user_id;
  await api.auth.signOut();
}
async function spa(page, path) {
  await page.evaluate((nextPath) => {
    history.pushState(null, "", nextPath);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);
}
async function signIn(page, email) {
  await page.getByLabel("Email").fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
async function clickUnique(locator, label) {
  const count = await locator.count();
  if (count !== 1) throw new Error(`${label}: expected one element, found ${count}.`);
  await locator.click();
}
async function noOverflow(page, name) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) failures.push(`${name}: horizontal overflow ${overflow}px`);
}
async function mapClick(page, ariaLabel, xRatio, yRatio) {
  const editor = page.locator(`[aria-label="${ariaLabel}"]`);
  const guard = editor.locator(".map-interaction-overlay");
  const map = editor.locator(".leaflet-container");
  await map.waitFor({ state: "visible", timeout: 20000 });
  await map.scrollIntoViewIfNeeded();
  if (await guard.isVisible()) await guard.click();
  if (await map.getAttribute("aria-disabled") !== "false") throw new Error(`${ariaLabel}: map did not unlock after activating its interaction guard.`);
  const box = await map.boundingBox();
  if (!box) throw new Error(`${ariaLabel}: map has no bounding box.`);
  await map.click({ position: { x: box.width * xRatio, y: box.height * yRatio } });
  await settle(250);
}
async function waitWorkspaceCount(page, selector, count) {
  await page.waitForFunction(
    ({ target, expected }) => document.querySelectorAll(target).length === expected,
    { target: selector, expected: count },
    { timeout: 30000 },
  );
}
async function selectGroundRecord(select, fieldCode) {
  const labels = await select.locator("option").allTextContents();
  const label = labels.find((item) => item.startsWith(fieldCode));
  if (!label) throw new Error(`Ground-truth option ${fieldCode} was not found.`);
  await select.selectOption({ label });
}
async function createFieldRecord(page, index, xRatio, yRatio) {
  const code = `UI-GT-${stamp}-${index}`;
  const form = page.getByTestId("ground-truth-form");
  await form.getByLabel("Field code").fill(code);
  const species = form.getByLabel("Ground-truth species");
  const options = await species.locator("option").count();
  if (options < 2) throw new Error("Ground-truth species options are empty.");
  await species.selectOption({ index: 1 });
  await form.getByLabel("Height (m)").fill(String(7 + index * .6));
  await form.getByLabel("Reference age (years)").fill(String(9 + index * 1.4));
  await form.getByLabel("DBH (cm)").fill(String(16 + index));
  await form.getByLabel("Crown diameter (m)").fill(String(3 + index * .3));
  await form.getByLabel("Field photo path").fill(`validation-photos/${code}.jpg`);
  await form.getByLabel("Field notes").fill(`UI field evidence ${index}.`);
  await form.getByLabel("Age limitations").fill("Approximate field reference with explicit uncertainty.");
  await mapClick(page, "Ground-truth point", xRatio, yRatio);
  const saveButton = page.getByRole("button", { name: "Save ground-truth record" });
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Save ground-truth record");
    return Boolean(button && !button.disabled);
  }, undefined, { timeout: 10000 });
  await clickUnique(saveButton, `save field record ${index}`);
  await form.getByLabel("Field code").waitFor({ state: "visible", timeout: 30000 });
  await page.waitForFunction(
    (expected) => document.querySelectorAll('select[aria-label="Selected ground-truth record"] option').length === expected + 1,
    index,
    { timeout: 30000 },
  );
  return code;
}

try {
  await cleanupFixture();
  await prepareCandidate();
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try { if ((await fetch(baseUrl)).ok) break; } catch { /* preview is starting */ }
    await settle(250);
  }

  const browser = await chromium.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on("pageerror", (error) => failures.push(`runtime: ${error.message}`));

  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "domcontentloaded" });
  await signIn(page, "seed.researcher@example.test");
  await page.getByRole("heading", { name: "Research Intelligence Dashboard" }).waitFor({ timeout: 20000 });

  await spa(page, `/research/confidence-review?mission=${missionId}&type=detection`);
  await page.getByRole("heading", { name: "Mission-Aware Confidence Review" }).waitFor({ timeout: 20000 });
  await page.locator(".analysis-loading").waitFor({ state: "hidden", timeout: 30000 });
  const candidate = page.locator(`[data-result-id="${candidateId}"]`);
  await clickUnique(candidate, "unflagged confidence candidate");
  await page.locator('[data-testid="confidence-inspector"]').getByText("Source image", { exact: true }).waitFor();
  if (await page.locator(".sidebar__nav a.active").count() !== 1) failures.push("confidence review: expected one active sidebar leaf");
  if (await page.locator(".confidence-group-strip button").count() < 1) failures.push("confidence review: grouped queue is empty");
  if (await page.locator(".leaflet-container").count() < 1) failures.push("confidence review: map is missing");
  await page.locator(".confidence-inspector textarea").fill(reviewNote);
  await clickUnique(page.getByRole("button", { name: "Save note" }), "save review note");
  await page.locator('[data-testid="confidence-inspector"]').getByText("In Review", { exact: true }).waitFor({ timeout: 30000 });
  await page.locator(".confidence-inspector select").selectOption(assigneeId);
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Assign");
    return Boolean(button && !button.disabled);
  }, undefined, { timeout: 10000 });
  await clickUnique(page.getByRole("button", { name: "Assign", exact: true }), "assign review");
  await page.locator('[data-testid="confidence-inspector"]').getByText("Assigned", { exact: true }).waitFor({ timeout: 30000 });
  await clickUnique(page.getByRole("button", { name: "Flag for validation" }), "flag for field validation");
  await page.locator('[data-testid="confidence-inspector"]').getByText("Awaiting Field Validation", { exact: true }).waitFor({ timeout: 30000 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Mission-Aware Confidence Review" }).waitFor({ timeout: 20000 });
  await page.locator(".analysis-loading").waitFor({ state: "hidden", timeout: 30000 });
  await clickUnique(page.locator(`[data-result-id="${candidateId}"]`), "persisted confidence candidate");
  await page.locator('[data-testid="confidence-inspector"]').getByText("Awaiting Field Validation", { exact: true }).waitFor({ timeout: 20000 });
  await noOverflow(page, "confidence review desktop");
  await page.screenshot({ path: `${output}/01-confidence-review.png`, fullPage: true });

  const flagLookup = await (async () => {
    await apiSignIn();
    const result = await api.from("confidence_review_flags").select("flag_id").eq("review_note", reviewNote).maybeSingle();
    await api.auth.signOut();
    if (result.error || !result.data) throw result.error ?? new Error("UI-created confidence flag was not persisted.");
    return result.data.flag_id;
  })();
  flagId = flagLookup;

  await clickUnique(page.getByRole("button", { name: "Start validation" }), "open validation creation");
  await page.getByRole("heading", { name: "Start Field Validation" }).waitFor();
  await page.getByLabel("Session name").fill(sessionName);
  await page.getByLabel("Assigned validator").selectOption(assigneeId);
  await clickUnique(page.getByRole("button", { name: "Create validation session" }), "create validation session");
  await page.waitForURL(/\/research\/validation\/[0-9a-f-]{36}$/i, { timeout: 30000 });
  sessionId = new URL(page.url()).pathname.split("/").at(-1);
  await page.getByRole("heading", { name: sessionName }).waitFor({ timeout: 30000 });
  const initialObservations = page.locator('[data-testid="validation-observation-list"] button');
  if (await initialObservations.count() < 1) throw new Error("Validation workspace has no AI observations.");
  await noOverflow(page, "validation workspace desktop");
  await page.screenshot({ path: `${output}/02-validation-workspace.png`, fullPage: true });

  const code1 = await createFieldRecord(page, 1, .48, .48);
  const code2 = await createFieldRecord(page, 2, .52, .50);
  const code3 = await createFieldRecord(page, 3, .55, .53);
  await page.screenshot({ path: `${output}/03-ground-truth-records.png`, fullPage: true });

  const observations = page.locator('[data-testid="validation-observation-list"] button');
  const observationCount = await observations.count();
  if (observationCount < 3) throw new Error("Validation workspace has fewer than three AI observations.");
  const groundSelect = page.getByLabel("Selected ground-truth record");

  await observations.nth(0).click();
  await selectGroundRecord(groundSelect, code1);
  await clickUnique(page.getByRole("button", { name: "Confirm match" }), "confirm match");
  await waitWorkspaceCount(page, '[data-testid="validation-match-row"]', 1);

  await observations.nth(1).click();
  await selectGroundRecord(groundSelect, code2);
  await clickUnique(page.getByRole("button", { name: "Save correction" }), "save correction");
  await waitWorkspaceCount(page, '[data-testid="validation-match-row"]', 2);

  await observations.nth(2).click();
  await clickUnique(page.getByRole("button", { name: "Record false positive" }), "record false positive");
  await waitWorkspaceCount(page, '[data-testid="validation-match-row"]', 3);

  await selectGroundRecord(groundSelect, code3);
  await clickUnique(page.getByRole("button", { name: "Record false negative" }), "record false negative");
  await waitWorkspaceCount(page, '[data-testid="validation-match-row"]', 4);

  await clickUnique(page.getByRole("button", { name: "Recompute accuracy" }), "recompute accuracy");
  await waitWorkspaceCount(page, '[data-testid="validation-metric-row"]', 8);
  if (await page.getByText("Snapshot preserved", { exact: true }).count() !== 3) failures.push("validation: expected three AI-linked original snapshots");
  for (const decision of ["Matched", "Corrected", "False Positive", "False Negative"]) {
    if (await page.getByText(decision, { exact: true }).count() < 1) failures.push(`validation: ${decision} decision not visible`);
  }
  await page.screenshot({ path: `${output}/04-decisions-and-metrics.png`, fullPage: true });

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: sessionName }).waitFor({ timeout: 30000 });
  await waitWorkspaceCount(page, '[data-testid="validation-match-row"]', 4);
  await waitWorkspaceCount(page, '[data-testid="validation-metric-row"]', 8);
  if (await page.getByLabel("Selected ground-truth record").locator("option").count() !== 4) failures.push("refresh: expected three field records");
  await page.screenshot({ path: `${output}/05-refresh-persistence.png`, fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await settle();
  await noOverflow(page, "validation workspace mobile");
  await page.screenshot({ path: `${output}/06-validation-mobile.png`, fullPage: true });

  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor({ timeout: 20000 });
  await signIn(page, "seed.operator@example.test");
  await page.getByRole("heading", { name: "Flight Operations Dashboard" }).waitFor({ timeout: 20000 });
  await spa(page, "/research/validation");
  await page.getByRole("heading", { name: "You do not have permission to view this page" }).waitFor({ timeout: 20000 });
  await browser.close();
} finally {
  server.kill();
  try {
    await cleanupFixture();
  } catch (error) {
    failures.push(`cleanup: ${error instanceof Error ? error.message : "failed"}`);
  }
}

if (failures.length) {
  console.error(JSON.stringify({ status: "fail", failures, sessionId, flagId }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({
  status: "pass",
  screenshots: 6,
  confidenceStatusPersistence: true,
  validationSessionCreated: true,
  groundTruthRecords: 3,
  decisions: ["matched", "corrected", "false_positive", "false_negative"],
  accuracyMetrics: 8,
  refreshPersistence: true,
  unauthorizedRoleDenied: true,
  horizontalOverflow: 0,
  cleanup: true,
}, null, 2));
