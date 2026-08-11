/// <reference path="../deno.d.ts" />

import { createClient } from "npm:@supabase/supabase-js@2";
import {
  fastApiErrorDetails,
  fetchFastApi,
  resolveFastApiOutputUrl,
} from "../_shared/fastApiTransport.ts";

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type, x-request-id",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

const capabilities = [
  ["detection.image", "/api/v1/detection/image"],
  ["detection.video", "/api/v1/detection/video"],
  ["classification.image", "/api/v1/classification/image"],
  ["classification.video", "/api/v1/classification/video"],
  ["analysis.image", "/api/v1/analyze/image"],
  ["analysis.video", "/api/v1/analyze/video"],
] as const;

const maxUploadBytes = 250 * 1024 * 1024;
const allowedMedia = {
  image: {
    extensions: [".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"],
    contentTypes: ["image/jpeg", "image/png", "image/tiff", "image/webp", "application/octet-stream"],
  },
  video: {
    extensions: [".mp4", ".mov", ".avi", ".webm"],
    contentTypes: ["video/mp4", "video/quicktime", "video/x-msvideo", "video/webm", "application/octet-stream"],
  },
} as const;

type JsonRecord = Record<string, unknown>;
type SupabaseClient = ReturnType<typeof createClient>;

interface CallerContext {
  admin: SupabaseClient;
  caller: SupabaseClient;
  userId: string;
  organizationId: string;
  permissions: string[];
}

interface StoredService {
  service_id: string;
  organization_id: string;
  service_name: string;
  base_url: string;
  authentication_type: string;
  environment: string;
  enabled: boolean;
  credential_ciphertext: string;
  health_status: string;
  service_version: string | null;
  uptime_seconds: number | null;
  models_loaded: JsonRecord;
  last_health_check_at: string | null;
  last_health_success_at: string | null;
  last_health_failure_at: string | null;
  last_health_error: string | null;
  last_model_sync_at: string | null;
  created_at: string;
  updated_at: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "content-type": "application/json; charset=utf-8" },
  });
}

function getAdminKey(): string | undefined {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const value = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (!value) return undefined;
  try {
    return (JSON.parse(value) as Record<string, string>).default;
  } catch {
    return undefined;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function credentialKey(): Promise<CryptoKey> {
  const secret = Deno.env.get("MANGROSCAN_AI_CREDENTIAL_ENCRYPTION_KEY");
  if (!secret || secret.length < 32) {
    throw new Error("AI credential encryption is not configured");
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function encryptCredential(value: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await credentialKey(),
    new TextEncoder().encode(value),
  ));
  const combined = new Uint8Array(iv.length + encrypted.length);
  combined.set(iv);
  combined.set(encrypted, iv.length);
  return bytesToBase64(combined);
}

async function decryptCredential(value: string): Promise<string> {
  const combined = base64ToBytes(value);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: combined.slice(0, 12) },
    await credentialKey(),
    combined.slice(12),
  );
  return new TextDecoder().decode(decrypted);
}

function normalizeBaseUrl(value: unknown): string {
  if (typeof value !== "string") throw new Error("A FastAPI base URL is required");
  const url = new URL(value.trim());
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("The FastAPI base URL must be an HTTP(S) origin without embedded credentials");
  }
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error("The FastAPI base URL must not include a path, query, or fragment");
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const privateHost =
    hostname === "localhost"
    || hostname === "0.0.0.0"
    || hostname === "::"
    || hostname === "::1"
    || /^127\./.test(hostname)
    || /^10\./.test(hostname)
    || /^192\.168\./.test(hostname)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
    || /^169\.254\./.test(hostname)
    || /^(fc|fd|fe8|fe9|fea|feb)[0-9a-f:]*$/i.test(hostname);
  if (privateHost && Deno.env.get("MANGROSCAN_AI_ALLOW_PRIVATE_NETWORKS") !== "true") {
    throw new Error("Private-network AI service URLs are disabled in this environment");
  }
  return url.origin;
}

async function callerContext(request: Request): Promise<CallerContext | Response> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const adminKey = getAdminKey();
  const authHeader = request.headers.get("authorization");
  if (!supabaseUrl || !anonKey || !adminKey) return json({ error: { code: "service_configuration", message: "AI integration is not configured" } }, 500);
  if (!authHeader) return json({ error: { code: "unauthorized", message: "Sign in before using AI services" } }, 401);
  const accessToken = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!accessToken || accessToken === authHeader) {
    return json({ error: { code: "unauthorized", message: "Your authorization header is invalid" } }, 401);
  }

  const admin = createClient(supabaseUrl, adminKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } = await admin.auth.getUser(accessToken);
  if (authError || !authData.user) return json({ error: { code: "unauthorized", message: "Your session is invalid or expired" } }, 401);
  const caller = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { authorization: authHeader } },
  });

  const { data: authorization, error: authorizationError } = await caller
    .rpc("get_current_authorization")
    .maybeSingle();
  if (authorizationError || !authorization || authorization.status !== "active") {
    return json({ error: { code: "forbidden", message: "Your active MangroScan authorization could not be verified" } }, 403);
  }

  const { data: userRow, error: userError } = await admin
    .from("users")
    .select("organization_id")
    .eq("user_id", authData.user.id)
    .maybeSingle();
  if (userError || !userRow?.organization_id) {
    return json({ error: { code: "forbidden", message: "Your organization could not be verified" } }, 403);
  }
  return {
    admin,
    caller,
    userId: authData.user.id,
    organizationId: userRow.organization_id,
    permissions: Array.isArray(authorization.permissions) ? authorization.permissions : [],
  };
}

function requirePermission(context: CallerContext, permission: string): Response | null {
  return context.permissions.includes(permission)
    ? null
    : json({ error: { code: "forbidden", message: `Missing required permission: ${permission}` } }, 403);
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

interface CapturePoint {
  longitude: number;
  latitude: number;
}

function validCapturePoint(longitude: unknown, latitude: unknown): CapturePoint | null {
  const lon = Number(longitude);
  const lat = Number(latitude);
  return Number.isFinite(lon)
      && Number.isFinite(lat)
      && lon >= -180
      && lon <= 180
      && lat >= -90
      && lat <= 90
    ? { longitude: lon, latitude: lat }
    : null;
}

function parseCapturePoint(geometry: unknown, metadata: unknown): CapturePoint | null {
  if (geometry && typeof geometry === "object") {
    const coordinates = (geometry as JsonRecord).coordinates;
    if (Array.isArray(coordinates) && coordinates.length >= 2) {
      const point = validCapturePoint(coordinates[0], coordinates[1]);
      if (point) return point;
    }
  }
  if (typeof geometry === "string") {
    const match = geometry.match(/POINT\s*\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)/i);
    if (match) {
      const point = validCapturePoint(match[1], match[2]);
      if (point) return point;
    }
  }
  if (metadata && typeof metadata === "object") {
    const values = metadata as JsonRecord;
    return validCapturePoint(values.capture_longitude, values.capture_latitude);
  }
  return null;
}

