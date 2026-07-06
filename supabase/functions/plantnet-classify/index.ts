/// <reference path="../deno.d.ts" />

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};

const allowedOrgans = new Set(["leaf", "flower", "fruit", "bark", "habit", "other"]);
const maxImageBytes = 10 * 1024 * 1024;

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

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "content-type": "application/json; charset=utf-8" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const apiKey = Deno.env.get("PLANTNET_API_KEY");
  if (!apiKey) {
    return json({ error: "PlantNet API key is not configured on the Edge Function." }, 500);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "Request must be multipart form data." }, 400);
  }

  const image = form.get("images");
  if (!(image instanceof Blob)) {
    return json({ error: "An image file is required." }, 400);
  }
  if (image.size > maxImageBytes) {
    return json({ error: "Image file must be 10 MB or smaller." }, 413);
  }
  if (image.type && !image.type.startsWith("image/")) {
    return json({ error: "Uploaded file must be an image." }, 400);
  }

  const organ = String(form.get("organs") ?? "leaf");
  if (!allowedOrgans.has(organ)) {
    return json({ error: "Photographed organ is not supported." }, 400);
  }
  const outbound = new FormData();
  outbound.append("images", image);
  outbound.append("organs", organ);

  const url = `https://my-api.plantnet.org/v2/identify/all?api-key=${encodeURIComponent(apiKey)}`;
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", body: outbound });
  } catch {
    return json({ error: "Could not reach the PlantNet classification service." }, 502);
  }

  if (!response.ok) {
    return json({ error: `PlantNet request failed (HTTP ${response.status}).` }, response.status);
  }

  const data = await response.json() as PlantNetResponse;
  const candidates = (data.results ?? [])
    .slice(0, 5)
    .map((result) => ({
      scientificName:
        result.species?.scientificNameWithoutAuthor ?? result.species?.scientificName ?? "Unknown species",
      commonName: result.species?.commonNames?.[0],
      confidence: Math.round((result.score ?? 0) * 1000) / 10,
    }));

  return json({ provider: "plantnet", candidates });
});
