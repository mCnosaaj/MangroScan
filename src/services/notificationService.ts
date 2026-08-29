import { governanceApi, type NotificationResource } from "../api/governance";
import type { Notification } from "../types";

let unreadCountRequest: Promise<number> | null = null;

function tone(type: string): Notification["type"] {
  if (/failed|rejected|cancelled|error/i.test(type)) return "error";
  if (/approved|completed|ready|validated/i.test(type)) return "success";
  if (/changes|pending|submitted|review/i.test(type)) return "warning";
  return "info";
}

function map(row: NotificationResource): Notification {
  return {
    id: row.notification_id,
    title: row.title,
    message: row.message,
    time: new Date(row.created_at).toLocaleString(),
    createdAt: row.created_at,
    type: tone(row.notification_type),
    read: row.is_read,
    eventType: row.notification_type,
  };
}

export const notificationService = {
  async list(): Promise<Notification[]> {
    return (await governanceApi.listNotifications({ per_page: 100 })).map(map);
  },
  unreadCount: () => {
    if (!unreadCountRequest) {
      unreadCountRequest = governanceApi.getUnreadNotificationCount()
        .finally(() => { unreadCountRequest = null; });
    }
    return unreadCountRequest;
  },
  async markRead(id: string): Promise<void> {
    await governanceApi.markNotificationRead(id);
  },
};
