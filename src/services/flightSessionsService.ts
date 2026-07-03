import { auditService } from "./auditService";
import { supabase } from "./supabaseClient";
import type { Actor } from "./crudService";
import type { Checklist, FlightSession } from "../types";

interface FlightSessionRow {
  id: string;
  code: string;
  mission_code: string;
  drone_id: string;
  pilot: string;
  takeoff: string;
  landing: string;
  planned_altitude: number;
  average_altitude: number;
  started_at: string;
  ended_at: string | null;
  duration_minutes: number;
  status: FlightSession["status"];
  quality_status: FlightSession["qualityStatus"];
  waypoints: number;
  environment: string;
  notes: string;
  checklist_passed: boolean;
  created_by: string | null;
}

interface ChecklistRow {
  id: string;
  flight_id: string;
  flight_code: string;
  type: Checklist["type"];
  battery_ok: boolean;
  weather_ok: boolean;
  gps_ok: boolean;
  camera_ok: boolean;
  depth_sensor_ok: boolean;
  storage_ok: boolean;
  overall_status: Checklist["overallStatus"];
  remarks: string;
  checked_by: string;
  resolution_notes: string | null;
}

const FLIGHT_COLUMNS =
  "id, code, mission_code, drone_id, pilot, takeoff, landing, planned_altitude, average_altitude, started_at, ended_at, duration_minutes, status, quality_status, waypoints, environment, notes, checklist_passed, created_by";
const CHECKLIST_COLUMNS =
  "id, flight_id, flight_code, type, battery_ok, weather_ok, gps_ok, camera_ok, depth_sensor_ok, storage_ok, overall_status, remarks, checked_by, resolution_notes";

function toFlightSession(row: FlightSessionRow): FlightSession {
  return {
    id: row.id,
    code: row.code,
    missionCode: row.mission_code,
    droneId: row.drone_id,
    pilot: row.pilot,
    takeoff: row.takeoff,
    landing: row.landing,
    plannedAltitude: row.planned_altitude,
    averageAltitude: row.average_altitude,
    startedAt: row.started_at,
    endedAt: row.ended_at ?? undefined,
    durationMinutes: row.duration_minutes,
    status: row.status,
    qualityStatus: row.quality_status,
    waypoints: row.waypoints,
    environment: row.environment,
    notes: row.notes,
    checklistPassed: row.checklist_passed,
    createdBy: row.created_by ?? undefined,
  };
}

function toChecklist(row: ChecklistRow): Checklist {
  return {
    id: row.id,
    flightId: row.flight_id,
    flightCode: row.flight_code,
    type: row.type,
    batteryOk: row.battery_ok,
    weatherOk: row.weather_ok,
    gpsOk: row.gps_ok,
    cameraOk: row.camera_ok,
    depthSensorOk: row.depth_sensor_ok,
    storageOk: row.storage_ok,
    overallStatus: row.overall_status,
    remarks: row.remarks,
    checkedBy: row.checked_by,
    resolutionNotes: row.resolution_notes ?? undefined,
  };
}

export const flightSessionsService = {
  async list(): Promise<FlightSession[]> {
    const { data, error } = await supabase.from("flight_sessions").select(FLIGHT_COLUMNS).order("started_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toFlightSession);
  },

  async create(entity: FlightSession, actor: Actor): Promise<void> {
    const { error } = await supabase.from("flight_sessions").insert({
      code: entity.code,
      mission_code: entity.missionCode,
      drone_id: entity.droneId,
      pilot: entity.pilot,
      takeoff: entity.takeoff,
      landing: entity.landing,
      planned_altitude: entity.plannedAltitude,
      average_altitude: entity.averageAltitude,
      started_at: entity.startedAt,
      duration_minutes: entity.durationMinutes,
      status: entity.status,
      quality_status: entity.qualityStatus,
      waypoints: entity.waypoints,
      environment: entity.environment,
      notes: entity.notes,
      checklist_passed: entity.checklistPassed,
      created_by: actor.id ?? null,
    });
    if (error) throw error;
    await auditService.log("flight_sessions", "create", entity.code, actor.name, "Created flight session");
  },

  async listChecklists(): Promise<Checklist[]> {
    const { data, error } = await supabase.from("checklists").select(CHECKLIST_COLUMNS);
    if (error) throw error;
    return (data ?? []).map(toChecklist);
  },

  async resolveChecklistIssue(checklistId: string, notes: string, actor: Actor): Promise<void> {
    const { error } = await supabase.from("checklists").update({ resolution_notes: notes }).eq("id", checklistId);
    if (error) throw error;
    await auditService.log("checklists", "update", checklistId, actor.name, "Recorded issue resolution");
  },
};
