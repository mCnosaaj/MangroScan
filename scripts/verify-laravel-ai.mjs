import assert from "node:assert/strict";
import { createAiApi } from "../src/api/aiCore.ts";
import { inferenceResultRows, summarizeInference } from "../src/services/aiResponseMappers.ts";

const calls = [];
const client = { baseUrl: "http://localhost:8000/api/v1", setUnauthorizedHandler() {}, async request(path, options = {}) { calls.push({ path, options }); return { data: {} }; } };
const api = createAiApi(client);
await api.getServiceOverview();
await api.registerService({ service_name: "FastAPI", base_url: "https://ai.example.test", api_key: "secret", environment: "production", enabled: true });
await api.testService("service-1");
await api.synchronizeService("service-1");
await api.rotateServiceCredential("service-1", "rotated-secret");
await api.listModels({ type: "tree_detector", deployed: true });
await api.getModel("model-1");
await api.deployModelVersion("model-1", "version-1", "Validated for production.");
await api.listJobs({ mission_id: "mission-1", status: "queued", per_page: 100 });
await api.createJob({ mission_id: "mission-1", flight_session_id: "flight-1", job_type: "full_pipeline", media_ids: ["media-1"], parameters: {} }, "queue-key");
await api.getJob("job-1");
await api.retryJob("job-1", "Upstream recovered", "retry-key");
await api.cancelJob("job-2", "No longer required");

assert.deepEqual(calls.map(({ path, options }) => [options.method ?? "GET", path]), [
  ["GET", "/admin/ai-services"], ["POST", "/admin/ai-services"], ["POST", "/admin/ai-services/service-1/test"], ["POST", "/admin/ai-services/service-1/synchronize"], ["POST", "/admin/ai-services/service-1/credentials"],
  ["GET", "/ai-models"], ["GET", "/ai-models/model-1"], ["POST", "/ai-models/model-1/versions/version-1/deploy"], ["GET", "/processing-jobs"], ["POST", "/processing-jobs"], ["GET", "/processing-jobs/job-1"], ["POST", "/processing-jobs/job-1/retry"], ["POST", "/processing-jobs/job-2/cancel"],
]);
assert.equal(calls[1].options.body.api_key, "secret");
assert.deepEqual(calls[4].options.body, { api_key: "rotated-secret" });
assert.deepEqual(calls[7].options.body, { release_notes: "Validated for production." });
assert.equal(calls[9].options.idempotencyKey, "queue-key");
assert.deepEqual(calls[9].options.body.media_ids, ["media-1"]);
assert.equal(calls[11].options.idempotencyKey, "retry-key");
assert.deepEqual(calls[11].options.body, { reason: "Upstream recovered" });
assert.deepEqual(calls[12].options.body, { reason: "No longer required" });

const bbox = { x1: 1, y1: 2, x2: 3, y2: 4 };
const trackedVideo = {
  success: true,
  request_id: "request-video",
  processing_job_id: "job-video",
  processing_time_ms: 90,
  trees_detected: 1,
  unique_tree_count: 1,
  trees: [{ id: 4, track_id: 4, member_track_ids: [4, 7], frame_number: 9, bbox, confidence: 0.88 }],
  per_frame_statistics: [1, 9].map((frame_number) => ({ frame_number, detections: [{ id: 1, bbox, confidence: 0.88 }] })),
};
assert.equal(summarizeInference(trackedVideo).treeCount, 1);
assert.equal(summarizeInference(trackedVideo).resultCount, 1);
assert.deepEqual(inferenceResultRows(trackedVideo).map((row) => row.key), ["track-4"]);
assert.deepEqual(inferenceResultRows({ ...trackedVideo, unique_tree_count: 0, trees: [] }), []);
const legacyVideo = { ...trackedVideo, trees: undefined, unique_tree_count: undefined, trees_detected: 2 };
assert.equal(summarizeInference(legacyVideo).treeCount, 2);
assert.equal(inferenceResultRows(legacyVideo).length, 2);

console.log("Laravel AI service, model, and processing-job adapter verification passed.");
