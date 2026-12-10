import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const host = "127.0.0.1";
const port = "5192";
const baseUrl = `http://${host}:${port}`;
const buildOutput = process.env.RICH_TEXT_BUILD_DIR ?? "dist";
const captureDir = process.env.RICH_TEXT_CAPTURE_DIR;
const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const failures = [];
if (captureDir) await mkdir(captureDir, { recursive: true });

const identity = {
  user: { user_id: "user-researcher", first_name: "Rina", last_name: "Researcher", email: "browser.researcher@example.test", is_active: true },
  roles: ["Researcher"],
  permissions: ["results.read", "sites.read", "missions.read", "reports.read", "reports.create", "reports.generate", "exports.download"],
};

const mission = {
  mission_id: "mission-1",
  site_id: "site-1",
  mission_code: "MSN-RICH-001",
  mission_title: "Estuary evidence review",
  mission_objective: "Prepare a defensible monitoring report.",
  planned_start_at: "2026-08-25T01:00:00Z",
  status: "completed",
  coverage_target_hectares: 12.5,
};

const sourceSummary = {
  mission: { mission_id: "mission-1", mission_code: "MSN-RICH-001", mission_title: "Estuary evidence review", mission_status: "completed" },
  site: { site_id: "site-1", site_code: "SITE-001", site_name: "Estuary monitoring site" },
  trees: { total: 128, distinct_species: 4, validated: 96, unvalidated: 30, rejected: 2 },
  validation: { sessions: 6, open_sessions: 2, completed_sessions: 4, ground_truth_records: 54 },
  accuracy: { species_accuracy: "0.92", count_precision: "0.90", count_recall: "0.89", count_f1: "0.895", height_rmse: "0.84", age_mae: "1.60" },
};

const baseReport = {
  mission_id: "mission-1",
  site_id: "site-1",
  report_type: "monitoring_summary",
  audience: "Coastal resource managers",
  formats: ["pdf"],
  generated_by: "user-researcher",
  approved_by: null,
  created_at: "2026-08-25T02:00:00Z",
  updated_at: "2026-08-25T02:00:00Z",
};

let draftReport = {
  ...baseReport,
  report_id: "report-draft",
  report_title: "Estuary evidence report",
  report_status: "draft",
  summary: "## Findings\n\nTwelve validated trees.",
  interpretation: "Canopy recovery is stable.",
  limitations: "Sampling was limited to approved flight coverage.",
  recommendations: "Review the eastern transect.",
};

const approvedReport = {
  ...baseReport,
  report_id: "report-approved",
  report_title: "Approved ecological brief",
  report_status: "approved",
  summary: "## Safe findings\n\n**Validated evidence** remains visible.\n\n<script>globalThis.__reportXss = true</script>\n\n[Unsafe link](javascript:alert(1))",
  interpretation: "Stable across the sampled plots.",
  limitations: null,
  recommendations: "1. Repeat the eastern transect.\n2. Review low-confidence observations.",
};

function previewFor(report) {
  return {
    report_id: report.report_id,
    report_title: report.report_title,
    report_status: report.report_status,
    generated_at: report.updated_at,
    has_generated_pdf: false,
    pdf_file_name: null,
    mission: {
      ...sourceSummary.mission,
      survey_date: mission.planned_start_at,
      site_name: sourceSummary.site.site_name,
      site_code: sourceSummary.site.site_code,
      location: sourceSummary.site.site_name,
    },
    totals: { total_detections: 128, manually_verified: 96, ai_generated: 30, georeferenced_count: 0, species_breakdown: [] },
    field_notes: [],
    detections: [],
    map_geojson: { type: "FeatureCollection", features: [] },
    limitations: report.limitations ?? "",
  };
}

const server = spawn(process.execPath, [
  "node_modules/vite/bin/vite.js",
  "preview",
  "--outDir",
  buildOutput,
  "--host",
  host,
  "--port",
  port,
], { cwd: process.cwd(), stdio: "ignore" });

const settle = (milliseconds = 250) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForPreview() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      if ((await fetch(baseUrl)).ok) return;
    } catch {
      // Vite preview is starting.
    }
    await settle();
  }
  throw new Error(`Vite preview did not start at ${baseUrl}.`);
}

function json(route, data, status = 200) {
  return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
}

