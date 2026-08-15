import { apiClient } from "./client";
import { createPlatformApi } from "./platformCore";

export const platformApi = createPlatformApi(apiClient);
export { createPlatformApi } from "./platformCore";
export type { ApiCapabilities, ApiHealth } from "./platformCore";
