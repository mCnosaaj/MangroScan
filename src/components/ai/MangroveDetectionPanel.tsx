import { AlertTriangle, Play, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import {
  DETECTION_MODEL,
  detectMangroves,
  isDetectionConfigured,
  MAX_DETECTION_IMAGE_BYTES,
  type DetectionResult,
} from "../../services/detectionService";
import { useApp } from "../../context/AppContext";
import { NON_MANGROVE_LABEL, TARGET_SPECIES, TARGET_SPECIES_LABELS, targetSpeciesFromLabel } from "../../data/speciesTrainingData";
import { Button } from "../common/Button";

// The public baseline model can't be trusted at the species level -- on real
// imagery it collapses to a single class (e.g. labels everything "Nypa"). So by
// default we present one honest "Mangrove" label instead of a misleading species
// guess. Set VITE_ROBOFLOW_RAW_LABELS=true to inspect the provider's raw class
// names during debugging; species IDs still need manual review.
const RAW_LABELS = import.meta.env.VITE_ROBOFLOW_RAW_LABELS === "true";

const LABEL_COLORS: Record<string, string> = {
  Mangrove: "#2dd4bf",
  [NON_MANGROVE_LABEL]: "#fb7185",
  ...Object.fromEntries(TARGET_SPECIES.map((species) => [species.scientificName, species.color])),
};
const PALETTE = ["#22d3ee", "#f472b6", "#4ade80", "#facc15", "#fb7185", "#818cf8", "#34d399", "#e879f9"];

// All of the public dataset's positive classes are mangroves; only "non mangrove"
// is not. Used both to count mangroves and to collapse the baseline model's
// unreliable species guess into an honest label.
function isMangrove(rawClass: string): boolean {
  const normalized = rawClass.toLowerCase();
  return !(normalized.includes("non") && normalized.includes("mangrove"));
}

function displayLabel(rawClass: string): string {
  const targetSpecies = targetSpeciesFromLabel(rawClass);
  if (targetSpecies) return targetSpecies.scientificName;
  if (RAW_LABELS) return rawClass;
  return isMangrove(rawClass) ? "Mangrove" : NON_MANGROVE_LABEL;
}

function colorFor(label: string): string {
  if (LABEL_COLORS[label]) return LABEL_COLORS[label];
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

// --- Rough, uncalibrated height/age estimates --------------------------------
// A single 2D image cannot yield true height (that needs LiDAR / photogrammetry
// / a DSM). These are transparent indicative estimates only: assume the frame
// spans ~FRAME_METERS vertically, scale each box by its share of the frame, then
// apply a generic mangrove growth rate for age. Both are env-configurable and
// clearly labeled as estimates in the UI.
const FRAME_METERS = Number(import.meta.env.VITE_MANGROVE_FRAME_METERS ?? "6") || 6;
const GROWTH_M_PER_YR = Number(import.meta.env.VITE_MANGROVE_GROWTH_M_PER_YR ?? "0.5") || 0.5;

function estimateHeightMeters(boxHeightPx: number, imageHeightPx: number): number {
  if (imageHeightPx <= 0) return 0;
  const raw = (boxHeightPx / imageHeightPx) * FRAME_METERS;
  return Math.min(15, Math.max(0.2, raw));
}

function estimateAgeYears(heightMeters: number): number {
  return Math.max(1, Math.round(heightMeters / GROWTH_M_PER_YR));
}

export function MangroveDetectionPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<DetectionResult | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const { uploadCapturedAsset } = useApp();
  const configured = isDetectionConfigured();

  const summary = useMemo(() => {
    if (!result) return [] as [string, number][];
    const counts = new Map<string, number>();
    for (const detection of result.detections) {
      const label = displayLabel(detection.class);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [result]);

  const estimates = useMemo(() => {
    if (!result) return null;
    const imgHeight = result.image.height;
    if (imgHeight <= 0) return null;
    const mangroves = result.detections.filter((detection) => isMangrove(detection.class));
    if (!mangroves.length) return null;
    const heights = mangroves.map((detection) => estimateHeightMeters(detection.height, imgHeight));
    const ages = heights.map(estimateAgeYears);
    const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    return {
      heightAvg: mean(heights),
      heightMin: Math.min(...heights),
      heightMax: Math.max(...heights),
      ageAvg: Math.round(mean(ages)),
      ageMin: Math.min(...ages),
      ageMax: Math.max(...ages),
    };
  }, [result]);

  const onSelect = (selected: File | null) => {
    setError(null);
    setResult(null);
    setNaturalSize(null);
    setSaved(false);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (!selected) {
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    if (selected.size > MAX_DETECTION_IMAGE_BYTES) {
      setError("Image must be 20 MB or smaller.");
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const run = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      setResult(await detectMangroves(file));
      if (!saved) {
        // Persist the processed image to Supabase Storage (Captured Data). Best
        // effort -- the detection result already renders regardless of storage.
        uploadCapturedAsset({ file, flightCode: "", entity: "media_assets", fileType: "Mangrove detection upload", location: "" });
        setSaved(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Detection failed.");
    } finally {
      setLoading(false);
    }
  };

  const imageWidth = result?.image.width || naturalSize?.width || 0;
  const imageHeight = result?.image.height || naturalSize?.height || 0;
  const mangroveCount = result ? result.detections.filter((detection) => isMangrove(detection.class)).length : 0;

  return (
    <section className="panel detect-panel">
      <div className="detect-panel__header">
        <span className="eyebrow">roboflow · {DETECTION_MODEL}</span>
        <h3>Live Mangrove Detection (Beta)</h3>
        <p className="detect-panel__hint">
          Upload a drone still to detect mangroves. This baseline model can help locate possible trees, but species
          identity stays manual: confirm target classes from roots, leaves, flowers, fruit, bark, habitat, and field
          validation.
        </p>
      </div>

      {!configured && (
        <p className="error-message">
          <AlertTriangle size={16} /> Detection is not configured. Set VITE_ROBOFLOW_API_KEY in .env.local (or deploy
          the roboflow-detect Edge Function), then restart npm run dev.
        </p>
      )}

      <div className="detect-panel__controls">
        <input ref={inputRef} accept="image/*" hidden type="file" onChange={(e) => onSelect(e.target.files?.[0] ?? null)} />
        <Button icon={<Upload size={16} />} type="button" variant="ghost" onClick={() => inputRef.current?.click()}>
          {file ? "Change image" : "Choose drone image"}
        </Button>
        <Button disabled={!file || loading || !configured} icon={<Play size={16} />} type="button" onClick={run}>
          {loading ? "Detecting…" : "Run detection"}
        </Button>
        {file && <span className="detect-panel__filename">{file.name}</span>}
        {saved && <span className="detect-panel__saved">✓ Saved to Captured Data</span>}
      </div>

      {error && (
        <p className="error-message">
          <AlertTriangle size={16} /> {error}
        </p>
      )}

      {previewUrl && (
        <div className="detect-stage">
          <div className="detect-canvas">
            <img
              alt="Drone capture preview"
              src={previewUrl}
              onLoad={(e) =>
                setNaturalSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })
              }
            />
            {result &&
              imageWidth > 0 &&
              imageHeight > 0 &&
              result.detections.map((detection, index) => {
                const left = ((detection.x - detection.width / 2) / imageWidth) * 100;
                const top = ((detection.y - detection.height / 2) / imageHeight) * 100;
                const width = (detection.width / imageWidth) * 100;
                const height = (detection.height / imageHeight) * 100;
                const label = displayLabel(detection.class);
                const color = colorFor(label);
                return (
                  <div
                    className="detect-box"
                    key={`${label}-${index}`}
                    style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, borderColor: color }}
                  >
                    <span className="detect-box__label" style={{ background: color }}>
                      {label} {detection.confidence.toFixed(0)}%
                    </span>
                  </div>
                );
              })}
          </div>

          {result && (
            <div className="detect-results">
              <div className="detect-total">
                <span className="detect-total__value">{mangroveCount}</span>
                <span className="detect-total__label">mangrove tree{mangroveCount === 1 ? "" : "s"} detected</span>
              </div>
              <p className="detect-total__sub">
                {result.detections.length} total detection{result.detections.length === 1 ? "" : "s"}
              </p>
              {summary.length ? (
                <ul className="detect-legend">
                  {summary.map(([label, count]) => (
                    <li key={label}>
                      <span className="detect-legend__swatch" style={{ background: colorFor(label) }} />
                      {label} <b>×{count}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="detect-panel__hint">
                  No mangroves detected above the confidence threshold. Try a clearer or lower-altitude drone frame.
                </p>
              )}
              <p className="detect-species-note">
                <b>Species:</b> target classes are {TARGET_SPECIES_LABELS.join(" | ")}. Assign species on the
                annotation page after reviewer or field validation.
              </p>
              {estimates && (
                <div className="detect-estimates">
                  <div className="detect-estimates__row">
                    <span className="detect-estimates__k">Est. height</span>
                    <span className="detect-estimates__v">~{estimates.heightAvg.toFixed(1)} m avg</span>
                    <small>{estimates.heightMin.toFixed(1)}–{estimates.heightMax.toFixed(1)} m</small>
                  </div>
                  <div className="detect-estimates__row">
                    <span className="detect-estimates__k">Est. age</span>
                    <span className="detect-estimates__v">~{estimates.ageAvg} yr avg</span>
                    <small>{estimates.ageMin}–{estimates.ageMax} yr</small>
                  </div>
                  <p className="detect-estimates__note">
                    Rough, uncalibrated estimates from box size + a generic growth rate — indicative only. Accurate
                    height needs LiDAR / photogrammetry; age needs species-specific growth curves.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
