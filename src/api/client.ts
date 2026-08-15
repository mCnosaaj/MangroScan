import { createApiClient } from "./clientCore";
import { apiTokenStore } from "./tokenStore";

const configuredBaseUrl = (import.meta.env?.VITE_API_BASE_URL ?? "").trim();

export const apiConfigError = configuredBaseUrl
  ? null
  : "The MangroScan API is not configured. Set VITE_API_BASE_URL and restart the frontend.";

export const isApiConfigured = apiConfigError === null;

export const apiClient = createApiClient({
  baseUrl: configuredBaseUrl,
  getAccessToken: () => apiTokenStore.getAccessToken(),
  clearAccessToken: () => apiTokenStore.clear(),
});

export { ApiError } from "./clientCore";
export type {
  ApiClient,
  ApiFieldErrors,
  ApiQuery,
  ApiRequestOptions,
  LaravelErrorEnvelope,
} from "./clientCore";
