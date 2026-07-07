/// <reference path="../deno.d.ts" />

// Mangrove object detection via Roboflow's hosted inference API.
// Mirrors plantnet-classify: the browser posts an image here, the API key stays
// in the Edge Function secret (ROBOFLOW_API_KEY), and normalized detections are
// returned. Configure the model with ROBOFLOW_MODEL (default: mangrove-dataset/2).

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};

const maxImageBytes = 12 * 1024 * 1024;

interface RoboflowPrediction {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  confidence?: number;
  class?: string;
}

interface RoboflowResponse {
  predictions?: RoboflowPrediction[];
  image?: { width?: number; height?: number };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "content-type": "application/json; charset=utf-8" },
  });
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const apiKey = Deno.env.get("ROBOFLOW_API_KEY");
  if (!apiKey) {
    return json({ error: "Roboflow API key is not configured on the Edge Function." }, 500);
  }

  const model = Deno.env.get("ROBOFLOW_MODEL") ?? "mangrove-dataset/2";
  const confidence = Deno.env.get("ROBOFLOW_CONFIDENCE") ?? "20";
  const overlap = Deno.env.get("ROBOFLOW_OVERLAP") ?? "50";

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "Request must be multipart form data." }, 400);
  }

  const image = form.get("image");
  if (!(image instanceof Blob)) {
    return json({ error: "An image file is required." }, 400);
  }
  if (image.size > maxImageBytes) {
    return json({ error: "Image file must be 12 MB or smaller." }, 413);
  }
  if (image.type && !image.type.startsWith("image/")) {
    return json({ error: "Uploaded file must be an image." }, 400);
  }

  const base64 = toBase64(new Uint8Array(await image.arrayBuffer()));
  const url =
    `https://detect.roboflow.com/${model}?api_key=${encodeURIComponent(apiKey)}` +
    `&confidence=${encodeURIComponent(confidence)}&overlap=${encodeURIComponent(overlap)}&format=json`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: base64,
    });
  } catch {
    return json({ error: "Could not reach the Roboflow inference service." }, 502);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    return json({ error: `Roboflow request failed (HTTP ${response.status}). ${detail}`.trim() }, response.status);
  }

  const data = await response.json() as RoboflowResponse;
  const detections = (data.predictions ?? []).map((p) => ({
    class: p.class ?? "unknown",
    confidence: Math.round((p.confidence ?? 0) * 1000) / 10,
    x: p.x ?? 0,
    y: p.y ?? 0,
    width: p.width ?? 0,
    height: p.height ?? 0,
  }));

  return json({
    provider: "roboflow",
    model,
    image: { width: data.image?.width ?? 0, height: data.image?.height ?? 0 },
    detections,
  });
});
