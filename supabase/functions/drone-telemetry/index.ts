/// <reference path="../deno.d.ts" />

import { createClient } from "npm:@supabase/supabase-js@2";

const encoder = new TextEncoder();
const rtkStatuses = new Set(["fixed", "float", "single", "unavailable"]);
const droneStatuses = new Set(["available", "in_flight", "charging", "maintenance", "retired"]);

interface TelemetryInput {
  droneId?: unknown;
  battery?: unknown;
  rtkStatus?: unknown;
  signalStrength?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  altitude?: unknown;
  speed?: unknown;
  heading?: unknown;
  status?: unknown;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

async function secretsMatch(received: string, expected: string): Promise<boolean> {
  const [receivedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(received)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const receivedBytes = new Uint8Array(receivedHash);
  const expectedBytes = new Uint8Array(expectedHash);
  let difference = 0;
  for (let index = 0; index < receivedBytes.length; index += 1) {
    difference |= receivedBytes[index] ^ expectedBytes[index];
  }
  return difference === 0;
}

function validOptionalNumber(
  value: unknown,
  minimum = Number.NEGATIVE_INFINITY,
  maximum = Number.POSITIVE_INFINITY,
): value is number | undefined {
  return value === undefined || (typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum);
}

function getAdminKey(): string | undefined {
  const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacyKey) return legacyKey;

  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (!secretKeys) return undefined;
  try {
    const parsed = JSON.parse(secretKeys) as Record<string, string>;
    return parsed.default;
  } catch {
    return undefined;
  }
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const expectedDeviceKey = Deno.env.get("DRONE_TELEMETRY_KEY");
  const receivedDeviceKey = request.headers.get("x-device-key") ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  if (!expectedDeviceKey || !receivedDeviceKey || !(await secretsMatch(receivedDeviceKey, expectedDeviceKey))) {
    return json({ error: "Unauthorized" }, 401);
  }

  let input: TelemetryInput;
  try {
    input = await request.json() as TelemetryInput;
  } catch {
    return json({ error: "Request body must be valid JSON" }, 400);
  }

  if (typeof input.droneId !== "string" || !input.droneId.trim()) {
    return json({ error: "droneId is required" }, 400);
  }
  if (!validOptionalNumber(input.battery, 0, 100) || input.battery === undefined) {
    return json({ error: "battery must be a number from 0 to 100" }, 400);
  }
  if (input.rtkStatus !== undefined && (typeof input.rtkStatus !== "string" || !rtkStatuses.has(input.rtkStatus))) {
    return json({ error: "rtkStatus must be fixed, float, single, or unavailable" }, 400);
  }
  if (!validOptionalNumber(input.signalStrength, -200, 100)) {
    return json({ error: "signalStrength must be between -200 and 100" }, 400);
  }
  if (!validOptionalNumber(input.latitude, -90, 90) || !validOptionalNumber(input.longitude, -180, 180)) {
    return json({ error: "latitude or longitude is outside its valid range" }, 400);
  }
  if (!validOptionalNumber(input.altitude) || !validOptionalNumber(input.speed, 0) || !validOptionalNumber(input.heading, 0, 360)) {
    return json({ error: "altitude, speed, or heading is invalid" }, 400);
  }
  if (input.status !== undefined && (typeof input.status !== "string" || !droneStatuses.has(input.status))) {
    return json({ error: "status is not a supported drone status" }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const adminKey = getAdminKey();
  if (!supabaseUrl || !adminKey) {
    console.error("Supabase admin environment variables are unavailable");
    return json({ error: "Telemetry service is not configured" }, 500);
  }

  const admin = createClient(supabaseUrl, adminKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const droneId = input.droneId.trim();
  const now = new Date().toISOString();

  const { data: drone, error: droneLookupError } = await admin
    .from("drones")
    .select("id")
    .eq("id", droneId)
    .maybeSingle();

  if (droneLookupError) {
    console.error("Drone lookup failed", droneLookupError);
    return json({ error: "Could not verify the linked drone" }, 500);
  }
  if (!drone) return json({ error: `Unknown drone: ${droneId}` }, 404);

  const battery = Math.round(input.battery);
  const { error: telemetryError } = await admin.from("drone_telemetry").upsert({
    drone_id: droneId,
    link_status: "online",
    rtk_status: input.rtkStatus ?? "unavailable",
    battery,
    signal_strength: input.signalStrength ?? null,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    altitude: input.altitude ?? null,
    speed: input.speed ?? null,
    heading: input.heading ?? null,
    last_seen_at: now,
  }, { onConflict: "drone_id" });

  if (telemetryError) {
    console.error("Telemetry upsert failed", telemetryError);
    return json({ error: "Could not store telemetry" }, 500);
  }

  const droneUpdate: Record<string, unknown> = {
    battery,
    last_sync: now,
  };
  if (typeof input.status === "string") droneUpdate.status = input.status;

  const { error: droneUpdateError } = await admin.from("drones").update(droneUpdate).eq("id", droneId);
  if (droneUpdateError) {
    console.error("Drone status update failed", droneUpdateError);
    return json({ error: "Telemetry stored, but the fleet record could not be updated" }, 500);
  }

  return json({ ok: true, droneId, receivedAt: now });
});
