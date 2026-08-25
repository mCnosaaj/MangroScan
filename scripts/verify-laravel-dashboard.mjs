import assert from "node:assert/strict";
import { createDashboardApi } from "../src/api/dashboardCore.ts";

const calls = [];
const client = { baseUrl: "http://localhost:8000/api/v1", setUnauthorizedHandler() {}, async request(path, options = {}) { calls.push({ path, options }); return { data: {} }; } };
const api = createDashboardApi(client);
await api.overview({ site_id: "site-1", from: "2026-08-01", to: "2026-08-31" });
await api.mission("mission-1");
assert.deepEqual(calls.map(({ path, options }) => [options.method ?? "GET", path]), [["GET", "/dashboard/overview"], ["GET", "/dashboard/missions/mission-1"]]);
assert.deepEqual(calls[0].options.query, { site_id: "site-1", from: "2026-08-01", to: "2026-08-31" });
assert.equal(calls[1].options.body, undefined);
console.log("Laravel dashboard adapter verification passed.");
