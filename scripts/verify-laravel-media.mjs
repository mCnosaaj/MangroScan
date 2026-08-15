import assert from "node:assert/strict";
import { createMediaApi } from "../src/api/mediaCore.ts";

const calls = [];
const client = { baseUrl: "http://localhost:8000/api/v1", setUnauthorizedHandler() {}, async request(path, options = {}) { calls.push({ path, options }); return { data: {} }; } };
const api = createMediaApi(client);
const location = { type: "Point", coordinates: [123.139, 9.0694] };
await api.listMedia("flight-1", { type: "image", per_page: 100 });
await api.initiateMediaUpload("flight-1", { file_name: "survey.jpg", file_type: "image", mime_type: "image/jpeg", file_size_bytes: 1024, capture_location: location }, "media-init-key");
await api.finalizeMediaUpload("upload-1", { checksum_sha256: "a".repeat(64) }, "media-final-key");
await api.getMedia("media-1");
await api.updateMediaQuality("media-1", { quality_status: "acceptable", quality_score: 95 });
await api.initiateSensorUpload("flight-1", { file_name: "survey.laz", dataset_type: "lidar_point_cloud", file_format: "LAZ", sensor_id: "sensor-1", file_size_bytes: 2048, spatial_reference: "EPSG:4326" }, "sensor-init-key");
await api.finalizeSensorUpload("upload-2", {}, "sensor-final-key");

assert.deepEqual(calls.map(({ path, options }) => [options.method ?? "GET", path]), [
  ["GET", "/flights/flight-1/media"], ["POST", "/flights/flight-1/media/uploads"], ["POST", "/media/uploads/upload-1/complete"],
  ["GET", "/media/media-1"], ["PATCH", "/media/media-1/quality"], ["POST", "/flights/flight-1/sensor-datasets/uploads"], ["POST", "/sensor-datasets/uploads/upload-2/complete"],
]);
assert.deepEqual(calls[1].options.body.capture_location.coordinates, [123.139, 9.0694]);
assert.equal(calls[1].options.idempotencyKey, "media-init-key");
assert.equal(calls[2].options.idempotencyKey, "media-final-key");
assert.equal(calls[5].options.body.spatial_reference, "EPSG:4326");
assert.equal(calls[6].options.idempotencyKey, "sensor-final-key");
console.log("Laravel media and sensor-dataset adapter verification passed.");
