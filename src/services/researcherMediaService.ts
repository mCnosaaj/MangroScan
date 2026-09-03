import { mediaApi, type MediaResource } from "../api/media";
import { operationsApi, type FlightResource, type MissionResource } from "../api/operations";
import { surveyPlanningApi } from "../api/surveyPlanning";
import type { AiCapability, AiInferenceResponse } from "./fastApiTypes";
import { createInferenceRequestId, runAiInferenceForMedia } from "./aiInferenceService";
import type { CapturedAsset, CapturedAssetDetail, MediaProcessingStatus } from "./researcherMediaTypes";

interface MediaContext {
  media: MediaResource;
  flight: FlightResource;
  mission: MissionResource;
  siteName: string;
}

function processingStatus(status: MediaResource["processing_status"]): MediaProcessingStatus {
  if (status === "pending") return "ready_for_processing";
  if (status === "queued") return "queued";
  if (status === "processing") return "processing";
  return status;
}

function assetFromContext(context: MediaContext): CapturedAsset {
  const { media, flight, mission } = context;
  return {
    id: media.media_asset_id,
    flightId: media.flight_session_id,
    missionId: mission.mission_id,
    missionCode: mission.mission_code,
    missionTitle: mission.mission_title,
    siteId: mission.site_id,
    siteName: context.siteName,
    flightCode: flight.flight_code,
    flightReviewStatus: "not_exposed",
    fileName: media.file_name,
    storagePath: "",
    mimeType: media.mime_type,
    mediaType: media.file_type,
    fileSizeBytes: media.file_size_bytes,
    checksum: media.checksum_sha256 ?? null,
    capturedAt: media.captured_at ?? null,
    uploadedAt: media.created_at ?? "",
    uploaderId: media.uploaded_by_user_id ?? null,
    uploaderName: media.uploaded_by_user_id ?? "Authenticated uploader",
    uploadStatus: "uploaded",
    processingStatus: processingStatus(media.processing_status),
    readinessBlockCode: null,
    readinessBlockMessage: null,
    readinessDetails: {},
    qualityStatus: media.quality_status,
    qualityScore: media.quality_score ?? null,
    altitudeM: typeof media.metadata?.altitude_m === "number" ? media.metadata.altitude_m : null,
    captureLocation: media.capture_location ?? null,
    metadata: media.metadata ?? {},
    previewUrl: null,
  };
}

async function contexts(): Promise<MediaContext[]> {
  const [missions, sites] = await Promise.all([
    operationsApi.listMissions({ per_page: 100 }),
    surveyPlanningApi.listSites({ per_page: 100 }),
  ]);
  const siteNames = new Map(sites.map((site) => [site.site_id, site.site_name]));
  const flightsByMission = await Promise.all(missions.map(async (mission) => ({
    mission,
    flights: await operationsApi.listFlights(mission.mission_id, { per_page: 100 }),
  })));
  const groups = await Promise.all(flightsByMission.flatMap(({ mission, flights }) =>
    flights.map(async (flight) => (await mediaApi.listMedia(flight.flight_session_id, { per_page: 100 }))
      .map((media) => ({ media, flight, mission, siteName: siteNames.get(mission.site_id) ?? "Unknown site" })))));
  return groups.flat();
}

export const researcherMediaService = {
  async list(): Promise<CapturedAsset[]> {
    return (await contexts()).map(assetFromContext);
  },

  async detail(mediaId: string): Promise<CapturedAssetDetail> {
    const media = await mediaApi.getMedia(mediaId);
    const context = (await contexts()).find((item) => item.media.media_asset_id === mediaId);
    if (!context) throw new Error("The media metadata is not visible in its mission and flight context.");
    return { asset: assetFromContext({ ...context, media }), jobs: [], previewUrl: null, services: [] };
  },

  async updateQuality(mediaId: string, qualityStatus: MediaResource["quality_status"], notes?: string): Promise<void> {
    await mediaApi.updateMediaQuality(mediaId, { quality_status: qualityStatus, notes });
  },

  async process(input: { mediaId: string; serviceId: string; capability: AiCapability; retryOfJobId?: string }): Promise<AiInferenceResponse> {
    const context = (await contexts()).find((item) => item.media.media_asset_id === input.mediaId);
    if (!context) throw new Error("The media metadata is not visible in its mission and flight context.");
    return runAiInferenceForMedia({ serviceId: input.serviceId, missionId: context.mission.mission_id, flightSessionId: context.flight.flight_session_id, sourceMediaId: input.mediaId, capability: input.capability, mediaType: context.media.file_type }, createInferenceRequestId());
  },

  subscribe(_mediaId: string, _onChange: () => void): () => void {
    return () => undefined;
  },
};
