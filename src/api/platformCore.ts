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

export interface FastApiModelComponent {
  name: string;
  status: "operational" | "degraded" | "offline";
  loaded: boolean;
  runtime?: string;
  device?: string;
  providers?: string[];
  input_size?: number[];
  classes_count?: number;
}

export interface FastApiStorageComponent {
  name: string;
  status: "operational" | "degraded" | "offline";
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
    database?: { name: string; status: "operational" | "degraded" | "offline"; type: string; path: string };
    inference_engine?: { name: string; status: "operational" | "degraded" | "offline"; max_concurrency: number };
  };
  services?: Record<string, "operational" | "degraded" | "offline">;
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
    async fastApiHealth(url?: string): Promise<FastApiHealth> {
      const targetUrl =
        url ||
        (typeof window !== "undefined" && window.location.port === "5173"
          ? "/ai-api/api/v1/health"
          : "http://127.0.0.1:8001/api/v1/health");

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      try {
        const response = await fetch(targetUrl, { signal: controller.signal });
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
