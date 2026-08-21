import type { ApiClient, ApiQuery } from "./client";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }

export interface ReportResource {
  report_id: string;
  mission_id: string;
  site_id: string;
  report_title: string;
  report_type: string;
  report_status: string;
  generated_by?: string | null;
  approved_by?: string | null;
  summary?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface NotificationResource {
  notification_id: string;
  user_id: string;
  notification_type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface AuditLogResource {
  audit_log_id: string;
  user_id?: string | null;
  action: string;
  table_name: string;
  record_id?: string | null;
  old_values?: Record<string, unknown> | unknown[] | null;
  new_values?: Record<string, unknown> | unknown[] | null;
  ip_address?: string | null;
  user_agent?: string | null;
  request_id?: string | null;
  created_at?: string;
}

export function createGovernanceApi(client: ApiClient) {
  const unwrap = async <T,>(request: Promise<Envelope<T>>) => (await request).data;

  return {
    listReports: (query: ApiQuery = {}) =>
      unwrap(client.request<Envelope<ReportResource[]>>("/reports", { query })),
    listNotifications: (query: ApiQuery = {}) =>
      unwrap(client.request<Envelope<NotificationResource[]>>("/notifications", { query })),
    getUnreadNotificationCount: async () => {
      const data = await unwrap(client.request<Envelope<{ unread_count: number }>>("/notifications/unread-count"));
      return data.unread_count;
    },
    markNotificationRead: (id: string) =>
      unwrap(client.request<Envelope<NotificationResource>>(`/notifications/${id}/read`, { method: "POST" })),
    listAuditLogs: (query: ApiQuery = {}) =>
      unwrap(client.request<Envelope<AuditLogResource[]>>("/audit-logs", { query })),
  };
}
