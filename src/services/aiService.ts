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

interface PlantNetSpecies {
  scientificNameWithoutAuthor?: string;
  scientificName?: string;
  commonNames?: string[];
}

interface PlantNetResult {
  score?: number;
  species?: PlantNetSpecies;
}

interface PlantNetResponse {
  results?: PlantNetResult[];
}

// "all" covers the broadest flora reference set Pl@ntNet offers, since it has
// no mangrove-specific project -- see the disclaimer surfaced alongside every
// result in the UI.
const PLANTNET_PROJECT = "all";

export function isAiConfigured(): boolean {
  return Boolean(import.meta.env.VITE_PLANTNET_API_KEY);
}

export async function classifySpeciesImage(
  image: File | Blob,
  options: { organ?: PlantOrgan } = {},
): Promise<ClassificationResult> {
  const apiKey = import.meta.env.VITE_PLANTNET_API_KEY;
  if (!apiKey) {
    throw new AiServiceError(
      "Pl@ntNet API key is not configured. Set VITE_PLANTNET_API_KEY in .env.local — see .env.example.",
    );
  }

  const formData = new FormData();
  formData.append("images", image);
  formData.append("organs", options.organ ?? "leaf");

  const url = `https://my-api.plantnet.org/v2/identify/${PLANTNET_PROJECT}?api-key=${encodeURIComponent(apiKey)}`;

  let response: Response;
  try {
    response = await fetch(url, { method: "POST", body: formData });
  } catch {
    throw new AiServiceError("Could not reach the Pl@ntNet classification service.");
  }

  if (!response.ok) {
    throw new AiServiceError(`Pl@ntNet request failed (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as PlantNetResponse;
  const candidates: ClassificationCandidate[] = (data.results ?? []).map((result) => ({
    scientificName:
      result.species?.scientificNameWithoutAuthor ?? result.species?.scientificName ?? "Unknown species",
    commonName: result.species?.commonNames?.[0],
    confidence: Math.round((result.score ?? 0) * 1000) / 10,
  }));

  return { provider: "plantnet", candidates };
}
