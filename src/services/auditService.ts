import { governanceApi, type AuditLogResource } from "../api/governance";
import type { AuditLog } from "../types";

function summarizeChange(row: AuditLogResource): string {
  if (row.old_values == null && row.new_values == null) return "No field snapshot supplied";
  if (row.old_values == null) return "Record created";
  if (row.new_values == null) return "Record removed";
  return "Record fields changed";
}

function toAuditLog(row: AuditLogResource): AuditLog {
  const displayUser = row.username
    ? (row.actor_name && row.actor_name !== row.username ? `${row.username} (${row.actor_name})` : row.username)
    : (row.user_id ?? "System");

  return {
    id: row.audit_log_id,
    user: displayUser,
    username: row.username ?? undefined,
    action: row.action,
    actionLabel: row.action_label ?? row.action,
    outcome: row.outcome ?? "Success",
    record: row.record_id ?? "—",
    entity: row.table_name,
    timestamp: row.created_at ?? "",
    ip: row.ip_address ?? "Not recorded",
    change: summarizeChange(row),
  };
}

export const auditService = {
  async log(..._args: unknown[]): Promise<void> {
    // The Laravel/PostgreSQL audit trigger records mutations server-side.
  },
  async list(): Promise<AuditLog[]> {
    return (await governanceApi.listAuditLogs({ per_page: 100, include_actors: 1 })).map(toAuditLog);
  },
  async detail(id: string): Promise<AuditLogResource> {
    return governanceApi.getAuditLog(id);
  },
};