try {
  await waitForPreview();
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const requests = [];
  let token = "";
  let savedPatch = null;

  page.on("pageerror", (error) => failures.push(`runtime: ${error.message}`));
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
    requests.push({ method: request.method(), path });

    if (!["/health", "/meta/capabilities", "/auth/login"].includes(path)) {
      const authorization = await request.headerValue("authorization");
      if (!token || authorization !== `Bearer ${token}`) failures.push(`${request.method()} ${path} did not use the signed-in researcher token`);
    }

    if (request.method() === "GET" && path === "/health") return json(route, { data: { status: "ok", db: "ok", storage: "ok", queue: "ok", time: "2026-08-25T02:00:00Z" } });
    if (request.method() === "GET" && path === "/meta/capabilities") return json(route, { data: { api_version: "v1", features: {}, limits: {} } });
    if (request.method() === "POST" && path === "/auth/login") {
      token = "browser-rich-text-token";
      return json(route, { data: { ...identity, access_token: token, expires_at: "2099-01-01T00:00:00Z" } });
    }
    if (request.method() === "GET" && path === "/auth/me") return json(route, { data: identity });
    if (request.method() === "GET" && path === "/dashboard/overview") return json(route, { data: {
      missions: { total: 1, by_status: { planned: 0, in_progress: 0, completed: 1, cancelled: 0, failed: 0 } },
      trees: { total: 128, validated: 96, unvalidated: 30, rejected: 2 },
      species: { distinct: 4 }, validation: { sessions: 6, open_sessions: 2, completed_sessions: 4, ground_truth_records: 54 },
      processing: { jobs: 1, queued: 0, running: 0, completed: 1, failed: 0, cancelled: 0 },
    } });
    if (request.method() === "GET" && path === "/missions") return json(route, { data: [mission] });
    if (request.method() === "GET" && path === "/missions/mission-1") return json(route, { data: { mission, team: [], flight_summary: {} } });
    if (request.method() === "GET" && path === "/missions/mission-1/flights") return json(route, { data: [] });
    if (request.method() === "GET" && path === "/sites") return json(route, { data: [] });
    if (request.method() === "GET" && path === "/tree-observations") return json(route, { data: [] });
    if (request.method() === "GET" && path === "/reports") return json(route, { data: [draftReport, approvedReport] });
    if (request.method() === "GET" && path === "/reports/report-draft") return json(route, { data: { report: draftReport, source_summary: sourceSummary } });
    if (request.method() === "GET" && path === "/reports/report-approved") return json(route, { data: { report: approvedReport, source_summary: sourceSummary } });
    if (request.method() === "GET" && path === "/reports/report-draft/preview") {
      return json(route, { data: previewFor(draftReport) });
    }
    if (request.method() === "GET" && path === "/reports/report-approved/preview") {
      return json(route, { data: previewFor(approvedReport) });
    }
    if (request.method() === "GET" && path === "/exported-files") return json(route, { data: [] });
    if (request.method() === "GET" && path === "/user/settings") return json(route, { data: null });
    if (request.method() === "PUT" && path === "/user/settings") {
      return json(route, { data: request.postDataJSON() });
    }
    if (request.method() === "PATCH" && path === "/reports/report-draft") {
      savedPatch = request.postDataJSON();
      draftReport = { ...draftReport, ...savedPatch, updated_at: "2026-08-25T03:00:00Z" };
      return json(route, { data: draftReport });
    }

    failures.push(`unexpected ${request.method()} ${path}`);
    return json(route, { message: "Unexpected rich-text browser request." }, 404);
  });

  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email address").fill(identity.user.email);
  await page.locator('input[type="password"]').fill("browser-test-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Research dashboard" }).waitFor({ timeout: 15_000 });

  const navigation = page.getByRole("navigation", { name: "Primary navigation" });
  await navigation.getByRole("button", { name: "Reports" }).click();
  await navigation.getByRole("link", { name: "Report Center" }).click();
  await page.getByRole("heading", { name: "Evidence reports" }).waitFor({ timeout: 15_000 });

  await page.getByRole("button", { name: "Estuary evidence report" }).click();
  await page.getByRole("heading", { name: "Estuary evidence report" }).waitFor();
  const summaryEditor = page.getByRole("textbox", { name: "Report summary" });
  await summaryEditor.waitFor();
  await summaryEditor.getByText("Findings", { exact: true }).waitFor();
  await summaryEditor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Durable");
  assert.equal(await summaryEditor.evaluate((element) => document.activeElement === element), true, "continuous typing moved focus out of the report editor");
  await page.keyboard.press("Control+Shift+ArrowLeft");
  const summaryToolbar = page.getByRole("toolbar", { name: "Report summary formatting" });
  await summaryToolbar.getByRole("button", { name: "Bold" }).click();
  assert.equal(await summaryEditor.evaluate((element) => document.activeElement === element), true, "toolbar formatting did not restore editor focus");

  const interpretationEditor = page.getByRole("textbox", { name: "Report interpretation" });
  await interpretationEditor.click();
  await page.keyboard.press("Control+A");
  const interpretationToolbar = page.getByRole("toolbar", { name: "Report interpretation formatting" });
  await interpretationToolbar.getByRole("button", { name: "Bullet list" }).click();
  await interpretationToolbar.getByRole("button", { name: "Undo" }).click();
  await interpretationToolbar.getByRole("button", { name: "Redo" }).click();

  const recommendationsEditor = page.getByRole("textbox", { name: "Report recommendations" });
  await recommendationsEditor.click();
  await page.keyboard.press("Control+A");
  const recommendationsToolbar = page.getByRole("toolbar", { name: "Report recommendations formatting" });
  await recommendationsToolbar.getByRole("button", { name: "Add link" }).click();
  const linkInput = page.getByLabel("Link destination");
  await linkInput.fill("https://example.test/field-protocol");
  await page.getByRole("button", { name: "Apply" }).click();
  assert.equal(await recommendationsEditor.evaluate((element) => document.activeElement === element), true, "link insertion did not restore editor focus");

  const limitationsEditor = page.getByRole("textbox", { name: "Report limitations" });
  const limitationsBeforeLimitCheck = await limitationsEditor.innerText();
  await limitationsEditor.fill("x".repeat(19_999));
  assert.equal((await limitationsEditor.innerText()).length, 19_999, "near-limit Markdown content was not accepted");
  await limitationsEditor.press("End");
  await page.keyboard.type("xx");
  assert.equal((await limitationsEditor.innerText()).length, 20_000, "content beyond the 20,000-character Markdown limit was accepted");
  await settle();
  const limitationsMeta = await limitationsEditor
    .locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' rich-text-editor ')][1]")
    .locator(".rich-text-editor__meta")
    .innerText();
  assert.match(limitationsMeta, /Content is limited to 20,000 Markdown characters\./, `limit feedback was not announced: ${limitationsMeta}`);
  await limitationsEditor.fill(limitationsBeforeLimitCheck);

  if (captureDir) await page.screenshot({ path: `${captureDir}/report-markdown-editors.png`, fullPage: true });
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.getByText("Report draft updated.").waitFor();
  assert.ok(savedPatch, "RPT-04 was not submitted");
  assert.match(savedPatch.summary, /\*\*Durable\*\*/, "bold formatting was not serialized as Markdown source");
  assert.match(savedPatch.interpretation, /^- /, "bullet formatting was not serialized as Markdown source");
  assert.match(savedPatch.recommendations, /\[Review the eastern transect\.\]\(https:\/\/example\.test\/field-protocol\)/, "link formatting was not serialized as Markdown source");
  for (const field of ["summary", "interpretation", "limitations", "recommendations"]) {
    assert.doesNotMatch(savedPatch[field] ?? "", /<(?:strong|em|ul|ol|a)\b/i, `${field} was submitted as HTML instead of Markdown`);
  }
  await page.getByRole("textbox", { name: "Report summary" }).getByText("Durable", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Dismiss message" }).click();

  await page.getByRole("button", { name: "Approved ecological brief" }).click();
  await page.getByRole("heading", { name: "Approved ecological brief" }).waitFor();
  await page.getByRole("heading", { name: "Safe findings" }).waitFor();
  assert.equal(await page.locator("script").filter({ hasText: "__reportXss" }).count(), 0, "raw report HTML reached the rendered DOM");
  assert.equal(await page.evaluate(() => globalThis.__reportXss), undefined, "raw report HTML executed");
  const unsafeLink = page.getByRole("link", { name: "Unsafe link" });
  if (await unsafeLink.count()) assert.ok(!((await unsafeLink.getAttribute("href")) ?? "").toLowerCase().startsWith("javascript:"), "unsafe Markdown URL survived rendering");
  if (captureDir) await page.screenshot({ path: `${captureDir}/report-markdown-readonly.png`, fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseUrl}/research/reports`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Evidence reports" }).waitFor({ timeout: 15_000 });
  await page.getByRole("button", { name: "Approved ecological brief" }).click();
  await page.getByRole("heading", { name: "Approved ecological brief" }).waitFor();
  const readOnlyOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(readOnlyOverflow <= 1, `report Markdown view has ${readOnlyOverflow}px horizontal overflow at 390px`);
  if (captureDir) await page.screenshot({ path: `${captureDir}/report-markdown-readonly-mobile.png`, fullPage: true });

  await page.getByRole("button", { name: "Estuary evidence report" }).click();
  await page.getByRole("textbox", { name: "Report summary" }).waitFor();
  const editorOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(editorOverflow <= 1, `report Markdown editor has ${editorOverflow}px horizontal overflow at 390px`);
  if (captureDir) await page.screenshot({ path: `${captureDir}/report-markdown-editors-mobile.png`, fullPage: true });

  assert.ok(requests.some((request) => request.method === "PATCH" && request.path === "/reports/report-draft"), "RPT-04 request was not observed");
  await context.close();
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
  checks: [
    "Markdown source opens as WYSIWYG report content",
    "continuous typing and toolbar focus remain stable",
    "bold, list, link, undo, and redo controls serialize Markdown rather than HTML",
    "the 20,000-character Markdown source limit rejects overflow without losing the saved field value",
    "RPT-04 response reopens as authoritative editor content",
    "raw HTML stays disabled and unsafe URL schemes are removed in read-only rendering",
    "editable and approved report content have no horizontal overflow at 390px",
  ],
}, null, 2));
