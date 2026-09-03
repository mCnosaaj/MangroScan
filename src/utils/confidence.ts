/** Confidence values are stored and transported as decimals in the inclusive 0..1 range. */
export const LOW_CONFIDENCE_THRESHOLD = 0.65;
export const HIGH_CONFIDENCE_THRESHOLD = 0.85;

export function normalizeConfidence(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1) return null;
  return number;
}

export function confidencePercent(value: unknown, digits = 1): string {
  const normalized = normalizeConfidence(value);
  return normalized == null ? "Not scored" : `${(normalized * 100).toFixed(digits)}%`;
}

export function confidencePercentNumber(value: unknown): number | null {
  const normalized = normalizeConfidence(value);
  return normalized == null ? null : normalized * 100;
}
