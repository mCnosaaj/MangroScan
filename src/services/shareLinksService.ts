import { apiClient } from "../api/client";

export interface ShareLink {
  share_link_id: string;
  mission_id: string;
  mission_name?: string;
  token: string;
  title?: string | null;
  description?: string | null;
  expires_at?: string | null;
  is_active: boolean;
  access_count: number;
  last_accessed_at?: string | null;
  created_by?: string | null;
  creator_name?: string | null;
  share_url: string;
  created_at?: string;
  updated_at?: string;
}

export interface PublicSharedMission {
  share_info: {
    share_link_id: string;
    title?: string | null;
    description?: string | null;
    expires_at?: string | null;
    created_at?: string;
  };
  mission: {
    mission_id: string;
    mission_name: string;
    mission_code: string;
    mission_objective?: string | null;
    status: string;
    mission_type?: string | null;
    planned_start_date?: string;
    site_name?: string;
    site_area_hectares?: number;
    location_name?: string;
    drone_model?: string;
  } | null;
  summary: {
    total_trees: number;
    observed_records?: number;
    validated_count?: number;
    unvalidated_count?: number;
    healthy_count?: number;
    degraded_count?: number;
    dead_count?: number;
    estimated_density_per_hectare?: number | null;
    average_height_m?: number | null;
    average_confidence: number;
    species_breakdown?: Array<{
      species_name: string;
      common_name?: string | null;
      count: number;
      unvalidated_count: number;
    }>;
  } | null;
}

interface Envelope<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export const shareLinksService = {
  async list(missionId?: string): Promise<ShareLink[]> {
    try {
      const response = await apiClient.request<Envelope<ShareLink[]>>("/share-links", {
        query: missionId ? { mission_id: missionId } : undefined,
      });
      return response.data;
    } catch {
      return [];
    }
  },

  async create(body: {
    mission_id: string;
    title?: string;
    description?: string;
    expires_at?: string;
  }): Promise<ShareLink> {
    const response = await apiClient.request<Envelope<ShareLink>>("/share-links", {
      method: "POST",
      body,
    });
    return response.data;
  },

  async delete(id: string): Promise<void> {
    await apiClient.request<Envelope<{ deleted: boolean }>>(`/share-links/${id}`, {
      method: "DELETE",
    });
  },

  async getPublicShare(token: string): Promise<PublicSharedMission> {
    const response = await apiClient.request<Envelope<PublicSharedMission>>(`/public/share/${token}`, {
      auth: false,
    });
    return response.data;
  },
};
