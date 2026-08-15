import type { ApiClient } from "./client";

interface ApiEnvelope<T> { data: T; meta?: { request_id?: string } }

export interface ApiHealth {
  status: string;
  db: string;
  storage: string;
  queue: string;
  time: string;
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
  };
}
