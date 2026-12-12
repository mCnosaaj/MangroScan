import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const port = "5218";
const base = `http://127.0.0.1:${port}`;
const capture = process.env.MANGROSCAN_ACCESS_CAPTURE_DIR;
const baseline = process.env.MANGROSCAN_SPECIALIST_BASELINE === "1";
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", port, "--strictPort"], { stdio: "ignore", windowsHide: true });
const user = { user_id: "specialist", first_name: "Sam", last_name: "Fixture", email: "sam@example.test", is_active: true };
const identity = { user, roles: ["Environmental Specialist"], permissions: ["validation.read", "validation.decide", "validation.record_ground_truth", "validation.complete", "accuracy.recompute", "missions.read", "results.read", "sites.read"],
  access_token: "fixture-token", expires_at: "2099-01-01T00:00:00Z" };
const mission = { mission_id: "review-mission", mission_code: "MSN-001", mission_title: "Canopy validation", status: "completed" };
const site = { site_id: "site-1", site_code: "DUM-01", site_name: "Sample shoreline" };
const specialist = { user_id: user.user_id, display_name: "Sam Fixture" };
const taxa = [{ species_id: "species-1", scientific_name: "Avicennia marina", common_name: "Grey mangrove" }];
const session = { validation_session_id: "session", mission_id: mission.mission_id, site_id: site.site_id, validated_by: user.user_id,
  status: "open", method: "ground_survey", validation_date: "2026-12-12", notes: null };
const point = (offset) => ({ type: "Point", coordinates: [123.12 + offset, 9.08 + offset] });
const makeTree = (name, confidence, offset) => ({ tree_observation_id: name, tree_code: name, mission_id: mission.mission_id, detection_confidence: confidence,
  validation_status: "unvalidated", tree_location: point(offset), source_media_id: null, bounding_box: null,
  final_species_id: taxa[0].species_id, final_species_name: taxa[0].scientific_name, final_height_meters: 2.7, final_estimated_age_years: null });
const observations = [makeTree("TREE-01", 0.92, 0), makeTree("TREE-02", 0.38, .001), makeTree("TREE-03", 0.75, .002)];
const reference = { ground_truth_id: "field-1", field_code: "FIELD-01", species_id: taxa[0].species_id, is_tree: true,
  ground_location: point(.0015), measured_height_meters: "3.30", created_at: "2026-12-12T08:00:00Z" };

