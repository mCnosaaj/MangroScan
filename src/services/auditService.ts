import { supabase } from "./supabaseClient";
import type { AuditLog } from "../types";

interface AuditLogRow {
  id: string;
  entity: string;
  action: string;
  record: string;
  changed_by: string;
  change: string;
  created_at: string;
}

function toAuditLog(row: AuditLogRow): AuditLog {
  return {
    id: row.id,
    user: row.changed_by,
    action: row.action,
    record: row.record,
    entity: row.entity,
    timestamp: row.created_at,
    ip: "Web client",
    change: row.change,
  };
}

export const auditService = {
  async log(..._args: unknown[]): Promise<void> {
    // Audit rows are written by Supabase triggers so the actor comes from auth.uid().
  },

  async list(): Promise<AuditLog[]> {
    const { data, error } = await supabase
      .from("audit_logs")
      .select("id, entity, action, record, changed_by, change, created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toAuditLog);
  },
};
