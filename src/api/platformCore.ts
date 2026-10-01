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

export interface FastApiHealth {
  status: "healthy" | "degraded" | "unavailable";
  version?: string;
  uptime_seconds?: number;
  timestamp?: string;
  models_loaded?: {
    detection: boolean;
    classification: boolean;
  };
}

export interface SystemServiceHealth {
  api: "operational" | "degraded" | "offline";
  database: "operational" | "degraded" | "offline";
  storage: "operational" | "degraded" | "offline";
  queue: "operational" | "degraded" | "offline";
  fastApi: "operational" | "degraded" | "offline";
  yoloDetection: "operational" | "degraded" | "offline";
  speciesClassification: "operational" | "degraded" | "offline";
  overall: "operational" | "degraded" | "offline";
}

export interface ApiCapabilities {
  api_version: string;
  features: Record<string, boolean>;
  limits: Record<string, number>;
}

export function createPlatformApi(client: ApiClient) {
  return {
    async health(): Promise<ApiHealth> {
      return (await client.request<ApiEnvelope<ApiHealth>>("/health", { auth: false })).data;
    },
    async capabilities(): Promise<ApiCapabilities> {
      return (await client.request<ApiEnvelope<ApiCapabilities>>("/meta/capabilities", { auth: false })).data;
    },
    async fastApiHealth(url = "http://127.0.0.1:8001/api/v1/health"): Promise<FastApiHealth> {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) {
          return { status: "degraded" };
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