let browser;
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await fetch(base).then((response) => response.ok).catch(() => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 125));
  }
  if (capture) await mkdir(capture, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" });
  for (const width of baseline ? [390, 1440] : [360, 390, 768, 1024, 1440, 1920]) {
    const page = await browser.newPage({ viewport: { width, height: width < 768 ? 844 : 1000 } });
    const matches = [];
    const reviewedObservations = observations.map((tree) => ({ ...tree }));
    let status = "open";
    let metrics = [];
    await page.route("**/api/v1/**", (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.split("/api/v1")[1];
      const send = (data) => route.fulfill({ json: { data } });
      if (path === "/health") return url.port === "8001"
        ? route.fulfill({ json: { status: "healthy", models_loaded: { detection: true } } })
        : send({ status: "ok", db: "ok", storage: "ok", queue: "ok" });
      if (path === "/auth/login" || path === "/auth/me") return send(identity);
      if (path === "/validation/scopes") return send({ missions: [{ ...mission, site, plots: [] }], species: taxa, assignees: [specialist], sessions: [session] });
      if (path === "/validation-sessions") return send([session]);
      if (path === "/validation-sessions/session") return send({
        context: { mission, site, validator: specialist, session: { ...session, status }, plot: null },
        observations: reviewedObservations, ground_truth_records: [reference], matches, metrics, layers: [],
      });
      if (path === "/validation-sessions/session/decisions") {
        const body = route.request().postDataJSON();
        if (body.decision === "corrected") {
          assert.equal(body.tree_observation_id, "TREE-02");
          assert.equal(body.ground_truth_id, reference.ground_truth_id);
          assert.equal(body.accepted_height_m, 3.3);
        } else {
          assert.equal(body.decision, "false_positive");
          assert.equal(body.rejection_reason, "Field visit identified driftwood.");
        }
        const match = { ...body, validation_match_id: `decision-${matches.length + 1}`, match_status: body.decision, validated_by: user.user_id,
          validated_at: "2026-12-12T09:15:00Z", distance_error_meters: null,
          validation_evidence: { original_prediction: { height_m: 2.7 }, ...(body.decision === "corrected" && { accepted_observation: { height_m: 3.3 } }) } };
        const current = reviewedObservations.find((tree) => tree.tree_observation_id === body.tree_observation_id);
        assert.ok(current);
        current.validation_status = body.decision === "corrected" ? "corrected" : "rejected";
        if (body.decision === "corrected") current.final_height_meters = body.accepted_height_m;
        matches.push(match);
        return send(match);
      }
      if (path === "/validation-sessions/session/accuracy/recompute") {
        assert.equal(matches.length, 3);
        metrics = [["count_precision", "0.333333", 3], ["count_recall", "1", 1], ["count_f1", "0.5", 3], ["species_accuracy", "1", 1], ["height_rmse", "0.6", 1], ["age_mae", "0", 0]].map(([code, value, size]) => ({
          accuracy_metric_id: code, metric_type: code, metric_value: value, sample_size: size, computed_at: "2026-12-12T09:16:00Z",
        }));
        return send(metrics);
      }
      if (path === "/validation-sessions/session/complete") {
        assert.equal(metrics.length, 6);
        assert.equal(route.request().postDataJSON().notes, "Field review complete.");
        status = "completed";
        return send({ ...session, status });
      }
      if (path.startsWith("/tree-observations/")) return send({ tree: observations.find((tree) => path.endsWith(tree.tree_observation_id)),
        species_predictions: [{ predicted_species_name: taxa[0].scientific_name, confidence_score: "0.76" }],
        height_estimations: [{ height_meters: "2.70", height_confidence_score: "0.62" }], age_estimations: [], source_media: null });
      return send([]);
    });
    await page.goto(`${base}/login`);
    await page.getByLabel("Email address").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill("Fixture42!");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL((url) => url.pathname !== "/login");
    await page.goto(`${base}/environment/validation/session`);
    const queue = page.getByTestId("validation-observation-list");
    await queue.getByRole("button", { name: /TREE-01/ }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (capture) await page.screenshot({ path: join(capture, `specialist-review-${width}.png`), fullPage: true });
    if (baseline || ![390, 1440].includes(width)) { await page.close(); continue; }
    await page.getByLabel("Search trees").fill("TREE-02");
    assert.equal(await queue.getByRole("button", { name: /TREE-01/ }).count(), 0);
    await queue.getByRole("button", { name: /TREE-02/ }).click();
    await page.getByRole("region", { name: "Original model output" }).getByText("2.7 m", { exact: true }).waitFor();
    await page.getByLabel("Selected ground-truth record").selectOption(reference.ground_truth_id);
    await page.getByLabel("Final accepted height").fill("3.3");
    await page.getByLabel("Search trees").clear();
    await queue.getByRole("button", { name: /TREE-01/ }).click();
    await page.getByRole("dialog", { name: "Discard unsaved decision?" }).getByRole("button", { name: "Keep editing" }).click();
    assert.equal(await page.getByLabel("Final accepted height").inputValue(), "3.3");
    await page.getByRole("button", { name: "Save correction and continue", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Decision saved" }).waitFor();
    assert.equal(matches.length, 1);
    await page.reload();
    await queue.getByRole("button", { name: /TREE-02.*Corrected/i }).click();
    await page.getByRole("region", { name: "Accepted values in this review" }).getByText("3.30 m", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Complete validation", exact: true }).isEnabled(), false);
    if (width === 1440) {
      for (const id of ["TREE-01", "TREE-03"]) {
        await queue.getByRole("button", { name: new RegExp(id) }).click();
        await page.getByLabel("False-positive reason").fill("Field visit identified driftwood.");
        await page.getByRole("button", { name: "Record false positive" }).click();
        await queue.getByRole("button", { name: new RegExp(`${id}.*Rejected`) }).waitFor();
      }
      await page.getByRole("button", { name: "Recompute accuracy", exact: true }).click();
      await page.getByTestId("validation-metric-row").filter({ hasText: "Age MAE" }).getByText("Unavailable").waitFor();
      await page.getByRole("button", { name: "Complete validation", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Complete validation session" });
      await dialog.getByLabel("Completion notes").fill("Field review complete.");
      await dialog.getByRole("button", { name: "Complete session" }).click();
      await page.getByRole("status").filter({ hasText: "Validation session completed" }).waitFor();
      assert.equal(await page.getByText("Record a decision", { exact: true }).count(), 0);
      await queue.getByRole("button", { name: /TREE-02.*Corrected/i }).click();
      await page.getByRole("region", { name: "Accepted values in this review" }).getByText("3.30 m", { exact: true }).waitFor();
      if (capture) await page.screenshot({ path: join(capture, "specialist-completed-1440.png"), fullPage: true });
      await page.reload();
      await page.getByRole("region", { name: "Session progress" }).getByText("Completed", { exact: true }).waitFor();
      assert.equal(await page.getByText("Record a decision", { exact: true }).count(), 0);
    }
    await page.close();
  }
  console.log(baseline ? "Captured the earlier specialist review workspace." : "Specialist queue, original model values, draft protection, correction, readback, accuracy and completion passed.");
} finally {
  await browser?.close();
  server.kill();
}
