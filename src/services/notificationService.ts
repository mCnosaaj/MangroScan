import type { Notification } from "../types";
import { supabase } from "./supabaseClient";

interface NotificationRow {
  notification_id: string;
  notification_type: string;
  title: string;
  message: string;
  action_route: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  read_at: string | null;
}

function tone(type: string): Notification["type"] {
  if (/failed|rejected|cancelled|error/i.test(type)) return "error";
  if (/approved|completed|ready|validated/i.test(type)) return "success";
  if (/changes|pending|submitted|review/i.test(type)) return "warning";
  return "info";
}

function map(row: NotificationRow): Notification {
  return {
    id: row.notification_id,
    title: row.title,
    message: row.message,
    time: new Date(row.created_at).toLocaleString(),
    createdAt: row.created_at,
    type: tone(row.notification_type),
    read: Boolean(row.read_at),
    route: row.action_route ?? undefined,
    eventType: row.notification_type,
    metadata: row.metadata ?? {},
  };
}

async function list(): Promise<Notification[]> {
  const { data, error } = await supabase.from("notifications")
    .select("notification_id,notification_type,title,message,action_route,metadata,created_at,read_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []).map((row) => map(row as NotificationRow));
}

export const notificationService = {
  list,
  async markRead(id: string): Promise<void> {
    const { error } = await supabase.rpc("mark_notification_read", { p_notification: id });
    if (error) throw error;
  },
  async markAllRead(): Promise<void> {
    const { error } = await supabase.rpc("mark_notification_read", { p_notification: undefined });
    if (error) throw error;
  },
  subscribe(userId: string, onChange: () => void): () => void {
    const channel = supabase.channel(`notifications-${userId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "notifications",
        filter: `recipient_user_id=eq.${userId}`,
      }, onChange)
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  },
};
