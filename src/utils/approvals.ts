import type { ApprovalDecision } from "../services/operationalLifecycleService";

export function approvalNoteError(decision: ApprovalDecision, notes: string): string {
  if (decision === "approved" || notes.trim()) return "";
  return decision === "rejected"
    ? "Add a rejection reason before confirming this decision."
    : "Describe the changes required before returning this work.";
}

export function approvalDecisionLabel(decision: ApprovalDecision): string {
  if (decision === "approved") return "Approve";
  if (decision === "rejected") return "Confirm rejection";
  return "Send change request";
}
