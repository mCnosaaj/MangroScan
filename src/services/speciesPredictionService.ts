import { NON_MANGROVE_LABEL, TRAINING_CLASS_NAMES } from "../data/speciesTrainingData";

export interface SpeciesPredictionCandidate {
  label: string;
  confidence: number;
}

export interface SpeciesPredictionResult {
  mode: "manual" | "ai";
  message: string;
  predictedSpecies?: string;
  confidence?: number;
  topCandidates: SpeciesPredictionCandidate[];
  visualClues: string[];
  warning?: string;
}

export const UNTRAINED_MODEL_MESSAGE = "AI model not trained yet. Manual annotation mode active.";

function manualModeResult(reason = "AI model not trained yet."): SpeciesPredictionResult {
  return {
    mode: "manual",
    message: UNTRAINED_MODEL_MESSAGE,
    topCandidates: [],
    visualClues: [],
    warning: reason,
  };
}

function normalizePrediction(value: unknown): SpeciesPredictionResult {
  if (!value || typeof value !== "object") return manualModeResult("Prediction endpoint returned an empty response.");
  const record = value as Record<string, unknown>;
  const predictedSpecies = typeof record.predictedSpecies === "string" ? record.predictedSpecies : undefined;
  const confidence = typeof record.confidence === "number" ? record.confidence : undefined;
  const rawCandidates = Array.isArray(record.topCandidates) ? record.topCandidates : [];
  const topCandidates = rawCandidates
    .filter((candidate): candidate is Record<string, unknown> => Boolean(candidate && typeof candidate === "object"))
    .map((candidate) => ({
      label: typeof candidate.label === "string" ? candidate.label : NON_MANGROVE_LABEL,
      confidence: typeof candidate.confidence === "number" ? candidate.confidence : 0,
    }))
    .filter((candidate) => TRAINING_CLASS_NAMES.includes(candidate.label))
    .slice(0, 3);

  return {
    mode: predictedSpecies ? "ai" : "manual",
    message: typeof record.message === "string" ? record.message : "Prediction completed.",
    predictedSpecies,
    confidence,
    topCandidates,
    visualClues: Array.isArray(record.visualClues) ? record.visualClues.filter((item): item is string => typeof item === "string") : [],
    warning: typeof record.warning === "string" ? record.warning : undefined,
  };
}

export async function predictSpeciesForCrop(crop: Blob): Promise<SpeciesPredictionResult> {
  const body = new FormData();
  body.append("image", crop, "annotation-crop.jpg");
  body.append("classes", JSON.stringify(TRAINING_CLASS_NAMES));

  try {
    const response = await fetch("/api/predict-species", { method: "POST", body });
    if (response.status === 404 || response.status === 501) return manualModeResult();
    if (!response.ok) return manualModeResult(`Prediction endpoint returned HTTP ${response.status}.`);
    return normalizePrediction(await response.json());
  } catch {
    return manualModeResult();
  }
}
