import { apiClient } from "./client";
import { apiTokenStore } from "./tokenStore";

export interface ReferencePhoto {
  photo_id: string;
  description: string;
  structure: string;
  photographer: string;
  copyright_holder: string;
  source_url: string;
  license: string;
  license_url: string;
  attribution: string;
  accessed_on: string;
  sha256: string;
  width: number;
  height: number;
  file_path: string;
}

export interface ReferenceGrowthModel {
  growth_model_id: string;
  model_name: string;
  formula_type: string;
  formula_expression: string;
  min_height_meters: string | null;
  max_height_meters: string | null;
  source_reference: string;
  confidence_notes: string | null;
  is_active: boolean;
}

export interface ReferenceSpecies {
  species_id: string;
  scientific_name: string;
  common_name: string | null;
  local_name: string | null;
  description: string | null;
  typical_growth_rate_cm_per_year: string | null;
  is_active: boolean;
  cover_photo: ReferencePhoto | null;
  model_taxonomy: { level: "genus" | "species"; label: string } | null;
  growth_models?: ReferenceGrowthModel[];
}

export type SpeciesFields = Pick<ReferenceSpecies, "scientific_name" | "common_name" | "local_name" | "description" | "typical_growth_rate_cm_per_year" | "is_active">;

interface PageMeta { page: number; per_page: number; total: number; last_page: number }
interface Envelope<T, M = object> { data: T; meta: M }

const pathFor = (id: string) => `/species/${encodeURIComponent(id)}`;

export const speciesApi = {
  list: (query: { search: string; status: string; sort: string; page: number }, signal: AbortSignal) =>
    apiClient.request<Envelope<ReferenceSpecies[], PageMeta>>("/species", { query: { ...query, per_page: 12 }, signal }),
  get: (id: string, signal: AbortSignal) => apiClient.request<Envelope<ReferenceSpecies>>(pathFor(id), { signal }).then((result) => result.data),
  photos: (id: string, signal: AbortSignal) =>
    apiClient.request<Envelope<ReferencePhoto[], { cover_photo_id: string | null }>>(`${pathFor(id)}/photos`, { signal }),
  save: (body: Partial<SpeciesFields>, id?: string) =>
    apiClient.request<Envelope<ReferenceSpecies>>(id ? pathFor(id) : "/species", { method: id ? "PATCH" : "POST", body }).then((result) => result.data),
  delete: (id: string, confirm_name: string) =>
    apiClient.request<Envelope<{ species_id: string }>>(pathFor(id), { method: "DELETE", body: { confirm_name } }),
  savePhoto: (id: string, body: FormData, photoId?: string) =>
    apiClient.request<Envelope<ReferencePhoto>>(`${pathFor(id)}/photos${photoId ? `/${encodeURIComponent(photoId)}` : ""}`, { method: "POST", rawBody: body }),
  setCover: (id: string, photoId: string) =>
    apiClient.request<Envelope<ReferencePhoto>>(`${pathFor(id)}/photos/${encodeURIComponent(photoId)}`, { method: "PATCH", body: { is_cover: true } }),
  deletePhoto: (id: string, photoId: string) =>
    apiClient.request<Envelope<{ photo_id: string }>>(`${pathFor(id)}/photos/${encodeURIComponent(photoId)}`, { method: "DELETE" }),
  async photoBlob(path: string, signal: AbortSignal) {
    const token = apiTokenStore.getAccessToken();
    if (!token || !/^\/species\/[a-f0-9-]{36}\/photos\/[a-f0-9-]{36}\/file$/i.test(path)) {
      throw new Error("Photograph is unavailable.");
    }
    const response = await fetch(`${apiClient.baseUrl.replace(/\/$/, "")}${path}`, {
      headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal,
    });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
      throw new Error("Photograph is unavailable.");
    }
    return response.blob();
  },
};
