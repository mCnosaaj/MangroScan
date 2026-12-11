import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import ts from "typescript";
import {
  activeJob,
  capabilityChoices,
  humanFileSize,
  mediaKind,
  processingBlockReason,
} from "../src/services/researcherMediaTypes.ts";

const read = (path) => readFileSync(path, "utf8");
const edge = read("supabase/functions/mangroscan-ai/index.ts");
const migration = read("supabase/migrations/20260729000100_researcher_media_processing.sql");
const researcherOnlyMigration = read("supabase/migrations/20260729000200_researcher_only_media_processing.sql");
const captureLocationMigration = read("supabase/migrations/20260729001100_mobile_media_capture_location.sql");
const page = read("src/pages/workflow/ResearcherCapturedAssetsPage.tsx");
const service = read("src/services/researcherMediaService.ts");
const mediaTypes = read("src/services/researcherMediaTypes.ts");
const routes = read("src/routes/AppRoutes.tsx");
const navigation = read("src/config/navigation.ts");
const authz = read("src/lib/authz.ts");
const client = read("src/services/fastApiClient.ts");

for (const path of [
  "src/pages/workflow/ResearcherCapturedAssetsPage.tsx",
  "src/services/researcherMediaService.ts",
  "src/services/researcherMediaTypes.ts",
  "docs/RESEARCHER_MEDIA_PROCESSING.md",
  "supabase/migrations/20260729000100_researcher_media_processing.sql",
]) assert.equal(existsSync(path), true, `${path} must exist`);

for (const [name, source] of [["Edge Function", edge], ["researcher media page", page], ["researcher media service", service]]) {
  const syntax = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
    reportDiagnostics: true,
  });
  assert.deepEqual(
    (syntax.diagnostics ?? []).filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error),
    [],
    `${name} must parse as TypeScript`,
  );
}

assert.equal(mediaKind("image/webp", "field-object"), "image");
assert.equal(mediaKind("video/webm", "field-object"), "video");
assert.equal(mediaKind(null, "canopy.TIFF"), "image");
assert.equal(mediaKind(null, "flight.MOV"), "video");
assert.equal(mediaKind("application/pdf", "notes.pdf"), null);
assert.equal(humanFileSize(1_048_576), "1.00 MB");

const serviceContract = {
  id: "service-1",
  name: "MangroScan AI",
  baseUrl: "https://ai.example.test",
  authenticationType: "X-API-Key",
  environment: "development",
  enabled: true,
  credentialState: "Configured",
  healthStatus: "online",
  version: "1.0",
  uptimeSeconds: 100,
  modelsLoaded: { tree_detector: true, species_classifier: true },
  lastHealthCheckAt: null,
  lastHealthSuccessAt: null,
  lastHealthFailureAt: null,
  lastHealthError: null,
  lastModelSyncAt: null,
  createdAt: "2026-07-29T00:00:00Z",
  updatedAt: "2026-07-29T00:00:00Z",
  capabilities: [
    { code: "analysis.video", endpoint: "/api/v1/analyze/video", enabled: true, discoveredAt: "2026-07-29T00:00:00Z" },
    { code: "detection.video", endpoint: "/api/v1/detection/video", enabled: true, discoveredAt: "2026-07-29T00:00:00Z" },
    { code: "classification.video", endpoint: "/api/v1/classification/video", enabled: true, discoveredAt: "2026-07-29T00:00:00Z" },
  ],
};
const choices = capabilityChoices({ mimeType: "video/mp4", fileName: "flight.mp4" }, serviceContract);
assert.equal(choices[0].code, "analysis.video");
assert.equal(choices[0].recommended, true);
assert.equal(choices[0].available, true);
assert.match(choices[1].description, /unique trees in the video/);
assert.equal(choices[2].code, "classification.video");

