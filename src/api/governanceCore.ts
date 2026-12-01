import type { ApiClient, ApiQuery } from "./client";

interface Envelope<T> { data: T; meta?: Record<string, unknown> }

export interface ReportResource {
  report_id: string;
  mission_id: string;
  site_id: string;
  report_title: string;
  report_type: "monitoring_summary" | "validation_report" | "species_report";
  report_status: "draft" | "generated" | "approved" | "archived";
  audience: string | null;
  summary: string | null;
  interpretation: string | null;
  limitations: string | null;
  recommendations: string | null;
  formats: Array<"pdf" | "csv" | "xlsx" | "geojson" | "kml"> | null;
  generated_by: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReportSourceSummary {
  mission: { mission_id: string; mission_code: string; mission_title: string; mission_status: string };
  site: { site_id: string; site_code: string; site_name: string };
  trees: { total: number; distinct_species: number; validated: number; unvalidated: number; rejected: number };
  validation: { sessions: number; open_sessions: number; completed_sessions: number; ground_truth_records: number };
  accuracy: { species_accuracy: string | null; count_precision: string | null; count_recall: string | null; count_f1: string | null; height_rmse: string | null; age_mae: string | null };
}

export interface ExportedFileResource { export_file_id: string; report_id: string; mission_id: string; export_type: "csv" | "xlsx" | "geojson" | "kml"; file_name: string; file_size_bytes: number; exported_by: string; exported_at: string }
export interface ReportDraftInput { mission_id: string; site_id: string; report_title: string; report_type: ReportResource["report_type"]; audience?: string | null; summary?: string | null; interpretation?: string | null; limitations?: string | null; recommendations?: string | null; formats?: ReportResource["formats"] }
export type ReportUpdateInput = Partial<Omit<ReportDraftInput, "mission_id" | "site_id"> & { report_status: "draft" | "archived" }>;

export interface NotificationResource {
  notification_id: string;
  user_id: string;
  notification_type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface ReportPreviewDetection {
  tree_observation_id: string;
  tree_code: string | null;
  mission_code: string;
  image_name: string | null;
  category: string;
  ai_category?: string | null;
  confidence: number | null;
  ai_confidence?: number | null;
  verified_category?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  rejection_reason?: string | null;
  verification_status: "AI-generated" | "AI-generated - Unverified" | "Manually verified" | "Rejected";
  verification_status_detailed?: string | null;
  requires_manual_verification?: boolean;
  validation_status_raw: string;
  latitude: number | null;
  longitude: number | null;
  height_meters: number | null;
  age_estimate_years: number | null;
  notes: string | null;
}

export interface ReportPreviewData {
  report_id: string;
  report_title: string;
  report_status: string;
  generated_at: string;
  has_generated_pdf: boolean;
  pdf_file_name: string | null;
  conf_threshold?: number;
  mission: {
    mission_id: string;
    mission_code: string;
    mission_title: string;
    mission_status: string;
    survey_date: string | null;
    site_name: string;
    site_code: string;
    location: string;
  };
  totals: {
    total_detections: number;
    manually_verified: number;
    ai_generated: number;
    rejected_count?: number;
    georeferenced_count: number;
    species_breakdown: Array<{ species: string; count: number }>;
  };
  field_notes: string[];
  detections: ReportPreviewDetection[];
  rejected_detections?: ReportPreviewDetection[];
  map_geojson: {
    type: "FeatureCollection";
    features: Array<{
      type: "Feature";
      id: string;
      geometry: { type: "Point"; coordinates: [number, number] };
      properties: Record<string, unknown>;
    }>;
  };
  limitations: string;
}

export interface AuditLogResource {
  audit_log_id: string;
  user_id?: string | null;
  username?: string | null;
  actor_name?: string | null;
  action: string;
  action_label?: string | null;
  outcome?: "Success" | "Failed" | "Denied" | string;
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
    createReport: (body: ReportDraftInput) =>
      unwrap(client.request<Envelope<ReportResource>>("/reports", { method: "POST", body })),
    getReport: (id: string) =>
      unwrap(client.request<Envelope<{ report: ReportResource; source_summary: ReportSourceSummary }>>(`/reports/${id}`)),
    getReportPreview: (id: string) =>
      unwrap(client.request<Envelope<ReportPreviewData>>(`/reports/${id}/preview`)),
    updateReport: (id: string, body: ReportUpdateInput) =>
      unwrap(client.request<Envelope<ReportResource>>(`/reports/${id}`, { method: "PATCH", body })),
    generateReport: (id: string, body: { format: "PDF"; options?: { page_size?: "a4" | "letter"; orientation?: "portrait" | "landscape"; include_source_summary?: boolean } }, idempotencyKey: string) =>
      unwrap(client.request<Envelope<{ job_id: string; report_id: string; status: string }>>(`/reports/${id}/generate`, { method: "POST", body, idempotencyKey })),
    approveReport: (id: string, body: { decision: "approved" | "rejected"; notes?: string | null }) =>
      unwrap(client.request<Envelope<ReportResource>>(`/reports/${id}/approve`, { method: "POST", body })),
    createExport: (id: string, body: { format: ExportedFileResource["export_type"]; filters?: { species_id?: string | null; validation_status?: "unvalidated" | "validated" | "corrected" | "rejected" | null }; options?: Record<string, never> }, idempotencyKey: string) =>
      unwrap(client.request<Envelope<{ job_id: string; export_type: string }>>(`/reports/${id}/exports`, { method: "POST", body, idempotencyKey })),
    listExportedFiles: (query: ApiQuery = {}) =>
      unwrap(client.request<Envelope<ExportedFileResource[]>>("/exported-files", { query })),
    downloadExport: (id: string) =>
      unwrap(client.request<Envelope<{ url: string; expires_at: string }>>(`/exported-files/${id}/download`, { method: "POST" })),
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
    getAuditLog: (id: string) =>
      unwrap(client.request<Envelope<AuditLogResource>>(`/audit-logs/${id}`)),
  };
}
