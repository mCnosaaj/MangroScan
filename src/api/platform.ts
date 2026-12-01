import { apiClient } from "./client";
import { createPlatformApi } from "./platformCore";

export const platformApi = createPlatformApi(apiClient);
export type { ApiCapabilities, ApiHealth, FastApiHealth, MicroserviceHealthState, SystemServiceHealth } from "./platformCore";
