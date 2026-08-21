export type AdminEntity = "mission" | "ai_model" | "ai_model_version" | "drone" | "sensor" | "calibration" | "role" | "permission";

export async function manageAdminRecord(
  _action: "create" | "update" | "delete",
  _entity: AdminEntity,
  _id: string | null,
  _payload: Record<string, unknown>,
): Promise<string | null> {
  throw new Error("Under Construction: this legacy administrator mutation has no Laravel endpoint.");
}
