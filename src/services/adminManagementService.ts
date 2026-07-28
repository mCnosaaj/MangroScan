import { supabase } from "./supabaseClient";

export type AdminEntity =
  | "mission"
  | "ai_model"
  | "ai_model_version"
  | "drone"
  | "sensor"
  | "calibration"
  | "role"
  | "permission";

export async function manageAdminRecord(
  action: "create" | "update" | "delete",
  entity: AdminEntity,
  id: string | null,
  payload: Record<string, unknown>,
): Promise<string | null> {
  const { data, error } = await supabase.rpc("manage_admin_record", {
    p_action: action,
    p_entity: entity,
    p_id: id,
    p_payload: payload,
  });
  if (error) throw error;
  return data as string | null;
}
