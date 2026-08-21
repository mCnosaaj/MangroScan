import assert from "node:assert/strict";
import { createGovernanceApi } from "../src/api/governanceCore.ts";

const calls = [];
const client = {
  baseUrl: "http://localhost:8000/api/v1",
  setUnauthorizedHandler() {},
  async request(path, options = {}) {
    calls.push({ path, options });
    if (path === "/notifications/unread-count") return { data: { unread_count: 3 } };
    if (path.endsWith("/read")) return { data: { notification_id: "notification-1" } };
    return { data: [] };
  },
};

const api = createGovernanceApi(client);
await api.listReports({ status: "generated", per_page: 100 });
await api.listNotifications({ unread_only: true, per_page: 100 });
assert.equal(await api.getUnreadNotificationCount(), 3);
await api.markNotificationRead("notification-1");
await api.listAuditLogs({ action: "updated", per_page: 100 });

assert.deepEqual(calls.map(({ path, options }) => [options.method ?? "GET", path]), [
  ["GET", "/reports"],
  ["GET", "/notifications"],
  ["GET", "/notifications/unread-count"],
  ["POST", "/notifications/notification-1/read"],
  ["GET", "/audit-logs"],
]);
assert.deepEqual(calls[0].options.query, { status: "generated", per_page: 100 });
assert.deepEqual(calls[1].options.query, { unread_only: true, per_page: 100 });
assert.deepEqual(calls[4].options.query, { action: "updated", per_page: 100 });
console.log("Laravel reports, notifications, and audit adapter verification passed.");
