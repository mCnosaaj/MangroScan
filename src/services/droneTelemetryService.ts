import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import type { DroneTelemetry } from "../types";
import { supabase } from "./supabaseClient";

interface DroneTelemetryRow {
  drone_id: string;
  link_status: DroneTelemetry["linkStatus"];
  rtk_status: DroneTelemetry["rtkStatus"];
  battery: number;
  signal_strength: number | null;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  speed: number | null;
  heading: number | null;
  last_seen_at: string;
}

const COLUMNS =
  "drone_id, link_status, rtk_status, battery, signal_strength, latitude, longitude, altitude, speed, heading, last_seen_at";

function optionalNumber(value: number | null): number | undefined {
  return value ?? undefined;
}

function toEntity(row: DroneTelemetryRow): DroneTelemetry {
  return {
    droneId: row.drone_id,
    linkStatus: row.link_status,
    rtkStatus: row.rtk_status,
    battery: row.battery,
    signalStrength: optionalNumber(row.signal_strength),
    latitude: optionalNumber(row.latitude),
    longitude: optionalNumber(row.longitude),
    altitude: optionalNumber(row.altitude),
    speed: optionalNumber(row.speed),
    heading: optionalNumber(row.heading),
    lastSeenAt: row.last_seen_at,
  };
}

function isTelemetryRow(value: unknown): value is DroneTelemetryRow {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<DroneTelemetryRow>;
  return (
    typeof row.drone_id === "string" &&
    (row.link_status === "online" || row.link_status === "offline") &&
    ["fixed", "float", "single", "unavailable"].includes(row.rtk_status ?? "") &&
    typeof row.battery === "number" &&
    typeof row.last_seen_at === "string"
  );
}

export const droneTelemetryService = {
  async list(): Promise<DroneTelemetry[]> {
    const { data, error } = await supabase
      .from("drone_telemetry")
      .select(COLUMNS)
      .order("last_seen_at", { ascending: false });

    if (error) throw error;
    return (data as DroneTelemetryRow[]).map(toEntity);
  },

  subscribe(
    onUpsert: (telemetry: DroneTelemetry) => void,
    onDelete: (droneId: string) => void,
  ): () => void {
    const channel = supabase
      .channel("drone-telemetry-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "drone_telemetry" },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          if (payload.eventType === "DELETE") {
            const droneId = payload.old.drone_id;
            if (typeof droneId === "string") onDelete(droneId);
            return;
          }

          if (isTelemetryRow(payload.new)) onUpsert(toEntity(payload.new));
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  },
};
