import { isSupabaseConfigured, supabase, supabaseConfigError } from "./supabaseClient";

export type PlantOrgan = "leaf" | "flower" | "fruit" | "bark" | "habit" | "other";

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

export async function classifySpeciesImage(
  image: File | Blob,
  options: { organ?: PlantOrgan } = {},
): Promise<ClassificationResult> {
  if (!isSupabaseConfigured) {
    throw new AiServiceError(supabaseConfigError ?? "Supabase is not configured.");
  }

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
