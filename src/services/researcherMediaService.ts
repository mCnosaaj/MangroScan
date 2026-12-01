import type { Point } from "geojson";
import { mediaApi, normalizeStorageUrl, type MediaResource } from "../api/media";
import { operationsApi, type FlightResource, type MissionResource } from "../api/operations";
import { surveyPlanningApi } from "../api/surveyPlanning";
import { queryClient } from "../lib/queryClient";
import { queryKeys, STALE_TIME } from "../lib/queryKeys";
import type { AiCapability, AiInferenceResponse } from "./fastApiTypes";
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
    queryClient.fetchQuery({
      queryKey: queryKeys.missions.list({ per_page: 100 }),
      queryFn: () => operationsApi.listMissions({ per_page: 100 }),
      staleTime: STALE_TIME.STANDARD,
    }),
    queryClient.fetchQuery({
      queryKey: queryKeys.sites.list({ per_page: 100 }),
      queryFn: () => surveyPlanningApi.listSites({ per_page: 100 }),
      staleTime: STALE_TIME.REFERENCE,
    }),
  ]);
  const siteNames = new Map(sites.map((site) => [site.site_id, site.site_name]));
  const flightsByMission = await Promise.all(missions.map(async (mission) => ({
    mission,
    flights: await queryClient.fetchQuery({
      queryKey: queryKeys.missions.flights(mission.mission_id),
      queryFn: () => operationsApi.listFlights(mission.mission_id, { per_page: 100 }),
      staleTime: STALE_TIME.FAST,
    }),
  })));
  const groups = await Promise.all(flightsByMission.flatMap(({ mission, flights }) =>
    flights.map(async (flight) => (await mediaApi.listMedia(flight.flight_session_id, { per_page: 100 }))
      .map((media) => ({ media, flight, mission, siteName: siteNames.get(mission.site_id) ?? "Unknown site" })))));
  return groups.flat();
}

export const researcherMediaService = {
  invalidate(): Promise<void> {
    return queryClient.invalidateQueries({ queryKey: ["capturedAssets"] });
  },

  async list(): Promise<CapturedAsset[]> {
    return queryClient.fetchQuery({
      queryKey: ["capturedAssets", "all"],
      queryFn: async () => (await contexts()).map(assetFromContext),
      staleTime: STALE_TIME.FAST,
    });
  },

  async detail(mediaId: string): Promise<CapturedAssetDetail> {
    const media = await mediaApi.getMedia(mediaId);
    let previewUrl: string | null = null;
    try {
      const download = await mediaApi.getDownloadUrl(mediaId);
      previewUrl = normalizeStorageUrl(download.url);
    } catch {
      // previewUrl remains null if private download transport is unavailable
    }

    try {
      const flightDetail = await operationsApi.getFlight(media.flight_session_id);
      const missionDetail = await operationsApi.getMission(flightDetail.flight.mission_id);
      let siteName = "Survey site";
      try {
        const siteDetail = await surveyPlanningApi.getSite(missionDetail.mission.site_id);
        siteName = siteDetail.site.site_name;
      } catch {
        // fallback
      }
      const asset = assetFromContext({
        media,
        flight: flightDetail.flight,
        mission: missionDetail.mission,
        siteName,
      });
      asset.previewUrl = previewUrl;
      return { asset, jobs: [], previewUrl, services: [] };
    } catch {
      // fallback to full contexts crawl only if direct lookup fails
      const context = (await contexts()).find((item) => item.media.media_asset_id === mediaId);
      if (!context) throw new Error("The media metadata is not visible in its mission and flight context.");
      const asset = assetFromContext({ ...context, media });
      asset.previewUrl = previewUrl;
      return { asset, jobs: [], previewUrl, services: [] };
    }
  },

  async getDownloadUrl(mediaId: string): Promise<string> {
    const download = await mediaApi.getDownloadUrl(mediaId);
    return normalizeStorageUrl(download.url);
  },

  async updateQuality(mediaId: string, qualityStatus: MediaResource["quality_status"], notes?: string): Promise<void> {
    await mediaApi.updateMediaQuality(mediaId, { quality_status: qualityStatus, notes });
    await queryClient.invalidateQueries({ queryKey: ["capturedAssets"] });
  },

  async updateLocation(mediaId: string, captureLocation: Point): Promise<MediaResource> {
    const updated = await mediaApi.updateMediaLocation(mediaId, {
      capture_location: captureLocation,
      location_source: "manual",
    });
    await queryClient.invalidateQueries({ queryKey: ["capturedAssets"] });
    return updated;
  },

  async process(_input: { mediaId: string; serviceId: string; capability: AiCapability; retryOfJobId?: string }): Promise<AiInferenceResponse> {
    throw new Error("Processing-job integration is not part of the media metadata endpoint.");
  },

  subscribe(_mediaId: string, _onChange: () => void): () => void {
    return () => undefined;
  },
};
