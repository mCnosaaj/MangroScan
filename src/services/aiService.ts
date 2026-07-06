import { isSupabaseConfigured, supabase, supabaseConfigError } from "./supabaseClient";

export type PlantOrgan = "leaf" | "flower" | "fruit" | "bark" | "habit" | "other";
export const PLANT_ORGANS: PlantOrgan[] = ["leaf", "flower", "fruit", "bark", "habit", "other"];
export const MAX_PLANT_IMAGE_BYTES = 10 * 1024 * 1024;

export interface ClassificationCandidate {
  scientificName: string;
  commonName?: string;
  confidence: number;
}

export interface ClassificationResult {
  provider: "plantnet";
  candidates: ClassificationCandidate[];
}

export class AiServiceError extends Error {}

export function isAiConfigured(): boolean {
  return isSupabaseConfigured;
}

export function validatePlantImage(image: File | Blob, organ: PlantOrgan): string | null {
  if (!PLANT_ORGANS.includes(organ)) return "Select a supported photographed organ.";
  if (image.size > MAX_PLANT_IMAGE_BYTES) return "Plant photo must be 10 MB or smaller.";
  if (image instanceof File && image.type && !image.type.startsWith("image/")) {
    return "Plant photo must be an image file.";
  }
  return null;
}

export async function classifySpeciesImage(
  image: File | Blob,
  options: { organ?: PlantOrgan } = {},
): Promise<ClassificationResult> {
  if (!isSupabaseConfigured) {
    throw new AiServiceError(supabaseConfigError ?? "Supabase is not configured.");
  }
  const validationError = validatePlantImage(image, options.organ ?? "leaf");
  if (validationError) throw new AiServiceError(validationError);

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new AiServiceError("Sign in again before starting an AI processing job.");
  }

  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
  const formData = new FormData();
  formData.append("images", image);
  formData.append("organs", options.organ ?? "leaf");

  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/functions/v1/plantnet-classify`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        authorization: `Bearer ${session.access_token}`,
      },
      body: formData,
    });
  } catch {
    throw new AiServiceError("Could not reach the PlantNet classification function.");
  }

  const data = await response.json().catch(() => null) as ClassificationResult | { error?: string } | null;
  if (!response.ok) {
    throw new AiServiceError(
      data && "error" in data && data.error ? data.error : `PlantNet request failed (HTTP ${response.status}).`,
    );
  }
  if (!data || !("candidates" in data)) {
    throw new AiServiceError("PlantNet classification returned an unexpected response.");
  }

  return data;
}
