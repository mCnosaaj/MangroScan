import { mediaApi } from "../api/media";

export interface AiSourceMediaOption {
  id: string;
  fileName: string;
  mimeType: string | null;
  qualityStatus: string;
}

export const aiSourceMediaRepository = {
  async listForFlight(flightSessionId: string): Promise<AiSourceMediaOption[]> {
    const data = await mediaApi.listMedia(flightSessionId, { per_page: 100 });
    return data.map((row) => ({
      id: row.media_asset_id,
      fileName: row.file_name,
      mimeType: row.mime_type,
      qualityStatus: row.quality_status,
    }));
  },
};
