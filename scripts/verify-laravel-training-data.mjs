import assert from "node:assert/strict";
import { createTrainingDataApi } from "../src/api/trainingDataCore.ts";

const calls = [];
const client = { baseUrl: "http://localhost:8000/api/v1", setUnauthorizedHandler() {}, async request(path, options = {}) { calls.push({ path, options }); return { data: [] }; } };
const api = createTrainingDataApi(client);

await api.listDatasets({ type: "training", source: "mission", page: 1 });
await api.createDataset({ dataset_name: "Coastal trees", dataset_type: "training", source: "mission", version_label: "v1" });
await api.attachDatasetItem("dataset-1", { media_id: "media-1", label_file_path: "labels/media-1.json", label_format: "coco", annotation_status: "draft" });
await api.listAnnotationProjects({ status: "active", page: 1 });
await api.createAnnotationProject({ name: "August review", dataset_type: "training", mission_id: "mission-1", status: "active" });
await api.replaceAnnotationObjects("item-1", [{ class_id: "species-1", bbox: [10, 20, 30, 40], attributes: { occluded: false } }]);
await api.createAnnotationExport("project-1", "geojson");

assert.deepEqual(calls.map(({ path, options }) => [options.method ?? "GET", path]), [
  ["GET", "/training-datasets"], ["POST", "/training-datasets"], ["POST", "/training-datasets/dataset-1/items"],
  ["GET", "/annotation/projects"], ["POST", "/annotation/projects"], ["PUT", "/annotation/items/item-1/objects"],
  ["POST", "/annotation/projects/project-1/exports"],
]);
assert.deepEqual(calls[0].options.query, { type: "training", source: "mission", page: 1 });
assert.deepEqual(calls[2].options.body, { media_id: "media-1", label_file_path: "labels/media-1.json", label_format: "coco", annotation_status: "draft" });
assert.equal(calls[5].options.body.objects[0].class_id, "species-1");
assert.deepEqual(calls[6].options.body, { format: "geojson" });
console.log("Laravel training dataset and annotation adapter verification passed.");
