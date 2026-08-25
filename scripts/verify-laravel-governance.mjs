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
    if (path === "/reports/report-1") return { data: { report: { report_id: "report-1" }, source_summary: {} } };
    if (path.endsWith("/generate")) return { data: { job_id: "job-1", report_id: "report-1", status: "queued" } };
    if (path.endsWith("/exports")) return { data: { job_id: "job-2", export_type: "geojson" } };
    if (path.endsWith("/download")) return { data: { url: "https://example.invalid/signed", expires_at: "2026-08-25T10:07:00Z" } };
    return { data: [] };
  },
};

const api = createGovernanceApi(client);
await api.listReports({ status: "generated", per_page: 100 });
await api.createReport({ mission_id: "mission-1", site_id: "site-1", report_title: "Review", report_type: "validation_report" });
await api.getReport("report-1");
await api.updateReport("report-1", { summary: "Updated evidence." });
await api.generateReport("report-1", { format: "PDF" }, "report-report-1-pdf-v1");
await api.approveReport("report-1", { decision: "approved" });
await api.createExport("report-1", { format: "geojson" }, "report-report-1-geojson-v1");
await api.listExportedFiles({ report_id: "report-1", page: 1 });
await api.downloadExport("export-1");
await api.listNotifications({ unread_only: true, per_page: 100 });
assert.equal(await api.getUnreadNotificationCount(), 3);
await api.markNotificationRead("notification-1");
await api.listAuditLogs({ action: "updated", per_page: 100 });
await api.getAuditLog("audit-1");

assert.deepEqual(calls.map(({ path, options }) => [options.method ?? "GET", path]), [
  ["GET", "/reports"],
  ["POST", "/reports"],
  ["GET", "/reports/report-1"],
  ["PATCH", "/reports/report-1"],
  ["POST", "/reports/report-1/generate"],
  ["POST", "/reports/report-1/approve"],
  ["POST", "/reports/report-1/exports"],
  ["GET", "/exported-files"],
  ["POST", "/exported-files/export-1/download"],
  ["GET", "/notifications"],
  ["GET", "/notifications/unread-count"],
  ["POST", "/notifications/notification-1/read"],
  ["GET", "/audit-logs"],
  ["GET", "/audit-logs/audit-1"],
]);
assert.deepEqual(calls[0].options.query, { status: "generated", per_page: 100 });
assert.deepEqual(calls[4].options.idempotencyKey, "report-report-1-pdf-v1");
assert.deepEqual(calls[6].options.idempotencyKey, "report-report-1-geojson-v1");
assert.deepEqual(calls[7].options.query, { report_id: "report-1", page: 1 });
assert.deepEqual(calls[9].options.query, { unread_only: true, per_page: 100 });
assert.deepEqual(calls[12].options.query, { action: "updated", per_page: 100 });
console.log("Laravel reports, notifications, and audit adapter verification passed.");
