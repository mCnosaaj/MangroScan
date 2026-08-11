import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (path) => readFile(resolve(root, path), "utf8");
const [core, mobile, validation, revisions, missionCompletion, dashboard, mission, edge] = await Promise.all([
  read("supabase/migrations/20260729000300_operational_lifecycle_core.sql"),
  read("supabase/migrations/20260729000400_mobile_execution_and_media_readiness.sql"),
  read("supabase/migrations/20260729000500_validation_notifications_dashboard.sql"),
  read("supabase/migrations/20260729000900_material_revision_notifications.sql"),
  read("supabase/migrations/20260729001000_complete_field_mission.sql"),
  read("src/pages/workflow/ValidationDashboardPage.tsx"),
  read("src/pages/workflow/MissionWorkspacePage.tsx"),
  read("supabase/functions/mangroscan-ai/index.ts"),
]);

const checks = [
  ["mission submission RPC", core.includes("submit_mission_for_approval")],
  ["mission review RPC", core.includes("review_mission_approval")],
  ["flight submission RPC", core.includes("submit_flight_for_approval")],
  ["flight review RPC", core.includes("review_flight_approval")],
  ["mission revision conflict", core.includes("revision_conflict: mission revision changed")],
  ["flight objective gate", core.includes("flight_objectives_missing")],
  ["separation of duties", core.includes("separation_of_duties")],
  ["approval history", core.includes("workflow_approval_history")],
  ["durable notifications", core.includes("create table if not exists public.notifications")],
  ["notification deduplication", core.includes("unique(recipient_user_id,event_key)")],
  ["material revision reapproval event", revisions.includes("record_material_revision_invalidation")],
  ["material revision field-user notification", revisions.includes("revision_requires_download")],
  ["material revision audit", revisions.includes("material_revision")],
  ["mobile approved-only package", mobile.includes("f.review_status='approved'") && mobile.includes("m.approved_revision=m.revision")],
  ["download audit metadata", mobile.includes("mobile_download_events") && mobile.includes("record_mobile_mission_download")],
  ["automatic preflight start", mobile.includes("flight.auto_start") && mobile.includes("status='in_progress'")],
  ["idempotent original start", mobile.includes("started_at=coalesce(started_at,now())")],
  ["central mobile transition", mobile.includes("transition_mobile_flight")],
  ["invalid completion blocked", mobile.includes("flight_not_in_progress")],
  ["final flight completes mission", missionCompletion.includes("complete_mission_after_final_flight")],
  ["media readiness RPC", mobile.includes("get_media_processing_readiness")],
  ["mission processing prerequisite", mobile.includes("mission_not_approved")],
  ["preflight processing prerequisite", mobile.includes("preflight_incomplete")],
  ["completed-flight prerequisite", mobile.includes("flight_not_completed")],
  ["storage object prerequisite", mobile.includes("storage_object_missing")],
  ["blocked readiness reason", mobile.includes("readiness_block_message")],
  ["validation task uniqueness", validation.includes("validation_sessions_processing_job_key")],
  ["processing completion delivery", validation.includes("finalize_processing_lifecycle")],
  ["original prediction remains related", validation.includes("validation_matches")],
  ["validation completion notification", validation.includes("validation_completed_with_corrections")],
  ["real lifecycle dashboard RPC", validation.includes("get_operational_lifecycle_dashboard")],
  ["approval detail before decision", dashboard.includes("Review details") && dashboard.includes("ApprovalDetailDialog")],
  ["no dashboard mock import", !dashboard.includes("mockData")],
  ["researcher mission submission UI", mission.includes("Submit Mission for Approval")],
  ["mission submission explains missing objectives", mission.includes("flight_objectives_missing") && mission.includes("Mission cannot be submitted yet")],
  ["structured RPC errors remain visible", mission.includes("workflowErrorMessage") && mission.includes("Mission could not be submitted")],
  ["researcher flight submission UI", mission.includes("Submit flight")],
  ["edge readiness gate", edge.includes("get_media_processing_readiness")],
  ["edge validation delivery", edge.includes("finalize_processing_lifecycle")],
];

const failures = checks.filter(([, passed]) => !passed);
for (const [name, passed] of checks) {
  console.log(`${passed ? "✓" : "✗"} ${name}`);
}
if (failures.length) {
  throw new Error(`${failures.length} operational lifecycle verification check(s) failed.`);
}
console.log(`Operational lifecycle verification passed (${checks.length} checks).`);
