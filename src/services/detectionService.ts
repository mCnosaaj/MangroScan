import { isSupabaseConfigured, supabase, supabaseConfigError } from "./supabaseClient";

export interface MangroveDetection {
  class: string;
  confidence: number; // percent 0–100
  // Center-based bounding box in source-image pixels (Roboflow convention).
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectionResult {
  provider: "roboflow";
  model: string;
  image: { width: number; height: number };
  detections: MangroveDetection[];
}

export class DetectionError extends Error {}

export const MAX_DETECTION_IMAGE_BYTES = 20 * 1024 * 1024;

const clientApiKey = (import.meta.env.VITE_ROBOFLOW_API_KEY ?? "").trim();
const model = (import.meta.env.VITE_ROBOFLOW_MODEL ?? "mangrove-dataset/2").trim();
const confidence = (import.meta.env.VITE_ROBOFLOW_CONFIDENCE ?? "20").trim();
const overlap = (import.meta.env.VITE_ROBOFLOW_OVERLAP ?? "50").trim();

interface RawPrediction {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  confidence?: number;
  class?: string;
}

interface RawRoboflowResponse {
  predictions?: RawPrediction[];
  image?: { width?: number; height?: number };
  message?: string;
}

interface EdgeResponse {
  model?: string;
  image?: { width?: number; height?: number };
  detections?: MangroveDetection[];
  error?: string;
}

export function isDetectionConfigured(): boolean {
  return Boolean(clientApiKey) || isSupabaseConfigured;
}

/** True when detection runs directly from the browser (dev/demo key present). */
export function isDetectionClientSide(): boolean {
  return Boolean(clientApiKey);
}

export const DETECTION_MODEL = model;

function validate(image: File | Blob): string | null {
  if (image.size > MAX_DETECTION_IMAGE_BYTES) return "Image must be 20 MB or smaller.";
  if (image instanceof File && image.type && !image.type.startsWith("image/")) return "File must be an image.";
  return null;
}

// Drone photos are large; shrink before upload to keep requests fast. Aspect
// ratio is preserved, so percentage-based overlay boxes still line up with the
// original preview shown in the UI.
async function prepareImage(image: File | Blob): Promise<Blob> {
  const maxEdge = 1600;
  try {
    const bitmap = await createImageBitmap(image);
    if (bitmap.width <= maxEdge && bitmap.height <= maxEdge) {
      bitmap.close();
      return image;
    }
    const scale = maxEdge / Math.max(bitmap.width, bitmap.height);
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return image;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ?? image;
  } catch {
    return image;
  }
}

async function toBase64(image: Blob): Promise<string> {
  const buffer = new Uint8Array(await image.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < buffer.length; i += chunk) {
    binary += String.fromCharCode(...buffer.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function scaleConfidence(value: number | undefined): number {
  if (typeof value !== "number") return 0;
  return value <= 1 ? Math.round(value * 1000) / 10 : Math.round(value * 10) / 10;
}

function normalizeRaw(data: RawRoboflowResponse): DetectionResult {
  return {
    provider: "roboflow",
    model,
    image: { width: data.image?.width ?? 0, height: data.image?.height ?? 0 },
    detections: (data.predictions ?? []).map((p) => ({
      class: p.class ?? "unknown",
      confidence: scaleConfidence(p.confidence),
      x: p.x ?? 0,
      y: p.y ?? 0,
      width: p.width ?? 0,
      height: p.height ?? 0,
    })),
  };
}

// Path A — direct browser call (VITE_ROBOFLOW_API_KEY set). Zero deploy needed;
// the key ships in the client bundle, so use a throwaway key for demos only.
async function detectDirect(image: Blob): Promise<DetectionResult> {
  const base64 = await toBase64(image);
  const url =
    `https://detect.roboflow.com/${model}?api_key=${encodeURIComponent(clientApiKey)}` +
    `&confidence=${encodeURIComponent(confidence)}&overlap=${encodeURIComponent(overlap)}&format=json`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: base64,
    });
  } catch {
    throw new DetectionError("Could not reach Roboflow. Check your connection or API key.");
  }
  const data = (await response.json().catch(() => null)) as RawRoboflowResponse | null;
  if (!response.ok) {
    throw new DetectionError(data?.message ?? `Roboflow request failed (HTTP ${response.status}).`);
  }
  return normalizeRaw(data ?? {});
}

// Path B — Supabase Edge Function (production). The key stays server-side.
async function detectViaEdge(image: Blob): Promise<DetectionResult> {
  if (!isSupabaseConfigured) {
    throw new DetectionError(supabaseConfigError ?? "Detection is not configured.");
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new DetectionError("Sign in again before running detection.");
  }
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
  const formData = new FormData();
  formData.append("image", image, "capture.jpg");

  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/functions/v1/roboflow-detect`, {
      method: "POST",
      headers: { apikey: anonKey, authorization: `Bearer ${session.access_token}` },
      body: formData,
    });
  } catch {
    throw new DetectionError("Could not reach the detection function.");
  }
  const data = (await response.json().catch(() => null)) as EdgeResponse | null;
  if (!response.ok) {
    throw new DetectionError(data?.error ?? `Detection failed (HTTP ${response.status}).`);
  }
  return {
    provider: "roboflow",
    model: data?.model ?? model,
    image: { width: data?.image?.width ?? 0, height: data?.image?.height ?? 0 },
    detections: data?.detections ?? [],
  };
}

export async function detectMangroves(image: File | Blob): Promise<DetectionResult> {
  const validationError = validate(image);
  if (validationError) throw new DetectionError(validationError);
  const prepared = await prepareImage(image);
  return clientApiKey ? detectDirect(prepared) : detectViaEdge(prepared);
}
