import assert from "node:assert/strict";
import { confidencePercent, normalizeConfidence, LOW_CONFIDENCE_THRESHOLD, HIGH_CONFIDENCE_THRESHOLD } from "../src/utils/confidence.ts";

assert.equal(LOW_CONFIDENCE_THRESHOLD, 0.65);
assert.equal(HIGH_CONFIDENCE_THRESHOLD, 0.85);
assert.equal(normalizeConfidence(0.82), 0.82);
assert.equal(normalizeConfidence(Number.NaN), null);
assert.equal(normalizeConfidence(-0.1), null);
assert.equal(normalizeConfidence(1.1), null);
assert.equal(confidencePercent(0.82), "82.0%");
assert.equal(confidencePercent(null), "Not scored");
console.log("Confidence normalization, formatting, and thresholds passed.");
