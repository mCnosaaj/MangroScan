import { supabase } from "./supabaseClient";

export interface AiSourceMediaOption {
  id: string;
  fileName: string;
  mimeType: string | null;
  qualityStatus: string;
}

export const aiSourceMediaRepository = {
  async listForFlight(flightSessionId: string): Promise<AiSourceMediaOption[]> {
    const { data, error } = await supabase
      .from("media_assets")
      .select("media_id,file_name,mime_type,quality_status")
      .eq("flight_session_id", flightSessionId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row) => ({
      id: row.media_id,
      fileName: row.file_name,
      mimeType: row.mime_type,
      qualityStatus: row.quality_status,
    }));
  },
};
