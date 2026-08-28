import assert from "node:assert/strict";
import { createValidationApi } from "../src/api/validationCore.ts";

const calls = [];
const client = { baseUrl: "http://localhost:8000/api/v1", setUnauthorizedHandler() {}, async request(path, options = {}) { calls.push({ path, options }); return { data: path === "/validation/scopes" ? { missions: [], species: [], assignees: [], sessions: [] } : [] }; } };
const api = createValidationApi(client);
await api.scopes();
await api.listSessions({ mission_id: "mission-1", status: "open", page: 1 });
await api.createSession({ mission_id: "mission-1", site_id: "site-1", validated_by: "user-1", validation_date: "2026-08-25", method: "ground_survey" });
await api.workspace("session-1");
await api.createGroundTruth("session-1", { location: { type: "Point", coordinates: [123.81, 10.31] }, health_status: "healthy", is_tree: true });
await api.createDecision("session-1", { tree_observation_id: "tree-1", decision: "false_positive" });
await api.recomputeAccuracy("session-1");
await api.complete("session-1", "Field review complete.");
await api.listConfidenceReview({ mission_id: "mission-1", severity: "high", page: 1 });
await api.updateConfidenceReview("result-1", { status: "assigned", assigned_to: "user-1", review_note: "Field review needed." });

assert.deepEqual(calls.map(({ path, options }) => [options.method ?? "GET", path]), [
  ["GET", "/validation/scopes"], ["GET", "/validation-sessions"], ["POST", "/validation-sessions"],
  ["GET", "/validation-sessions/session-1"], ["POST", "/validation-sessions/session-1/ground-truth"],
  ["POST", "/validation-sessions/session-1/decisions"], ["POST", "/validation-sessions/session-1/accuracy/recompute"],
  ["POST", "/validation-sessions/session-1/complete"],
  ["GET", "/confidence-review"], ["PUT", "/confidence-review/result-1"],
]);
assert.deepEqual(calls[1].options.query, { mission_id: "mission-1", status: "open", page: 1 });
assert.deepEqual(calls[5].options.body, { tree_observation_id: "tree-1", decision: "false_positive" });
assert.equal(calls[5].options.body.ground_truth_id, undefined);
assert.deepEqual(calls[7].options.body, { notes: "Field review complete." });
assert.deepEqual(calls[8].options.query, { mission_id: "mission-1", severity: "high", page: 1 });
assert.deepEqual(calls[9].options.body, { status: "assigned", assigned_to: "user-1", review_note: "Field review needed." });
console.log("Laravel validation lifecycle adapter verification passed.");
