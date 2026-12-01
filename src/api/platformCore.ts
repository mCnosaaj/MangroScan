import type { ApiClient } from "./client";

interface ApiEnvelope<T> {
  data: T;
  meta?: { request_id?: string };
}

export interface ApiHealth {
  status: string;
  db: string;
  storage: string;
  queue: string;
  time: string;
}

export type MicroserviceHealthState = "operational" | "degraded" | "disabled" | "offline";

export interface FastApiModelComponent {
  name: string;
  architecture?: string;
  task?: string;
  status: MicroserviceHealthState;
  loaded: boolean;
  runtime?: string;
  device?: string;
  providers?: string[];
  input_size?: number[];
  classes_count?: number;
}

export interface FastApiStorageComponent {
  name: string;
  status: MicroserviceHealthState;
  writable: boolean;
  path: string;
}

export interface FastApiHealth {
  status: "healthy" | "degraded" | "unavailable";
  version?: string;
  uptime_seconds?: number;
  timestamp?: string;
  models_loaded?: {
    detection: boolean;
    classification: boolean;
  };
  microservices?: {
    yolo_detection?: FastApiModelComponent;
    species_classification?: FastApiModelComponent;
    storage?: FastApiStorageComponent;
    database?: { name: string; status: MicroserviceHealthState; type: string; path: string };
    inference_engine?: { name: string; status: MicroserviceHealthState; max_concurrency: number };
  };
  services?: Record<string, MicroserviceHealthState>;
}

export interface SystemServiceHealth {
  api: "operational" | "degraded" | "offline";
  database: "operational" | "degraded" | "offline";
  storage: "operational" | "degraded" | "offline";
  queue: "operational" | "degraded" | "offline";
  fastApi: "operational" | "degraded" | "offline";
  yoloDetection: MicroserviceHealthState;
  speciesClassification: MicroserviceHealthState;
  overall: "operational" | "degraded" | "offline";
}

export interface ApiCapabilities {
  api_version: string;
  features: Record<string, boolean>;
  limits: Record<string, number>;
}

export interface RuntimeAiSettings {
  conf_threshold: number;
  retry_limit: number;
  tolerance: number;
  threshold_rule: string;
}

export interface SystemSettingResource {
  setting_key: string;
  setting_group: string;
  setting_value: string;
  value_type: string;
  description?: string | null;
  updated_at?: string | null;
}

export function createPlatformApi(client: ApiClient) {
  return {
    async health(): Promise<ApiHealth> {
      return (await client.request<ApiEnvelope<ApiHealth>>("/health", { auth: false })).data;
    },
    async capabilities(): Promise<ApiCapabilities> {
      return (await client.request<ApiEnvelope<ApiCapabilities>>("/meta/capabilities", { auth: false })).data;
    },
    async runtimeSettings(): Promise<RuntimeAiSettings> {
      return (await client.request<ApiEnvelope<RuntimeAiSettings>>("/settings/runtime")).data;
    },
    async listSystemSettings(group?: string): Promise<SystemSettingResource[]> {
      return (await client.request<ApiEnvelope<SystemSettingResource[]>>("/settings", { query: group ? { group } : {} })).data;
    },
    async updateSystemSetting(key: string, body: { setting_value: string; description?: string | null }): Promise<SystemSettingResource> {
      return (await client.request<ApiEnvelope<SystemSettingResource>>(`/settings/${encodeURIComponent(key)}`, { method: "PUT", body })).data;
    },
    async fastApiHealth(url?: string): Promise<FastApiHealth> {
      const browserHost = typeof window !== "undefined" && window.location.hostname ? window.location.hostname : "127.0.0.1";
      const targetUrl =
        url ||
        (typeof window !== "undefined" && import.meta.env?.DEV
          ? "/ai-api/api/v1/health"
          : `http://${browserHost}:8001/api/v1/health`);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      try {
        const response = await fetch(targetUrl, { signal: controller.signal });
        if (!response.ok) {
          return { status: response.status >= 502 ? "unavailable" : "degraded" };
        }
        const data = (await response.json()) as FastApiHealth;
        return data;
      } catch {
        return { status: "unavailable" };
      } finally {
        clearTimeout(timeoutId);
      }
    },
  };
}