async function audit(context: CallerContext, action: string, table: string, recordId: string | null, values: JsonRecord): Promise<void> {
  const { error } = await context.admin.from("audit_logs").insert({
    actor_user_id: context.userId,
    action,
    table_name: table,
    record_id: recordId,
    new_values: values,
  });
  if (error) console.error("AI audit insert failed", error);
}

async function probeService(baseUrl: string, apiKey: string): Promise<{ health: JsonRecord; models: JsonRecord }> {
  const healthResult = await fetchFastApi(baseUrl, "/api/v1/health", apiKey);
  if (!healthResult.response.ok && healthResult.response.status !== 503) {
    throw new Error(`Health check failed with HTTP ${healthResult.response.status}`);
  }
  const modelsResult = await fetchFastApi(baseUrl, "/api/v1/models", apiKey);
  if (!modelsResult.response.ok) {
    throw new Error(`Model discovery failed with HTTP ${modelsResult.response.status}`);
  }
  if (!["healthy", "degraded"].includes(String(healthResult.data.status))) {
    throw new Error("Health endpoint returned an invalid MangroScan status");
  }
  if (
    !modelsResult.data.detection
    || typeof modelsResult.data.detection !== "object"
    || !modelsResult.data.classification
    || typeof modelsResult.data.classification !== "object"
  ) {
    throw new Error("Model discovery did not return detector and classifier metadata");
  }
  return { health: healthResult.data, models: modelsResult.data };
}

function safeService(service: StoredService, relatedCapabilities: JsonRecord[] = []): JsonRecord {
  return {
    id: service.service_id,
    name: service.service_name,
    baseUrl: service.base_url,
    authenticationType: service.authentication_type,
    environment: service.environment,
    enabled: service.enabled,
    credentialState: "Configured",
    healthStatus: service.health_status,
    version: service.service_version,
    uptimeSeconds: service.uptime_seconds,
    modelsLoaded: service.models_loaded,
    lastHealthCheckAt: service.last_health_check_at,
    lastHealthSuccessAt: service.last_health_success_at,
    lastHealthFailureAt: service.last_health_failure_at,
    lastHealthError: service.last_health_error,
    lastModelSyncAt: service.last_model_sync_at,
    createdAt: service.created_at,
    updatedAt: service.updated_at,
    capabilities: relatedCapabilities,
  };
}

async function updateHealth(
  context: CallerContext,
  service: StoredService,
  health: JsonRecord | null,
  errorMessage?: string,
): Promise<void> {
  const now = new Date().toISOString();
  const status = errorMessage
    ? "offline"
    : health?.status === "healthy" ? "online" : "degraded";
  const updated = await context.admin.from("ai_services").update({
    health_status: status,
    service_version: typeof health?.version === "string" ? health.version : service.service_version,
    uptime_seconds: typeof health?.uptime_seconds === "number" ? health.uptime_seconds : null,
    models_loaded: health?.models_loaded && typeof health.models_loaded === "object" ? health.models_loaded : {},
    last_health_check_at: now,
    last_health_success_at: errorMessage ? service.last_health_success_at : now,
    last_health_failure_at: errorMessage ? now : service.last_health_failure_at,
    last_health_error: errorMessage ?? null,
  }).eq("service_id", service.service_id);
  if (updated.error) throw new Error("Could not persist AI service health");
}

function modelComponent(models: JsonRecord, key: "detection" | "classification"): JsonRecord {
  const value = models[key];
  return value && typeof value === "object" ? value as JsonRecord : {};
}

async function synchronizeModels(
  context: CallerContext,
  service: StoredService,
  models: JsonRecord,
): Promise<JsonRecord[]> {
  const synchronized: JsonRecord[] = [];
  for (const [key, taskType, displayName] of [
    ["detection", "tree_detector", "FastAPI Tree Detector"],
    ["classification", "species_classifier", "FastAPI Species Classifier"],
  ] as const) {
    const component = modelComponent(models, key);
    const externalName = typeof component.name === "string" ? component.name : `${key}-model`;
    const runtime = typeof component.runtime === "string" ? component.runtime : "Unknown";
    const loaded = component.loaded === true;
    const classes = Array.isArray(component.classes) ? component.classes : [];
    const inputSize = Array.isArray(component.input_size) ? component.input_size : null;
    const versionLabel = typeof component.model_version === "string" && component.model_version
      ? component.model_version
      : "service-deployed";

    const existing = await context.admin.from("ai_models")
      .select("model_id")
      .eq("organization_id", context.organizationId)
      .eq("service_id", service.service_id)
      .eq("task_type", taskType)
      .maybeSingle();
    let modelId = existing.data?.model_id as string | undefined;
    const modelValues = {
      organization_id: context.organizationId,
      service_id: service.service_id,
      name: displayName,
      external_name: externalName,
      task_type: taskType,
      description: `Discovered from ${service.service_name}`,
      framework: runtime,
      runtime,
      input_size: inputSize,
      supported_classes: classes,
      status: loaded ? "active" : "inactive",
      deployment_metadata: component,
      last_synchronized_at: new Date().toISOString(),
      created_by: context.userId,
    };
    if (modelId) {
      const { error } = await context.admin.from("ai_models").update(modelValues).eq("model_id", modelId);
      if (error) throw new Error(`Could not update ${key} model metadata`);
    } else {
      const inserted = await context.admin.from("ai_models").insert(modelValues).select("model_id").single();
      if (inserted.error) throw new Error(`Could not register ${key} model metadata`);
      modelId = inserted.data.model_id;
    }

    if (loaded) {
      await context.admin.from("ai_model_versions")
        .update({ status: "superseded" })
        .eq("model_id", modelId)
        .eq("status", "deployed")
        .neq("version", versionLabel);
    }
    const versionValues = {
      model_id: modelId,
      version: versionLabel,
      external_version: typeof component.model_version === "string" ? component.model_version : null,
      status: loaded ? "deployed" : "failed",
      runtime,
      input_size: inputSize,
      supported_classes: classes,
      external_metadata: component,
      deployed_at: loaded ? new Date().toISOString() : null,
      last_synchronized_at: new Date().toISOString(),
      created_by: context.userId,
    };
    const version = await context.admin.from("ai_model_versions")
      .upsert(versionValues, { onConflict: "model_id,version" })
      .select("version_id")
      .single();
    if (version.error) throw new Error(`Could not synchronize ${key} model version`);
    synchronized.push({
      id: modelId,
      versionId: version.data.version_id,
      type: taskType,
      name: displayName,
      externalName,
      version: versionLabel,
      runtime,
      inputSize,
      classes,
      loaded,
    });
  }

  const detectorLoaded = modelComponent(models, "detection").loaded === true;
  const classifierLoaded = modelComponent(models, "classification").loaded === true;
  for (const [code, endpointPath] of capabilities) {
    const enabled = code.startsWith("detection.")
      ? detectorLoaded
      : code.startsWith("classification.") ? classifierLoaded : detectorLoaded && classifierLoaded;
    const capabilityResult = await context.admin.from("ai_service_capabilities").upsert({
      service_id: service.service_id,
      capability_code: code,
      endpoint_path: endpointPath,
      enabled,
      discovered_at: new Date().toISOString(),
    }, { onConflict: "service_id,capability_code" });
    if (capabilityResult.error) throw new Error(`Could not synchronize capability ${code}`);
  }
  const serviceUpdate = await context.admin.from("ai_services").update({
    last_model_sync_at: new Date().toISOString(),
  }).eq("service_id", service.service_id);
  if (serviceUpdate.error) throw new Error("Could not persist the model synchronization timestamp");
  return synchronized;
}

