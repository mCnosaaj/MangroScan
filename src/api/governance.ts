import { apiClient } from "./client";
import { createGovernanceApi } from "./governanceCore";

export const governanceApi = createGovernanceApi(apiClient);
export { createGovernanceApi } from "./governanceCore";
export type { AuditLogResource, ExportedFileResource, NotificationResource, ReportDraftInput, ReportResource, ReportSourceSummary, ReportUpdateInput } from "./governanceCore";
