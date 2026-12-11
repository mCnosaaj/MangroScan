import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import ts from "typescript";
import { summarizeInference, capabilityGuidance, inferenceResultRows } from "../src/services/aiResponseMappers.ts";
import {
  fastApiErrorDetails,
  fetchFastApi,
  resolveFastApiOutputUrl,
} from "../supabase/functions/_shared/fastApiTransport.ts";

const read = (path) => readFileSync(path, "utf8");
const edge = read("supabase/functions/mangroscan-ai/index.ts");
const transport = read("supabase/functions/_shared/fastApiTransport.ts");
const migration = read("supabase/migrations/20260728000100_fastapi_service_integration.sql");
const client = read("src/services/fastApiClient.ts");
const inference = read("src/services/aiInferenceService.ts");
const mappers = read("src/services/aiResponseMappers.ts");
const management = read("src/pages/admin/AIServiceManagementPage.tsx");
const panel = read("src/components/ai/AIInferencePanel.tsx");

const edgeSyntax = ts.transpileModule(edge, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  reportDiagnostics: true,
});
assert.deepEqual(
  (edgeSyntax.diagnostics ?? []).filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error),
  [],
  "The mangroscan-ai Edge Function must parse as TypeScript",
);
const transportSyntax = ts.transpileModule(transport, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  reportDiagnostics: true,
});
assert.deepEqual(
  (transportSyntax.diagnostics ?? []).filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error),
  [],
  "The FastAPI transport must parse as TypeScript",
);

for (const path of [
  "src/services/fastApiTypes.ts",
  "src/services/fastApiClient.ts",
  "src/services/aiServiceRepository.ts",
  "src/services/aiSourceMediaRepository.ts",
  "src/services/aiInferenceService.ts",
  "src/services/aiResponseMappers.ts",
  "supabase/functions/_shared/fastApiTransport.ts",
  "supabase/functions/mangroscan-ai/index.ts",
  "supabase/migrations/20260728000100_fastapi_service_integration.sql",
]) assert.ok(existsSync(path), `${path} must exist`);

assert.match(edge, /"\/api\/v1\/detection\/image"/);
assert.match(edge, /"\/api\/v1\/classification\/video"/);
assert.match(edge, /"\/api\/v1\/analyze\/image"/);
assert.doesNotMatch(edge, /\/predict\/(image|video)/);
assert.match(transport, /"X-API-Key": apiKey/);
assert.match(transport, /"X-Request-ID": options\.requestId/);
assert.match(edge, /MANGROSCAN_AI_CREDENTIAL_ENCRYPTION_KEY/);
assert.match(edge, /AES-GCM/);
assert.match(edge, /credentialState: "Configured"/);
assert.match(edge, /allowedMedia/);
assert.match(edge, /maxUploadBytes/);
assert.match(edge, /createSignedUrl\(String\(asset\.storage_path\), 900\)/);
assert.match(edge, /signed_storage_url/);
assert.match(edge, /"\/api\/v1\/source"/);
assert.match(edge, /Private-network AI service URLs are disabled/);
assert.match(edge, /Staging and production AI services must use HTTPS/);
assert.doesNotMatch(client, /MANGROSCAN_AI_API_KEY|VITE_[A-Z_]*AI_API_KEY/);
assert.doesNotMatch(inference, /X-API-Key/);

assert.match(edge, /requirePermission\(context, "ai_services\.manage"\)/);
assert.match(edge, /action === "update"/);
assert.match(edge, /ai_service\.update/);
assert.match(edge, /requirePermission\(context, "processing_jobs\.create"\)/);
assert.match(edge, /review_status !== "approved"/);
assert.match(edge, /sourceAccess\.data\.flight_session_id !== flightId/);
assert.match(edge, /\.from\("processing_jobs"\)\.insert/);
assert.match(edge, /job_status: "running"/);
assert.match(edge, /job_status: "completed"/);
assert.match(edge, /job_status: "failed"/);
assert.match(edge, /\.from\("model_runs"\)\.insert/);
assert.match(edge, /\.from\("ai_inference_results"\)\.insert/);
assert.match(edge, /resolveFastApiOutputUrl/);
assert.match(edge, /fastApiErrorDetails/);

assert.match(migration, /create table if not exists public\.ai_services/);
assert.match(migration, /create table if not exists public\.ai_service_capabilities/);
assert.match(migration, /create table if not exists public\.ai_inference_results/);
assert.match(migration, /processing_jobs_request_id_key/);
assert.match(migration, /ai_services\.manage/);
assert.match(migration, /organization_id=public\.current_user_organization_id\(\)/);

assert.match(management, /Register MangroScan FastAPI service/);
assert.match(management, /rotateCredential/);
assert.match(management, /synchronize/);
assert.match(management, /credentialState/);
assert.match(mappers, /Direct classification expects one isolated/);
assert.match(panel, /request_id/);
assert.match(panel, /processing_job_id/);
assert.match(panel, /Inference records/);
assert.match(panel, /Detection confidence/);

