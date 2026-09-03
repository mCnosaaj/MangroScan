import { aiApi, type AiServiceResource } from "../api/ai";
import type { AiCapability, AiEnvironment, AiServiceConnection, AiServiceOverview, AiServiceProbe } from "./fastApiTypes";

export interface RegisterAiServiceInput {
  serviceName: string;
  baseUrl: string;
  apiKey: string;
  environment: AiEnvironment;
  enabled: boolean;
}

function connection(service: AiServiceResource): AiServiceConnection {
  const rawCapabilities = Array.isArray(service.capabilities)
    ? service.capabilities.filter((code): code is string => typeof code === "string")
    : service.capabilities && typeof service.capabilities === "object"
      ? Object.entries(service.capabilities)
        .filter(([, enabled]) => enabled === true)
        .map(([code]) => code)
      : [];
  return {
    id: service.ai_service_id,
    name: service.service_name,
    baseUrl: service.base_url,
    authenticationType: "X-API-Key",
    environment: service.environment as AiEnvironment,
    enabled: service.enabled,
    credentialState: "Configured",
    healthStatus: service.health_status === "healthy" ? "online" : service.health_status === "degraded" ? "degraded" : service.health_status === "pending" ? "unknown" : "offline",
    version: service.service_version ?? null,
    uptimeSeconds: null,
    modelsLoaded: {},
    lastHealthCheckAt: service.last_health_checked_at ?? null,
    lastHealthSuccessAt: service.health_status === "healthy" ? service.last_health_checked_at ?? null : null,
    lastHealthFailureAt: service.health_status === "healthy" ? null : service.last_health_checked_at ?? null,
    lastHealthError: null,
    lastModelSyncAt: service.last_synchronized_at ?? null,
    createdAt: service.created_at ?? "",
    updatedAt: service.updated_at ?? "",
    capabilities: rawCapabilities.filter((code): code is AiCapability => /^(detection|classification|analysis)\.(image|video)$/.test(code)).map((code) => ({ code, endpoint: "Laravel processing jobs", enabled: true, discoveredAt: service.last_synchronized_at ?? "" })),
  };
}

export const aiServiceRepository = {
  async overview(): Promise<AiServiceOverview> {
    const overview = await aiApi.getServiceOverview();
    return { services: overview.services.map(connection), models: [], jobs: [] };
  },
  async register(input: RegisterAiServiceInput) {
    const service = await aiApi.registerService({ service_name: input.serviceName, base_url: input.baseUrl, api_key: input.apiKey, environment: input.environment, enabled: input.enabled });
    return { service: connection(service), health: { status: "healthy" as const, version: service.service_version ?? "", uptime_seconds: 0, timestamp: service.created_at ?? "", models_loaded: {} }, models: [] };
  },
  async test(serviceId: string): Promise<AiServiceProbe> {
    const result = await aiApi.testService(serviceId);
    return { health: { status: result.health_status === "healthy" ? "healthy" : "degraded", version: result.version ?? "", uptime_seconds: 0, timestamp: new Date().toISOString(), models_loaded: {} }, models: [] };
  },
  async synchronize(serviceId: string): Promise<AiServiceProbe> {
    await aiApi.synchronizeService(serviceId);
    return this.test(serviceId);
  },
  async rotateCredential(serviceId: string, apiKey: string): Promise<void> { await aiApi.rotateServiceCredential(serviceId, apiKey); },
  async setEnabled(): Promise<never> { throw new Error("AI service toggling is not exposed by the Laravel API."); },
};