const asset = {
  id: "media-1",
  flightId: "flight-1",
  missionId: "mission-1",
  missionCode: "M-1",
  missionTitle: "Mission",
  siteId: "site-1",
  siteName: "Site",
  flightCode: "F-1",
  flightReviewStatus: "approved",
  fileName: "flight.mp4",
  storagePath: "org/mission/flight/user/local/flight.mp4",
  mimeType: "video/mp4",
  mediaType: "video",
  fileSizeBytes: 100,
  checksum: null,
  capturedAt: null,
  uploadedAt: "2026-07-29T00:00:00Z",
  uploaderId: "user-1",
  uploaderName: "Operator",
  uploadStatus: "uploaded",
  processingStatus: "ready_for_processing",
  qualityStatus: "unreviewed",
  qualityScore: null,
  altitudeM: null,
  metadata: {},
};
assert.equal(processingBlockReason(asset, [], choices[0]), null);
assert.match(processingBlockReason({ ...asset, flightReviewStatus: "pending_approval" }, [], choices[0]), /approved/);
const runningJob = {
  id: "job-1",
  serviceId: "service-1",
  requestId: "request-1",
  capability: "analysis.video",
  status: "running",
  attemptNumber: 1,
  retryOfJobId: null,
  resultPersistenceStatus: "pending",
  persistenceError: null,
  processingTimeMs: null,
  annotatedOutputPath: null,
  annotatedOutputUrl: null,
  errorCode: null,
  errorMessage: null,
  createdAt: "2026-07-29T00:00:00Z",
  startedAt: "2026-07-29T00:00:01Z",
  completedAt: null,
  outputSummary: {},
  results: [],
  modelRuns: [],
};
assert.equal(activeJob([runningJob])?.id, "job-1");
assert.match(processingBlockReason(asset, [runningJob], choices[0]), /active processing job/);

assert.match(migration, /'media_assets\.read'/);
assert.match(migration, /'media_assets\.process'/);
assert.match(migration, /\('researcher', 'media_assets\.process'\)/);
assert.doesNotMatch(migration, /\('environmental_specialist', 'media_assets\.process'\)/);
assert.match(researcherOnlyMigration, /r\.code='environmental_specialist'/);
assert.match(researcherOnlyMigration, /p\.code='processing_jobs\.create'/);
assert.match(migration, /processing_jobs_one_active_per_media/);
assert.match(migration, /job_status in\('queued', 'uploading', 'running'\)/);
assert.match(migration, /retry_of_job_id/);
assert.match(migration, /result_persistence_status/);
assert.match(migration, /insert into storage\.buckets[\s\S]*'ai-results'[\s\S]*false/);
assert.match(migration, /can_access_media_asset/);
assert.match(migration, /organization_id=public\.current_user_organization_id\(\)/);
assert.match(migration, /public\.can_view_mission/);

assert.match(edge, /processAssetAction/);
assert.match(edge, /requirePermission\(context, "media_assets\.process"\)/);
assert.match(edge, /capture_location/);
assert.match(edge, /tree_location: capturePoint/);
assert.match(edge, /\.storage\.from\("media-assets"\)[\s\S]*\.createSignedUrl/);
assert.match(edge, /retryOfJobId: retryOfJobId \|\| null/);
assert.match(edge, /sourceDelivery[\s\S]*sourceDelivery\.retryOfJobId \|\| null/);
assert.match(edge, /delivery: sourceDelivery \? "signed_storage_url" : "multipart_upload"/);
assert.match(edge, /job_status: "queued"/);
assert.match(edge, /processing_status: "processing"/);
assert.match(edge, /\.from\("tree_observations"\)/);
assert.match(edge, /\.from\("species_classification_results"\)/);
assert.match(edge, /\.storage\.from\("ai-results"\)\.upload/);
assert.match(edge, /retry_of_job_id/);
assert.match(edge, /job_already_active/);
assert.match(edge, /action === "process-asset"/);
assert.doesNotMatch(client, /X-API-Key|MANGROSCAN_AI_API_KEY/);
assert.match(captureLocationMigration, /v_capture_location:=st_setsrid\(st_makepoint/);
assert.match(captureLocationMigration, /capture_location=coalesce\(excluded\.capture_location/);
assert.match(captureLocationMigration, /observation\.tree_location is null/);

assert.match(service, /\.from\("media_assets"\)/);
assert.match(service, /\.createSignedUrls/);
assert.match(service, /\.createSignedUrl/);
assert.match(service, /callAiEdgeJson<AiInferenceResponse>\("process-asset"/);
assert.match(service, /postgres_changes/);
assert.match(page, /Captured Assets/);
assert.match(page, /Mission/);
assert.match(page, /Uploader/);
assert.match(mediaTypes, /Species Classification/);
assert.match(mediaTypes, /isolated tree/);
assert.match(page, /Detections across processed frames/);
assert.match(page, /Retry failed job/);
assert.match(page, /Open confidence review/);
assert.match(page, /Request ID/);
assert.match(routes, /\/research\/captured-assets\/:mediaId/);
assert.match(navigation, /research-captured-assets/);
assert.match(authz, /"media_assets\.read", "media_assets\.process"/);

console.log(JSON.stringify({
  status: "pass",
  checks: [
    "real mobile media source and private signed previews",
    "mission-scoped researcher authorization",
    "image/video capability and endpoint resolution",
    "queued durable jobs and duplicate-active protection",
    "model-run, domain-result, flat-result, and annotated-output persistence",
    "history, retry, request ID, video caveat, and confidence-review handoff",
  ],
}, null, 2));
