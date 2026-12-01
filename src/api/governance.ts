import { apiClient } from "./client";
import { apiTokenStore } from "./tokenStore";
import { createGovernanceApi } from "./governanceCore";

export const governanceApi = createGovernanceApi(apiClient);
export { createGovernanceApi } from "./governanceCore";
export type {
  AuditLogResource,
  ExportedFileResource,
  NotificationResource,
  ReportDraftInput,
  ReportPreviewData,
  ReportPreviewDetection,
  ReportResource,
  ReportSourceSummary,
  ReportUpdateInput,
} from "./governanceCore";

async function downloadProtectedFile(path: string, fallbackName: string): Promise<string> {
  const token = apiTokenStore.getAccessToken();
  const baseUrl = apiClient.baseUrl.replace(/\/+$/, "");
  const response = await fetch(`${baseUrl}${path}`, {
    method: "GET",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!response.ok) {
    let message = response.status === 403
      ? "You are not authorized to perform this action."
      : "The requested file could not be downloaded.";
    try {
      const json = (await response.json()) as { error?: { message?: string }; message?: string };
      message = json.error?.message || json.message || message;
    } catch {
      // Ignore parse failure and fall back to status message.
    }
    throw new Error(message);
  }

  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const fileName = match?.[1] || fallbackName;
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}

export function downloadReportPdfFile(reportId: string, fallbackName = "mission-report.pdf") {
  return downloadProtectedFile(`/reports/${reportId}/download`, fallbackName);
}

export function downloadReportCsvFile(
  reportId: string,
  fallbackName = "mission-detections.csv",
  includeComparison = false,
) {
  const query = includeComparison ? "?include_comparison=1" : "";
  return downloadProtectedFile(`/reports/${reportId}/export-csv${query}`, fallbackName);
}