const image = summarizeInference({
  success: true,
  request_id: "request-image",
  processing_job_id: "job-image",
  processing_time_ms: 42,
  tree_count: 2,
  detections: [
    { id: 1, bbox: { x1: 1, y1: 2, x2: 3, y2: 4 }, confidence: 0.9, species: { name: "Rhizophora apiculata", confidence: 0.8 } },
    { id: 2, bbox: { x1: 5, y1: 6, x2: 7, y2: 8 }, confidence: 0.7, species: { name: "Avicennia marina", confidence: 0.75 } },
  ],
  species_summary: { "Rhizophora apiculata": 1, "Avicennia marina": 1 },
  annotated_output_url: "https://ai.example.test/outputs/images/result.jpg",
});
assert.deepEqual(image, {
  treeCount: 2,
  speciesSummary: { "Rhizophora apiculata": 1, "Avicennia marina": 1 },
  resultCount: 2,
  annotatedOutputUrl: "https://ai.example.test/outputs/images/result.jpg",
});
assert.deepEqual(inferenceResultRows({
  success: true,
  request_id: "request-image",
  processing_job_id: "job-image",
  processing_time_ms: 42,
  detections: [
    { id: 1, bbox: { x1: 1, y1: 2, x2: 3, y2: 4 }, confidence: 0.9, species: { name: "Rhizophora apiculata", confidence: 0.8 } },
  ],
}), [{
  key: "image-1",
  frameNumber: null,
  detectionId: 1,
  boundingBox: { x1: 1, y1: 2, x2: 3, y2: 4 },
  detectionConfidence: 0.9,
  speciesName: "Rhizophora apiculata",
  speciesConfidence: 0.8,
}]);

const classification = summarizeInference({
  success: true,
  request_id: "request-classification",
  processing_job_id: "job-classification",
  processing_time_ms: 12,
  prediction: { species: "Sonneratia alba", confidence: 0.88 },
});
assert.equal(classification.resultCount, 1);
assert.deepEqual(classification.speciesSummary, { "Sonneratia alba": 1 });
assert.equal(inferenceResultRows({
  success: true,
  request_id: "request-classification",
  processing_job_id: "job-classification",
  processing_time_ms: 12,
  prediction: { species: "Sonneratia alba", confidence: 0.88 },
})[0]?.speciesConfidence, 0.88);
assert.match(capabilityGuidance("classification.image"), /isolated or tightly cropped tree/);
assert.match(capabilityGuidance("analysis.video"), /estimates unique trees across frames/);

let observedRequest;
const mockFastApi = createServer((request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    observedRequest = {
      url: request.url,
      apiKey: request.headers["x-api-key"],
      requestId: request.headers["x-request-id"],
      contentType: request.headers["content-type"],
      body: Buffer.concat(chunks).toString("utf8"),
    };
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({
      success: true,
      request_id: "mock-job-1",
      processing_time_ms: 7,
      tree_count: 0,
      detections: [],
      annotated_image: "/outputs/images/mock.jpg",
    }));
  });
});
mockFastApi.listen(0, "127.0.0.1");
await once(mockFastApi, "listening");
try {
  const address = mockFastApi.address();
  assert.ok(address && typeof address === "object");
  const form = new FormData();
  form.append("file", new Blob(["mock-image"], { type: "image/png" }), "scene.png");
  const mocked = await fetchFastApi(
    `http://127.0.0.1:${address.port}`,
    "/api/v1/analyze/image",
    "server-only-test-key",
    { method: "POST", body: form, requestId: "mock-job-1", timeoutMs: 5_000 },
  );
  assert.equal(mocked.response.status, 200);
  assert.equal(mocked.data.request_id, "mock-job-1");
  assert.equal(observedRequest?.url, "/api/v1/analyze/image");
  assert.equal(observedRequest?.apiKey, "server-only-test-key");
  assert.equal(observedRequest?.requestId, "mock-job-1");
  assert.match(observedRequest?.contentType ?? "", /^multipart\/form-data; boundary=/);
  assert.match(observedRequest?.body ?? "", /name="file"; filename="scene\.png"/);
} finally {
  const closed = once(mockFastApi, "close");
  mockFastApi.close();
  await closed;
}

assert.equal(
  resolveFastApiOutputUrl("https://ai.example.test", "/outputs/images/result.jpg"),
  "https://ai.example.test/outputs/images/result.jpg",
);
assert.equal(resolveFastApiOutputUrl("https://ai.example.test", "https://evil.example/result.jpg"), null);
assert.deepEqual(
  fastApiErrorDetails(415, {
    success: false,
    request_id: "mock-error-1",
    error: { code: "unsupported_media", message: "Raw backend message" },
  }, "fallback-id"),
  {
    code: "unsupported_media",
    message: "The selected media format is unsupported.",
    requestId: "mock-error-1",
  },
);

const forbiddenReferences = [
  "src/services/detectionService.ts",
  "src/services/classificationService.ts",
  "src/services/aiService.ts",
  "supabase/functions/roboflow-detect/index.ts",
  "supabase/functions/plantnet-classify/index.ts",
  "src/pages/admin/AIManagementPage.tsx",
  "src/pages/admin/AIModelFamilyPage.tsx",
  "src/components/visualizations/ModelFamilyHealthCard.tsx",
  "src/services/aiManagementService.ts",
  "src/services/modelWorkflowService.ts",
];
for (const path of forbiddenReferences) assert.equal(existsSync(path), false, `${path} must be removed`);

console.log(JSON.stringify({
  status: "pass",
  checks: [
    "versioned FastAPI endpoints only",
    "API key remains in the trusted Edge Function",
    "request IDs are forwarded and persisted",
    "service registration, health, synchronization, rotation, and masking exist",
    "role and organization enforcement exists",
    "job state transitions and result persistence exist",
    "image and classification response mapping works",
    "legacy provider clients and functions are removed",
  ],
}, null, 2));
