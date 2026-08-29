import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";

const root = process.cwd();
const source = async (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const vite = await createServer({
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
  root,
  server: { middlewareMode: true },
});

try {
  const notificationUtils = await vite.ssrLoadModule("/src/utils/notifications.ts");
  const approvalUtils = await vite.ssrLoadModule("/src/utils/approvals.ts");
  const longFilename = "north_bais_bay_mission_revision_12_rgb_orthomosaic_capture_0000001842.tiff";
  const failure = {
    id: "notification-1",
    title: `Processing failed for ${longFilename}`,
    message: `The AI processing request for ${longFilename} failed after upload. Request req-abcdef012345.`,
    createdAt: "2026-07-29T08:30:00.000Z",
    time: "raw timestamp fallback",
    type: "error",
    read: false,
    eventType: "processing_failed",
    route: "/research/processing/job-1",
    metadata: {
      file_name: longFilename,
      flight_code: "FLT-014",
      mission_code: "MSN-008",
      request_id: "req-abcdef012345",
    },
  };

  assert.equal(notificationUtils.notificationCategory(failure), "processing");
  assert.equal(notificationUtils.notificationActionLabel(failure), "Review processing job");
  assert.match(notificationUtils.notificationSummary(failure), /…\.tiff/);
  assert.ok(notificationUtils.notificationSummary(failure).length <= 170);
  assert.deepEqual(notificationUtils.notificationContext(failure), ["Mission MSN-008", "Flight FLT-014"]);
  assert.equal(notificationUtils.hasTechnicalDetails(failure), true);
  assert.notEqual(notificationUtils.formatNotificationTimestamp(failure), failure.createdAt);
  assert.equal(
    notificationUtils.notificationActionLabel({
      ...failure,
      title: "Processing completed",
      type: "success",
      eventType: "processing_completed",
    }),
    "Review results",
  );
  assert.equal(
    notificationUtils.notificationActionLabel({ ...failure, eventType: "mission_approved", title: "Mission approved" }),
    "Open mission",
  );
  assert.equal(
    notificationUtils.notificationActionLabel({ ...failure, eventType: "validation_ready", title: "Validation ready" }),
    "Review validation",
  );

  assert.match(approvalUtils.approvalNoteError("rejected", ""), /rejection reason/i);
  assert.match(approvalUtils.approvalNoteError("changes_requested", "  "), /changes required/i);
  assert.equal(approvalUtils.approvalNoteError("approved", ""), "");
  assert.equal(approvalUtils.approvalNoteError("rejected", "Unsafe wind envelope"), "");

  const [
    variables,
    enterprise,
    notificationPanel,
    approvalDialog,
    modal,
    header,
    spatialMap,
    geometryMap,
    dashboardMap,
    appContext,
    button,
    missionWorkspace,
    capturedAssets,
    validationWorkspace,
    globals,
  ] = await Promise.all([
    source("src/styles/variables.css"),
    source("src/styles/enterprise.css"),
    source("src/components/notifications/NotificationPanel.tsx"),
    source("src/components/approvals/ApprovalDetailDialog.tsx"),
    source("src/components/common/Modal.tsx"),
    source("src/components/layout/Header.tsx"),
    source("src/components/maps/SpatialWorkspaceMap.tsx"),
    source("src/components/maps/GeometryEditorMap.tsx"),
    source("src/components/dashboard/MapPanel.tsx"),
    source("src/context/AppContext.tsx"),
    source("src/components/common/Button.tsx"),
    source("src/pages/workflow/MissionWorkspacePage.tsx"),
    source("src/pages/workflow/ResearcherCapturedAssetsPage.tsx"),
    source("src/pages/workflow/ResearcherValidationPages.tsx"),
    source("src/styles/globals.css"),
  ]);

  for (const token of [
    "--z-base", "--z-raised", "--z-map", "--z-header", "--z-dropdown",
    "--z-popover", "--z-drawer-overlay", "--z-drawer", "--z-modal-overlay",
    "--z-modal", "--z-toast",
  ]) assert.match(variables, new RegExp(token));

  assert.match(enterprise, /\.map-panel,\.spatial-map-shell\{isolation:isolate;z-index:var\(--z-map\)\}/);
  assert.match(enterprise, /\.modal-backdrop \{[^}]*var\(--z-modal-overlay\)/);
  assert.match(enterprise, /\.toast \{[^}]*var\(--z-toast\)/);
  assert.match(enterprise, /:where\(input:not\(\[type="checkbox"\]\).*:focus/);
  assert.match(enterprise, /\.app-control:disabled/);
  assert.match(enterprise, /\.app-field--invalid \.app-control/);
  assert.match(enterprise, /@media\(max-width:640px\)/);
  assert.match(spatialMap, /className="spatial-map-shell"/);
  assert.match(geometryMap, /className="spatial-map-shell"/);
  assert.match(dashboardMap, /className=\{`map-panel/);

  for (const label of ["All", "Unread", "Approvals", "Uploads", "Processing", "Validation"]) {
    assert.match(notificationPanel, new RegExp(`label: "${label}"`));
  }
  assert.match(notificationPanel, /Technical details/);
  assert.match(notificationPanel, /onMarkRead/);
  assert.match(notificationPanel, /Mark all notifications read/);
  assert.match(notificationPanel, /Loading notifications/);
  assert.match(notificationPanel, /No notifications yet/);
  assert.match(notificationPanel, /title=\{notification\.title\}/);
  assert.match(header, /notificationsError/);
  assert.match(header, /refreshNotifications/);
  assert.match(header, /notificationTriggerRef\.current\?\.focus/);
  assert.match(appContext, /Notification marked as read\./);
  assert.match(appContext, /now - recentToast\.current\.at < 1_500/);

  assert.match(approvalDialog, /Rejection reason/);
  assert.match(approvalDialog, /Required changes/);
  assert.match(approvalDialog, /formatDateTime/);
  assert.match(approvalDialog, /Approval history/);
  assert.doesNotMatch(approvalDialog, /Validation workspace/);
  assert.match(modal, /focusableSelector/);
  assert.match(modal, /const onCloseRef = useRef\(onClose\)/);
  assert.match(modal, /onCloseRef\.current\(\)/);
  assert.doesNotMatch(modal, /\[onClose, open\]/);
  assert.match(modal, /previouslyFocused\?\.focus/);
  assert.match(modal, /event\.key === "Escape"/);
  assert.match(button, /forwardRef<HTMLButtonElement, ButtonProps>/);
  assert.doesNotMatch(missionWorkspace, /window\.prompt/);
  assert.match(missionWorkspace, /formatDateTime/);
  assert.match(missionWorkspace, /<StatusBadge status=\{value\(flight, "review_status"\)\}/);
  assert.match(missionWorkspace, /<Modal/);
  assert.doesNotMatch(missionWorkspace, /Mission submitted for approval\./);
  assert.match(missionWorkspace, /View analytics/);
  assert.match(capturedAssets, /Retry failed job/);
  assert.match(capturedAssets, /<StatusBadge status=\{asset\.processingStatus\}/);
  assert.match(validationWorkspace, /Original prediction preserved:/);
  assert.match(validationWorkspace, /Original evidence retained/);
  assert.doesNotMatch(validationWorkspace, /original_prediction/);
  assert.doesNotMatch(globals, /z-index:\s*(45|50|55|60|100|120)\s*;/);

  console.log(JSON.stringify({
    status: "pass",
    checks: [
      "notification filtering, truncation, timestamps, context, actions, and technical details",
      "approval note requirements and validation-action separation",
      "centralized stacking tokens and isolated Leaflet wrappers",
      "form focus, disabled, invalid, and responsive states",
      "dialog focus trap, Escape handling, and focus restoration",
      "confirmed and de-duplicated toast feedback",
      "mission flight objective dialog, formatted dates, and status badges",
      "processing retry states and immutable validation evidence",
    ],
  }, null, 2));
} finally {
  await vite.close();
}
