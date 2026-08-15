import assert from "node:assert/strict";
import { createPlatformApi } from "../src/api/platformCore.ts";

const calls = [];
const client = {
  baseUrl: "http://localhost:8000/api/v1",
  setUnauthorizedHandler() {},
  async request(path, options) {
    calls.push({ path, options });
    if (path === "/health") return { data: { status: "ok", db: "ok", storage: "ok", queue: "ok", time: "2026-08-16T00:00:00Z" } };
    return { data: { api_version: "v1", features: { health_checks: true }, limits: { pagination_per_page_max: 100 } } };
  },
};

const platform = createPlatformApi(client);
assert.equal((await platform.health()).db, "ok");
assert.equal((await platform.capabilities()).limits.pagination_per_page_max, 100);
assert.deepEqual(calls, [
  { path: "/health", options: { auth: false } },
  { path: "/meta/capabilities", options: { auth: false } },
]);
console.log("Laravel platform adapter verification passed.");
