import assert from "node:assert/strict";
import { createResultsApi } from "../src/api/resultsCore.ts";

const calls = [];
const client = { baseUrl: "http://localhost:8000/api/v1", setUnauthorizedHandler() {}, async request(path, options = {}) { calls.push({ path, options }); return path.endsWith("trees.geojson") ? { type: "FeatureCollection", features: [] } : { data: {} }; } };
const api = createResultsApi(client);
await api.listTrees({ mission_id: "mission-1", validation_status: "validated", min_confidence: .8, per_page: 100 });
await api.getTree("tree-1");
await api.getTreeGeoJson("mission-1", { validated_only: true });
await api.getTreeCounts("mission-1", { species_id: "species-1" });
await api.getSpeciesResults("tree-1");
await api.getHeightResults("tree-1");
await api.getAgeResults("tree-1");
await api.listLayers("mission-1", { type: "tree_points" });
await api.buildLayers("mission-1", { layer_types: ["tree_points", "species_map"], parameters: { refresh: true } });

assert.deepEqual(calls.map(({ path, options }) => [options.method ?? "GET", path]), [
  ["GET", "/tree-observations"], ["GET", "/tree-observations/tree-1"], ["GET", "/missions/mission-1/trees.geojson"], ["GET", "/missions/mission-1/tree-counts"],
  ["GET", "/tree-observations/tree-1/species"], ["GET", "/tree-observations/tree-1/heights"], ["GET", "/tree-observations/tree-1/ages"], ["GET", "/missions/mission-1/layers"], ["POST", "/missions/mission-1/layers/build"],
]);
assert.deepEqual(calls[0].options.query, { mission_id: "mission-1", validation_status: "validated", min_confidence: .8, per_page: 100 });
assert.deepEqual(calls[2].options.query, { validated_only: true });
assert.deepEqual(calls[7].options.query, { type: "tree_points" });
assert.deepEqual(calls[8].options.body, { layer_types: ["tree_points", "species_map"], parameters: { refresh: true } });
console.log("Laravel canonical results and layer adapter verification passed.");
