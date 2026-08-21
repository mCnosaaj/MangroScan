import { apiClient } from "./client";
import { createGovernanceApi } from "./governanceCore";

export const governanceApi = createGovernanceApi(apiClient);
export { createGovernanceApi } from "./governanceCore";
export type { AuditLogResource, NotificationResource, ReportResource } from "./governanceCore";