async function loadService(context: CallerContext, serviceId: string): Promise<StoredService> {
  const result = await context.admin.from("ai_services").select("*")
    .eq("service_id", serviceId)
    .eq("organization_id", context.organizationId)
    .maybeSingle();
  if (result.error || !result.data) throw new Error("AI service was not found");
  return result.data as StoredService;
}

async function overview(context: CallerContext): Promise<Response> {
  const denied = requirePermission(context, "ai_services.read");
  if (denied) return denied;
  const serviceResult = await context.admin.from("ai_services").select("*")
    .eq("organization_id", context.organizationId).order("created_at");
  if (serviceResult.error) return json({ error: { code: "database_error", message: "AI services could not be loaded" } }, 500);
  const serviceIds = (serviceResult.data ?? []).map((service) => service.service_id);
  const [capabilityResult, modelResult, jobResult] = await Promise.all([
    serviceIds.length
      ? context.admin.from("ai_service_capabilities").select("service_id,capability_code,endpoint_path,enabled,discovered_at").in("service_id", serviceIds)
      : Promise.resolve({ data: [], error: null }),
    context.admin.from("ai_models").select("model_id,service_id,name,external_name,task_type,status,runtime,input_size,supported_classes,last_synchronized_at,ai_model_versions(version_id,version,status,runtime,input_size,supported_classes,last_synchronized_at)")
      .eq("organization_id", context.organizationId),
    serviceIds.length
      ? context.admin.from("processing_jobs").select("processing_job_id,service_id,request_id,capability,job_status,processing_time_ms,error_code,error_message,annotated_output_url,created_at,completed_at")
        .in("service_id", serviceIds).order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (capabilityResult.error || modelResult.error || jobResult.error) {
    return json({ error: { code: "database_error", message: "AI service metadata could not be loaded" } }, 500);
  }
  const capabilityRows = capabilityResult.data ?? [];
  return json({
    services: (serviceResult.data as StoredService[]).map((service) => safeService(
      service,
      capabilityRows.filter((row) => row.service_id === service.service_id).map((row) => ({
        code: row.capability_code,
        endpoint: row.endpoint_path,
        enabled: row.enabled,
        discoveredAt: row.discovered_at,
      })),
    )),
    models: modelResult.data ?? [],
    jobs: jobResult.data ?? [],
  });
}

async function managementAction(request: Request, context: CallerContext, action: string): Promise<Response> {
  const input = await request.json().catch(() => ({})) as JsonRecord;
  if (action === "overview") return overview(context);
  const denied = requirePermission(context, "ai_services.manage");
  if (denied) return denied;

  if (action === "register") {
    const serviceName = typeof input.serviceName === "string" ? input.serviceName.trim() : "";
    const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
    const environment = typeof input.environment === "string" ? input.environment : "development";
    if (!serviceName || !apiKey) return json({ error: { code: "invalid_registration", message: "Service name and API key are required" } }, 400);
    if (!["development", "staging", "production"].includes(environment)) {
      return json({ error: { code: "invalid_environment", message: "Select development, staging, or production" } }, 400);
    }
    let baseUrl: string;
    let probe: { health: JsonRecord; models: JsonRecord };
    try {
      baseUrl = normalizeBaseUrl(input.baseUrl);
      if (environment !== "development" && !baseUrl.startsWith("https://")) {
        throw new Error("Staging and production AI services must use HTTPS");
      }
      probe = await probeService(baseUrl, apiKey);
    } catch (error) {
      return json({ error: { code: "connection_failed", message: error instanceof Error ? error.message : "AI service validation failed" } }, 422);
    }
    const inserted = await context.admin.from("ai_services").insert({
      organization_id: context.organizationId,
      service_name: serviceName,
      base_url: baseUrl,
      authentication_type: "X-API-Key",
      environment,
      enabled: input.enabled !== false,
      credential_ciphertext: await encryptCredential(apiKey),
      health_status: probe.health.status === "healthy" ? "online" : "degraded",
      service_version: probe.health.version,
      uptime_seconds: probe.health.uptime_seconds,
      models_loaded: probe.health.models_loaded ?? {},
      last_health_check_at: new Date().toISOString(),
      last_health_success_at: new Date().toISOString(),
      created_by: context.userId,
    }).select("*").single();
    if (inserted.error) {
      const duplicate = inserted.error.code === "23505";
      return json({ error: { code: duplicate ? "service_exists" : "database_error", message: duplicate ? "A service with this name or URL is already registered" : "AI service registration failed" } }, duplicate ? 409 : 500);
    }
    const service = inserted.data as StoredService;
    const models = await synchronizeModels(context, service, probe.models);
    await audit(context, "ai_service.register", "ai_services", service.service_id, { serviceName, baseUrl, environment });
    return json({ service: safeService(service), health: probe.health, models }, 201);
  }

  const serviceId = typeof input.serviceId === "string" ? input.serviceId : "";
  let service: StoredService;
  try {
    service = await loadService(context, serviceId);
  } catch (error) {
    return json({ error: { code: "not_found", message: error instanceof Error ? error.message : "AI service was not found" } }, 404);
  }

  if (action === "toggle") {
    const enabled = input.enabled === true;
    await context.admin.from("ai_services").update({ enabled }).eq("service_id", service.service_id);
    await audit(context, enabled ? "ai_service.enable" : "ai_service.disable", "ai_services", service.service_id, { enabled });
    return json({ ok: true, enabled });
  }

  if (action === "update") {
    let baseUrl: string;
    try {
      baseUrl = normalizeBaseUrl(input.baseUrl);
      if (service.environment !== "development" && !baseUrl.startsWith("https://")) {
        throw new Error("Staging and production AI services must use HTTPS");
      }
      const apiKey = await decryptCredential(service.credential_ciphertext);
      const probe = await probeService(baseUrl, apiKey);
      const updated = await context.admin.from("ai_services").update({
        base_url: baseUrl,
        health_status: probe.health.status === "healthy" ? "online" : "degraded",
        service_version: probe.health.version,
        uptime_seconds: probe.health.uptime_seconds,
        models_loaded: probe.health.models_loaded ?? {},
        last_health_check_at: new Date().toISOString(),
        last_health_success_at: new Date().toISOString(),
        last_health_error: null,
      }).eq("service_id", service.service_id).select("*").single();
      if (updated.error || !updated.data) {
        const duplicate = updated.error?.code === "23505";
        return json({
          error: {
            code: duplicate ? "service_exists" : "database_error",
            message: duplicate
              ? "Another AI service already uses this URL"
              : "The AI service URL could not be updated",
          },
        }, duplicate ? 409 : 500);
      }
      await audit(context, "ai_service.update", "ai_services", service.service_id, { baseUrl });
      return json({ service: safeService(updated.data as StoredService), health: probe.health });
    } catch (error) {
      return json({
        error: {
          code: "connection_failed",
          message: error instanceof Error ? error.message : "The replacement AI service URL could not be validated",
        },
      }, 422);
    }
  }

  if (action === "rotate") {
    const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
    if (!apiKey) return json({ error: { code: "invalid_key", message: "A replacement API key is required" } }, 400);
    try {
      const probe = await probeService(service.base_url, apiKey);
      await context.admin.from("ai_services").update({
        credential_ciphertext: await encryptCredential(apiKey),
        health_status: probe.health.status === "healthy" ? "online" : "degraded",
        last_health_check_at: new Date().toISOString(),
        last_health_success_at: new Date().toISOString(),
        last_health_error: null,
      }).eq("service_id", service.service_id);
      await audit(context, "ai_service.rotate_credential", "ai_services", service.service_id, { credentialState: "Configured" });
      return json({ ok: true, credentialState: "Configured" });
    } catch (error) {
      return json({ error: { code: "connection_failed", message: error instanceof Error ? error.message : "Replacement credential validation failed" } }, 422);
    }
  }

  try {
    const apiKey = await decryptCredential(service.credential_ciphertext);
    const probe = await probeService(service.base_url, apiKey);
    await updateHealth(context, service, probe.health);
    if (action === "test") {
      await audit(context, "ai_service.test", "ai_services", service.service_id, { status: probe.health.status });
      return json({ health: probe.health, models: probe.models });
    }
    if (action === "sync") {
      const models = await synchronizeModels(context, service, probe.models);
      await audit(context, "ai_service.synchronize", "ai_services", service.service_id, { modelCount: models.length });
      return json({ health: probe.health, models });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI service operation failed";
    await updateHealth(context, service, null, message);
    return json({ error: { code: "connection_failed", message } }, 502);
  }
  return json({ error: { code: "unknown_action", message: "Unknown AI service action" } }, 400);
}

function collectInferenceRows(data: JsonRecord): JsonRecord[] {
  const rows: JsonRecord[] = [];
  const addDetections = (detections: unknown, frameNumber?: number) => {
    if (!Array.isArray(detections)) return;
    detections.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      const detection = item as JsonRecord;
      const species = detection.species && typeof detection.species === "object" ? detection.species as JsonRecord : {};
      rows.push({
        frame_number: frameNumber ?? null,
        detection_index: typeof detection.id === "number" ? detection.id : index + 1,
        bounding_box: detection.bbox ?? null,
        detection_confidence: typeof detection.confidence === "number" ? detection.confidence : null,
        predicted_species_name: typeof species.name === "string" ? species.name : null,
        species_confidence: typeof species.confidence === "number" ? species.confidence : null,
        result_metadata: {},
      });
    });
  };
  addDetections(data.detections);
  if (Array.isArray(data.per_frame_statistics)) {
    data.per_frame_statistics.forEach((frame) => {
      if (!frame || typeof frame !== "object") return;
      const value = frame as JsonRecord;
      addDetections(value.detections, typeof value.frame_number === "number" ? value.frame_number : undefined);
      if (value.prediction && typeof value.prediction === "object") {
        const prediction = value.prediction as JsonRecord;
        rows.push({
          frame_number: typeof value.frame_number === "number" ? value.frame_number : null,
          detection_index: null,
          bounding_box: null,
          detection_confidence: null,
          predicted_species_name: typeof prediction.species === "string" ? prediction.species : null,
          species_confidence: typeof prediction.confidence === "number" ? prediction.confidence : null,
          result_metadata: { timestamp_seconds: value.timestamp_seconds ?? null },
        });
      }
    });
  }
  if (data.prediction && typeof data.prediction === "object") {
    const prediction = data.prediction as JsonRecord;
    rows.push({
      frame_number: null,
      detection_index: null,
      bounding_box: null,
      detection_confidence: null,
      predicted_species_name: typeof prediction.species === "string" ? prediction.species : null,
      species_confidence: typeof prediction.confidence === "number" ? prediction.confidence : null,
      result_metadata: {},
    });
  }
  return rows;
}

async function processAssetAction(request: Request, context: CallerContext): Promise<Response> {
  const denied = requirePermission(context, "media_assets.process");
  if (denied) return denied;
  const body = await request.json().catch(() => null) as JsonRecord | null;
  const mediaId = typeof body?.media_id === "string" ? body.media_id : "";
  const serviceId = typeof body?.service_id === "string" ? body.service_id : "";
  const capability = typeof body?.capability === "string" ? body.capability : "";
  const retryOfJobId = typeof body?.retry_of_job_id === "string" ? body.retry_of_job_id : "";
  if (!isUuid(mediaId) || !isUuid(serviceId) || !capabilities.some(([code]) => code === capability)) {
    return json({ error: { code: "invalid_request", message: "A valid media asset, service, and capability are required" } }, 400);
  }
  if (retryOfJobId && !isUuid(retryOfJobId)) {
    return json({ error: { code: "invalid_request", message: "The retry job identifier is invalid" } }, 400);
  }

  // The caller-scoped lookup is the authorization boundary. The administrative
  // client is used only after RLS has established that the asset is visible.
  const access = await context.caller.from("media_assets")
    .select("media_id")
    .eq("media_id", mediaId)
    .maybeSingle();
  if (access.error || !access.data) {
    return json({ error: { code: "forbidden", message: "This media asset is not available to the current user" } }, 403);
  }
  const assetQuery = await context.admin.from("media_assets")
    .select("media_id,flight_session_id,file_name,storage_path,mime_type,file_size_bytes,capture_location,metadata,upload_status,processing_status,flight_sessions!inner(mission_id)")
    .eq("media_id", mediaId)
    .single();
  if (assetQuery.error || !assetQuery.data) {
    return json({ error: { code: "not_found", message: "The selected media asset no longer exists" } }, 404);
  }
  const asset = assetQuery.data as unknown as JsonRecord;
  const flight = asset.flight_sessions as JsonRecord;
  const flightId = String(asset.flight_session_id);
  const missionId = String(flight.mission_id);
  if (asset.upload_status !== "uploaded") {
    return json({ error: { code: "media_not_ready", message: "The mobile upload has not completed yet" } }, 409);
  }
  const readiness = await context.caller.rpc("get_media_processing_readiness", { p_media: mediaId });
  const readinessValue = readiness.data as JsonRecord | null;
  if (readiness.error || !readinessValue || readinessValue.ready !== true) {
    return json({
      error: {
        code: typeof readinessValue?.code === "string" ? readinessValue.code : "media_not_ready",
        message: typeof readinessValue?.message === "string"
          ? readinessValue.message
          : "The uploaded asset has not satisfied the mission, flight, preflight, completion, and storage prerequisites",
      },
    }, 409);
  }
  const active = await context.admin.from("processing_jobs")
    .select("processing_job_id,request_id,job_status")
    .eq("source_media_id", mediaId)
    .in("job_status", ["queued", "uploading", "running"])
    .maybeSingle();
  if (active.data) {
    return json({
      error: {
        code: "job_already_active",
        message: "This asset already has an active processing job",
        processing_job_id: active.data.processing_job_id,
        request_id: active.data.request_id,
      },
    }, 409);
  }
  if (retryOfJobId) {
    const prior = await context.admin.from("processing_jobs")
      .select("processing_job_id,source_media_id,job_status")
      .eq("processing_job_id", retryOfJobId)
      .maybeSingle();
    if (!prior.data || prior.data.source_media_id !== mediaId || prior.data.job_status !== "failed") {
      return json({ error: { code: "invalid_retry", message: "Only the failed job for this asset can be retried" } }, 409);
    }
  }

  const storedSize = Number(asset.file_size_bytes ?? 0);
  if (!Number.isFinite(storedSize) || storedSize <= 0) {
    return json({ error: { code: "invalid_media", message: "The uploaded object size is unavailable" } }, 422);
  }
  if (storedSize > maxUploadBytes) {
    return json({ error: { code: "payload_too_large", message: "The uploaded object exceeds the 250 MB inference limit" } }, 413);
  }
  const signed = await context.admin.storage.from("media-assets")
    .createSignedUrl(String(asset.storage_path), 900);
  if (signed.error || !signed.data?.signedUrl) {
    return json({ error: { code: "media_unavailable", message: "A private processing URL could not be created" } }, 404);
  }

  const forwardedHeaders = new Headers();
  const suppliedRequestId = request.headers.get("x-request-id");
  if (suppliedRequestId) forwardedHeaders.set("x-request-id", suppliedRequestId);
  return inferenceAction(new Request(request.url, {
    method: "POST",
    headers: forwardedHeaders,
  }), context, {
    url: signed.data.signedUrl,
    fileName: String(asset.file_name),
    contentType: typeof asset.mime_type === "string" ? asset.mime_type : "application/octet-stream",
    fileSize: storedSize,
    serviceId,
    missionId,
    flightId,
    sourceMediaId: mediaId,
    capability,
    retryOfJobId: retryOfJobId || null,
    capturePoint: parseCapturePoint(asset.capture_location, asset.metadata),
  });
}

async function inferenceAction(
  request: Request,
  context: CallerContext,
  sourceDelivery?: {
    url: string;
    fileName: string;
    contentType: string;
    fileSize: number;
    serviceId: string;
    missionId: string;
    flightId: string;
    sourceMediaId: string;
    capability: string;
    retryOfJobId: string | null;
    capturePoint: CapturePoint | null;
  },
): Promise<Response> {
  const denied = requirePermission(context, "processing_jobs.create");
  if (denied) return denied;
  const mediaDenied = requirePermission(context, "media_assets.process");
  if (mediaDenied) return mediaDenied;
  const form = sourceDelivery ? null : await request.formData().catch(() => null);
  if (!sourceDelivery && !form) {
    return json({ error: { code: "invalid_request", message: "Inference must use multipart form data" } }, 400);
  }
  const file = form?.get("file");
  const serviceId = sourceDelivery?.serviceId ?? String(form?.get("service_id") ?? "");
  const missionId = sourceDelivery?.missionId ?? String(form?.get("mission_id") ?? "");
  const flightId = sourceDelivery?.flightId ?? String(form?.get("flight_session_id") ?? "");
  const sourceMediaId = sourceDelivery?.sourceMediaId
    ?? (String(form?.get("source_media_id") ?? "") || null);
  const retryOfJobId = sourceDelivery
    ? (sourceDelivery.retryOfJobId || null)
    : (String(form?.get("retry_of_job_id") ?? "") || null);
  const capability = sourceDelivery?.capability ?? String(form?.get("capability") ?? "");
  const capabilityEntry = capabilities.find(([code]) => code === capability);
  if (
    (!(file instanceof File) && !sourceDelivery)
    || !serviceId || !missionId || !flightId || !sourceMediaId || !capabilityEntry
  ) {
    return json({ error: { code: "invalid_request", message: "Service, mission, flight, capability, and media file are required" } }, 400);
  }
  if (
    ![serviceId, missionId, flightId].every(isUuid)
    || (sourceMediaId && !isUuid(sourceMediaId))
    || (retryOfJobId && !isUuid(retryOfJobId))
  ) {
    return json({ error: { code: "invalid_request", message: "Service, mission, flight, and source-media identifiers must be valid UUIDs" } }, 400);
  }
  const [, mediaType] = capability.split(".") as [string, "image" | "video"];
  const mediaRules = allowedMedia[mediaType];
  const inputFileName = sourceDelivery?.fileName ?? (file as File).name;
  const inputContentType = sourceDelivery?.contentType ?? (file as File).type;
  const inputFileSize = sourceDelivery?.fileSize ?? (file as File).size;
  const fileName = inputFileName.toLowerCase();
  const hasAllowedExtension = mediaRules.extensions.some((extension) => fileName.endsWith(extension));
  const contentType = inputContentType.toLowerCase() || "application/octet-stream";
  if (!hasAllowedExtension || !(mediaRules.contentTypes as readonly string[]).includes(contentType)) {
    return json({ error: { code: "unsupported_media", message: `Select a supported ${mediaType} file for this capability` } }, 415);
  }
  if (inputFileSize === 0) {
    return json({ error: { code: "invalid_media", message: "The selected media file is empty" } }, 400);
  }
  if (inputFileSize > maxUploadBytes) {
    return json({ error: { code: "payload_too_large", message: "The selected file exceeds the 250 MB upload limit" } }, 413);
  }

  const [missionAccess, flightAccess, sourceAccess] = await Promise.all([
    context.caller.from("survey_missions").select("mission_id,site_id,status,revision,approved_revision").eq("mission_id", missionId).maybeSingle(),
    context.caller.from("flight_sessions").select("flight_session_id,mission_id,review_status,status,revision,approved_revision").eq("flight_session_id", flightId).maybeSingle(),
    sourceMediaId
      ? context.caller.from("media_assets").select("media_id,flight_session_id").eq("media_id", sourceMediaId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (
    missionAccess.error
    || !missionAccess.data
    || flightAccess.error
    || !flightAccess.data
    || flightAccess.data.mission_id !== missionId
  ) {
    return json({ error: { code: "forbidden", message: "The selected mission and flight are not available to this user" } }, 403);
  }
  if (
    !["approved", "in_progress", "completed"].includes(missionAccess.data.status)
    || missionAccess.data.approved_revision !== missionAccess.data.revision
  ) {
    return json({ error: { code: "mission_not_approved", message: "The selected mission is not on its approved revision" } }, 409);
  }
  if (
    flightAccess.data.review_status !== "approved"
    || flightAccess.data.status !== "completed"
    || flightAccess.data.approved_revision !== flightAccess.data.revision
  ) {
    return json({ error: { code: "flight_not_completed", message: "The selected flight must be approved, completed, and on its approved revision" } }, 409);
  }
  if (
    sourceMediaId
    && (sourceAccess.error || !sourceAccess.data || sourceAccess.data.flight_session_id !== flightId)
  ) {
    return json({ error: { code: "invalid_source_media", message: "The selected source media does not belong to the approved flight" } }, 409);
  }
  const lifecycleReadiness = await context.caller.rpc("get_media_processing_readiness", {
    p_media: sourceMediaId,
  });
  const lifecycle = lifecycleReadiness.data as JsonRecord | null;
  if (lifecycleReadiness.error || !lifecycle || lifecycle.ready !== true) {
    return json({
      error: {
        code: typeof lifecycle?.code === "string" ? lifecycle.code : "media_not_ready",
        message: typeof lifecycle?.message === "string" ? lifecycle.message : "The source media is blocked by its operational lifecycle",
      },
    }, 409);
  }

  let service: StoredService;
  try {
    service = await loadService(context, serviceId);
  } catch (error) {
    return json({ error: { code: "not_found", message: error instanceof Error ? error.message : "AI service was not found" } }, 404);
  }
  if (!service.enabled) return json({ error: { code: "service_disabled", message: "The selected AI service is disabled" } }, 503);

  const capabilityRow = await context.admin.from("ai_service_capabilities").select("enabled")
    .eq("service_id", serviceId).eq("capability_code", capability).maybeSingle();
  if (!capabilityRow.data?.enabled) {
    return json({ error: { code: "capability_unavailable", message: "The selected AI capability is unavailable" } }, 503);
  }

  const suppliedRequestId = request.headers.get("x-request-id")?.trim();
  if (suppliedRequestId && !/^[A-Za-z0-9._:-]{1,128}$/.test(suppliedRequestId)) {
    return json({ error: { code: "invalid_request_id", message: "The request ID contains unsupported characters" } }, 400);
  }
  const requestId = suppliedRequestId || crypto.randomUUID();
  const [capabilityGroup] = capability.split(".") as [string, "image" | "video"];
  const jobType = capabilityGroup === "detection"
    ? "tree_detection"
    : capabilityGroup === "classification" ? "species_classification" : "full_pipeline";
  let attemptNumber = 1;
  if (retryOfJobId) {
    const retry = await context.admin.from("processing_jobs")
      .select("source_media_id,job_status,attempt_number")
      .eq("processing_job_id", retryOfJobId)
      .maybeSingle();
    if (
      !retry.data
      || retry.data.job_status !== "failed"
      || retry.data.source_media_id !== sourceMediaId
    ) {
      return json({ error: { code: "invalid_retry", message: "Only a failed job for the same media asset can be retried" } }, 409);
    }
    attemptNumber = Number(retry.data.attempt_number ?? 1) + 1;
  }
  const job = await context.admin.from("processing_jobs").insert({
    mission_id: missionId,
    flight_session_id: flightId,
    service_id: serviceId,
    source_media_id: sourceMediaId,
    request_id: requestId,
    job_type: jobType,
    capability,
    endpoint_path: capabilityEntry[1],
    media_type: mediaType,
    job_status: "queued",
    attempt_number: attemptNumber,
    retry_of_job_id: retryOfJobId,
    result_persistence_status: "pending",
    input_summary: {
      file_name: inputFileName,
      file_size_bytes: inputFileSize,
      mime_type: inputContentType,
      capability,
      delivery: sourceDelivery ? "signed_storage_url" : "multipart_upload",
    },
    created_by: context.userId,
  }).select("processing_job_id").single();
  if (job.error) {
    const isActiveConflict = job.error.code === "23505" && sourceMediaId;
    return json({
      error: {
        code: isActiveConflict ? "job_already_active" : "database_error",
        message: isActiveConflict
          ? "This asset already has an active processing job"
          : "The processing job could not be created",
      },
    }, isActiveConflict ? 409 : 500);
  }
  const jobId = job.data.processing_job_id;
  if (sourceMediaId) {
    await context.admin.from("media_assets").update({ processing_status: "queued" }).eq("media_id", sourceMediaId);
  }
  await audit(context, "ai_inference.queue", "processing_jobs", jobId, {
    requestId,
    capability,
    missionId,
    flightId,
    sourceMediaId,
    attemptNumber,
  });

  try {
    const startedAt = new Date().toISOString();
    const running = await context.admin.from("processing_jobs").update({
      job_status: "running",
      started_at: startedAt,
    }).eq("processing_job_id", jobId);
    if (running.error) throw new Error("The queued processing job could not be started");
    if (sourceMediaId) {
      await context.admin.from("media_assets").update({ processing_status: "processing" }).eq("media_id", sourceMediaId);
    }
    await audit(context, "ai_inference.start", "processing_jobs", jobId, { requestId, capability });
    const backendForm = new FormData();
    if (sourceDelivery) {
      backendForm.append("source_url", sourceDelivery.url);
      backendForm.append("file_name", sourceDelivery.fileName);
      backendForm.append("content_type", sourceDelivery.contentType);
      backendForm.append("capability", capability);
    } else {
      backendForm.append("file", file as File, (file as File).name);
    }
    const serviceApiKey = await decryptCredential(service.credential_ciphertext);
    const result = await fetchFastApi(service.base_url, sourceDelivery ? "/api/v1/source" : capabilityEntry[1], serviceApiKey, {
      method: "POST",
      body: backendForm,
      requestId,
      timeoutMs: mediaType === "video" ? 620_000 : 75_000,
    });
    if (!result.response.ok) {
      const details = fastApiErrorDetails(result.response.status, result.data, requestId);
      await context.admin.from("processing_jobs").update({
        job_status: "failed",
        completed_at: new Date().toISOString(),
        error_code: details.code,
        error_message: details.message,
        response_metadata: result.data,
      }).eq("processing_job_id", jobId);
      if (sourceMediaId) {
        await context.admin.from("media_assets").update({ processing_status: "failed" }).eq("media_id", sourceMediaId);
      }
      await audit(context, "ai_inference.fail", "processing_jobs", jobId, details);
      return json({ success: false, request_id: details.requestId, error: { code: details.code, message: details.message } }, result.response.status);
    }

    const outputPath = typeof result.data.annotated_image === "string"
      ? result.data.annotated_image
      : typeof result.data.annotated_video === "string" ? result.data.annotated_video : null;
    const outputUrl = resolveFastApiOutputUrl(service.base_url, outputPath);
    const processingTime = typeof result.data.processing_time_ms === "number" ? result.data.processing_time_ms : null;
    const neededTasks = capabilityGroup === "analysis"
      ? ["tree_detector", "species_classifier"]
      : [capabilityGroup === "detection" ? "tree_detector" : "species_classifier"];
    const modelQuery = await context.admin.from("ai_models")
      .select("model_id,task_type,ai_model_versions(version_id,status)")
      .eq("service_id", serviceId).in("task_type", neededTasks);
    if (modelQuery.error) throw new Error("Deployed model metadata could not be loaded");
    const runIds: Record<string, string> = {};
    const versionIds: Record<string, string> = {};
    for (const model of modelQuery.data ?? []) {
      const versions = Array.isArray(model.ai_model_versions) ? model.ai_model_versions : [];
      const deployed = versions.find((version: JsonRecord) => version.status === "deployed") as JsonRecord | undefined;
      if (!deployed?.version_id) continue;
      const run = await context.admin.from("model_runs").insert({
        processing_job_id: jobId,
        model_version_id: deployed.version_id,
        service_id: serviceId,
        request_id: requestId,
        endpoint_path: capabilityEntry[1],
        run_type: model.task_type === "tree_detector" ? "tree_detection" : "species_classification",
        input_media_id: sourceMediaId,
        parameters: { capability, media_type: mediaType },
        run_status: "completed",
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        processing_time_ms: processingTime,
        output_summary: result.data,
        response_metadata: { request_id: requestId },
      }).select("model_run_id").single();
      if (run.error) throw new Error(`Could not persist the ${model.task_type} model run`);
      runIds[model.task_type] = run.data.model_run_id;
      versionIds[model.task_type] = String(deployed.version_id);
    }
    if (neededTasks.some((task) => !runIds[task])) {
      throw new Error("Required deployed model metadata is unavailable; synchronize the AI service and retry");
    }

    const collectedRows = collectInferenceRows(result.data);
    const speciesNames = [...new Set(collectedRows
      .map((row) => typeof row.predicted_species_name === "string" ? row.predicted_species_name.trim() : "")
      .filter(Boolean))];
    const speciesLookup = new Map<string, string>();
    if (speciesNames.length) {
      const species = await context.admin.from("mangrove_species")
        .select("species_id,scientific_name,common_name");
      if (species.error) throw new Error("Inference completed, but the species reference could not be loaded");
      for (const item of species.data ?? []) {
        speciesLookup.set(String(item.scientific_name).trim().toLowerCase(), item.species_id);
        if (item.common_name) speciesLookup.set(String(item.common_name).trim().toLowerCase(), item.species_id);
      }
    }

    const capturePoint = sourceDelivery?.capturePoint ?? null;
    const observationInputs = collectedRows.map((row, index) => {
      const speciesName = typeof row.predicted_species_name === "string" ? row.predicted_species_name : null;
      const speciesId = speciesName ? speciesLookup.get(speciesName.trim().toLowerCase()) ?? null : null;
      const usesDetector = row.bounding_box !== null || row.detection_confidence !== null;
      const task = usesDetector ? "tree_detector" : "species_classifier";
      return {
        organization_id: context.organizationId,
        site_id: missionAccess.data.site_id,
        mission_id: missionId,
        flight_session_id: flightId,
        source_media_id: sourceMediaId,
        model_run_id: runIds[task] ?? runIds.species_classifier ?? runIds.tree_detector,
        model_version_id: versionIds[task] ?? versionIds.species_classifier ?? versionIds.tree_detector,
        tree_code: `AI-${requestId.slice(0, 20)}-${row.frame_number ?? 0}-${row.detection_index ?? index + 1}`,
        tree_location: capturePoint
          ? `SRID=4326;POINT(${capturePoint.longitude} ${capturePoint.latitude})`
          : null,
        bounding_box: row.bounding_box,
        detection_confidence: row.detection_confidence,
        predicted_species_id: speciesId,
        validation_status: "unvalidated",
        frame_number: row.frame_number,
        detection_index: row.detection_index,
        request_id: requestId,
      };
    });
    const observationIds: string[] = [];
    if (observationInputs.length) {
      const observations = await context.admin.from("tree_observations")
        .insert(observationInputs)
        .select("tree_observation_id,tree_code");
      if (observations.error) throw new Error("Inference completed, but tree observations could not be persisted");
      const byCode = new Map((observations.data ?? []).map((item) => [item.tree_code, item.tree_observation_id]));
      observationInputs.forEach((item) => observationIds.push(byCode.get(item.tree_code) ?? ""));
      if (observationIds.some((id) => !id)) {
        throw new Error("Inference completed, but persisted tree observations could not be linked");
      }
    }

    const classificationInputs = collectedRows.flatMap((row, index) => {
      if (typeof row.predicted_species_name !== "string" || typeof row.species_confidence !== "number") return [];
      const speciesName = row.predicted_species_name.trim();
      return [{
        tree_observation_id: observationIds[index],
        model_run_id: runIds.species_classifier ?? runIds.tree_detector,
        predicted_species_id: speciesLookup.get(speciesName.toLowerCase()) ?? null,
        predicted_species_name: speciesName,
        confidence_score: row.species_confidence,
        rank_no: 1,
        is_final: true,
        validation_status: "unvalidated",
        classification_basis: {
          request_id: requestId,
          frame_number: row.frame_number,
          detection_index: row.detection_index,
        },
      }];
    });
    const classificationByObservation = new Map<string, string>();
    if (classificationInputs.length) {
      const classifications = await context.admin.from("species_classification_results")
        .insert(classificationInputs)
        .select("classification_result_id,tree_observation_id");
      if (classifications.error) throw new Error("Inference completed, but species classifications could not be persisted");
      for (const item of classifications.data ?? []) {
        classificationByObservation.set(item.tree_observation_id, item.classification_result_id);
      }
    }

    const inferenceRows = collectedRows.map((row, index) => ({
      ...row,
      organization_id: context.organizationId,
      processing_job_id: jobId,
      model_run_id: row.predicted_species_name ? runIds.species_classifier ?? runIds.tree_detector : runIds.tree_detector,
      mission_id: missionId,
      flight_session_id: flightId,
      source_media_id: sourceMediaId,
      request_id: requestId,
      capability,
      media_type: mediaType,
      tree_observation_id: observationIds[index] || null,
      classification_result_id: classificationByObservation.get(observationIds[index]) ?? null,
    }));
    if (inferenceRows.length) {
      const inserted = await context.admin.from("ai_inference_results").insert(inferenceRows);
      if (inserted.error) throw new Error("Inference completed, but result persistence failed");
    }

    const treeCount = typeof result.data.tree_count === "number"
      ? result.data.tree_count
      : typeof result.data.trees_detected === "number" ? result.data.trees_detected : null;
    if (treeCount !== null && runIds.tree_detector) {
      const countSummary = await context.admin.from("tree_count_summaries").insert({
        mission_id: missionId,
        site_id: missionAccess.data.site_id,
        model_run_id: runIds.tree_detector,
        processing_job_id: jobId,
        total_detected_trees: treeCount,
      });
      if (countSummary.error) throw new Error("Inference completed, but the tree-count summary could not be persisted");
    }

    let persistedOutputPath: string | null = null;
    let persistedOutputUrl: string | null = outputUrl;
    if (outputUrl && sourceMediaId) {
      const outputResponse = await fetch(outputUrl, {
        headers: { "X-API-Key": serviceApiKey, "X-Request-ID": requestId },
      });
      if (!outputResponse.ok) {
        throw new Error("Inference completed, but the annotated output could not be retrieved for persistence");
      }
      const outputBlob = await outputResponse.blob();
      const outputContentType = outputResponse.headers.get("content-type")?.split(";")[0]
        || outputBlob.type
        || (mediaType === "video" ? "video/mp4" : "image/jpeg");
      const outputExtension = outputContentType.includes("webm")
        ? "webm"
        : outputContentType.includes("quicktime")
        ? "mov"
        : outputContentType.startsWith("video/")
        ? "mp4"
        : outputContentType.includes("png")
        ? "png"
        : outputContentType.includes("webp")
        ? "webp"
        : "jpg";
      persistedOutputPath = `${context.organizationId}/${missionId}/${flightId}/${sourceMediaId}/${jobId}/annotated.${outputExtension}`;
      const upload = await context.admin.storage.from("ai-results").upload(
        persistedOutputPath,
        outputBlob,
        { contentType: outputContentType, upsert: false },
      );
      if (upload.error) throw new Error("Inference completed, but the annotated output could not be persisted");
      const signed = await context.admin.storage.from("ai-results").createSignedUrl(persistedOutputPath, 900);
      persistedOutputUrl = signed.data?.signedUrl ?? null;
    }
    const hasLowConfidence = collectedRows.some((row) =>
      (typeof row.detection_confidence === "number" && row.detection_confidence < 0.8)
      || (typeof row.species_confidence === "number" && row.species_confidence < 0.8)
    );
    const completedJob = await context.admin.from("processing_jobs").update({
      job_status: "completed",
      completed_at: new Date().toISOString(),
      processing_time_ms: processingTime,
      annotated_output_path: persistedOutputPath ?? outputPath,
      annotated_output_url: sourceMediaId ? null : outputUrl,
      output_summary: result.data,
      result_persistence_status: "completed",
      persistence_error: null,
      response_metadata: {
        request_id: requestId,
        result_count: inferenceRows.length,
        species_summary: result.data.species_summary ?? {},
        low_confidence: hasLowConfidence,
        annotated_output_persisted: Boolean(persistedOutputPath),
      },
      error_code: null,
      error_message: null,
    }).eq("processing_job_id", jobId);
    if (completedJob.error) throw new Error("Inference completed, but the processing job could not be finalized");
    if (sourceMediaId) {
      const mediaFinalized = await context.admin.from("media_assets").update({
        processing_status: hasLowConfidence ? "needs_review" : "completed",
      }).eq("media_id", sourceMediaId);
      if (mediaFinalized.error) throw new Error("Inference completed, but the media processing state could not be finalized");
      const lifecycleFinalized = await context.admin.rpc("finalize_processing_lifecycle", {
        p_media: sourceMediaId,
        p_processing_job: jobId,
        p_succeeded: true,
        p_error: null,
      });
      if (lifecycleFinalized.error) {
        throw new Error(`Inference completed, but validation delivery failed: ${lifecycleFinalized.error.message}`);
      }
    }
    await audit(context, "ai_inference.complete", "processing_jobs", jobId, {
      requestId,
      capability,
      processingTimeMs: processingTime,
      resultCount: inferenceRows.length,
    });
    return json({
      ...result.data,
      request_id: requestId,
      processing_job_id: jobId,
      annotated_output_url: persistedOutputUrl,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI inference failed";
    const code = message.includes("timed out") ? "inference_timeout" : "integration_error";
    await context.admin.from("processing_jobs").update({
      job_status: "failed",
      completed_at: new Date().toISOString(),
      error_code: code,
      error_message: message,
      result_persistence_status: message.includes("persist") || message.includes("finalized") ? "failed" : "pending",
      persistence_error: message.includes("persist") || message.includes("finalized") ? message : null,
    }).eq("processing_job_id", jobId);
    if (sourceMediaId) {
      await context.admin.from("media_assets").update({ processing_status: "failed" }).eq("media_id", sourceMediaId);
      await context.admin.rpc("finalize_processing_lifecycle", {
        p_media: sourceMediaId,
        p_processing_job: jobId,
        p_succeeded: false,
        p_error: message,
      });
    }
    await audit(context, "ai_inference.fail", "processing_jobs", jobId, { requestId, code, message });
    return json({ success: false, request_id: requestId, error: { code, message } }, code === "inference_timeout" ? 504 : 502);
  }
}

Deno.serve(async (request) => {
  try {
    if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (!["GET", "POST"].includes(request.method)) return json({ error: { code: "method_not_allowed", message: "Method not allowed" } }, 405);
    const context = await callerContext(request);
    if (context instanceof Response) return context;
    const action = new URL(request.url).searchParams.get("action") ?? (request.method === "GET" ? "overview" : "");
    if (action === "process-asset") return processAssetAction(request, context);
    if (action === "infer") return inferenceAction(request, context);
    return managementAction(request, context, action);
  } catch (error) {
    console.error("MangroScan AI integration request failed", error instanceof Error ? error.message : "unknown error");
    return json({ error: { code: "integration_error", message: "The AI integration could not complete this request" } }, 500);
  }
});
