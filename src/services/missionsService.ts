import { auditService } from "./auditService";
import { supabase } from "./supabaseClient";
import type { Mission, MissionHistory, MissionStatus } from "../types";
import { nowIso } from "../utils/date";

interface MissionRow {
  id: string;
  code: string;
  title: string;
  site_id: string;
  site_name: string;
  objective: string;
  planned_start: string;
  planned_end: string;
  actual_start: string | null;
  actual_end: string | null;
  status: MissionStatus;
  coverage_target: number;
  coverage_completed: number;
  team: string[];
  drone_id: string;
  sensor_ids: string[];
  approved_by: string;
  notes: string;
  mission_history: MissionHistoryRow[];
}

interface MissionHistoryRow {
  id: string;
  status: MissionStatus;
  changed_at: string;
  changed_by: string;
  reason: string | null;
  new_planned_date: string | null;
}

const MISSION_COLUMNS =
  "id, code, title, site_id, site_name, objective, planned_start, planned_end, actual_start, actual_end, status, coverage_target, coverage_completed, team, drone_id, sensor_ids, approved_by, notes, mission_history(id, status, changed_at, changed_by, reason, new_planned_date)";

function toHistory(row: MissionHistoryRow): MissionHistory {
  return {
    id: row.id,
    status: row.status,
    changedAt: row.changed_at,
    changedBy: row.changed_by,
    reason: row.reason ?? undefined,
    newPlannedDate: row.new_planned_date ?? undefined,
  };
}

function toMission(row: MissionRow): Mission {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    siteId: row.site_id,
    siteName: row.site_name,
    objective: row.objective,
    plannedStart: row.planned_start,
    plannedEnd: row.planned_end,
    actualStart: row.actual_start ?? undefined,
    actualEnd: row.actual_end ?? undefined,
    status: row.status,
    coverageTarget: row.coverage_target,
    coverageCompleted: row.coverage_completed,
    team: row.team,
    droneId: row.drone_id,
    sensorIds: row.sensor_ids,
    approvedBy: row.approved_by,
    notes: row.notes,
    history: (row.mission_history ?? [])
      .slice()
      .sort((a, b) => a.changed_at.localeCompare(b.changed_at))
      .map(toHistory),
  };
}

export const missionsService = {
  async list(): Promise<Mission[]> {
    const { data, error } = await supabase
      .from("missions")
      .select(MISSION_COLUMNS)
      .order("planned_start", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toMission);
  },

  async create(mission: Mission, createdBy: string | undefined, actorName: string): Promise<void> {
    const { data, error } = await supabase
      .from("missions")
      .insert({
        code: mission.code,
        title: mission.title,
        site_id: mission.siteId,
        site_name: mission.siteName,
        objective: mission.objective,
        planned_start: mission.plannedStart,
        planned_end: mission.plannedEnd,
        status: mission.status,
        coverage_target: mission.coverageTarget,
        coverage_completed: mission.coverageCompleted,
        team: mission.team,
        drone_id: mission.droneId,
        sensor_ids: mission.sensorIds,
        approved_by: mission.approvedBy,
        notes: mission.notes,
        created_by: createdBy ?? null,
      })
      .select("id")
      .single();
    if (error) throw error;

    const firstHistory = mission.history[0];
    if (firstHistory) {
      await supabase.from("mission_history").insert({
        mission_id: data.id,
        status: firstHistory.status,
        changed_at: firstHistory.changedAt,
        changed_by: firstHistory.changedBy,
        reason: firstHistory.reason ?? null,
        new_planned_date: firstHistory.newPlannedDate ?? null,
      });
    }
    await auditService.log("missions", "create", mission.code, actorName, "Created mission");
  },

  async update(mission: Mission, actorName: string): Promise<void> {
    const { error } = await supabase
      .from("missions")
      .update({
        title: mission.title,
        site_id: mission.siteId,
        site_name: mission.siteName,
        objective: mission.objective,
        planned_start: mission.plannedStart,
        planned_end: mission.plannedEnd,
        status: mission.status,
        coverage_target: mission.coverageTarget,
        coverage_completed: mission.coverageCompleted,
        team: mission.team,
        drone_id: mission.droneId,
        sensor_ids: mission.sensorIds,
        approved_by: mission.approvedBy,
        notes: mission.notes,
      })
      .eq("id", mission.id);
    if (error) throw error;
    await auditService.log("missions", "update", mission.code, actorName, "Updated mission");
  },

  async remove(id: string, code: string, actorName: string): Promise<void> {
    const { error } = await supabase.from("missions").delete().eq("id", id);
    if (error) throw error;
    await auditService.log("missions", "delete", code, actorName, "Deleted mission");
  },

  async transition(
    id: string,
    status: MissionStatus,
    reason: string,
    changedBy: string,
    newDate?: string,
  ): Promise<void> {
    const update: Record<string, unknown> = { status };
    if (newDate) {
      const { data: current, error: fetchError } = await supabase
        .from("missions")
        .select("planned_start")
        .eq("id", id)
        .single();
      if (fetchError) throw fetchError;
      const time = current.planned_start.split("T")[1] || "07:00";
      update.planned_start = `${newDate}T${time}`;
    }
    const { error: updateError } = await supabase.from("missions").update(update).eq("id", id);
    if (updateError) throw updateError;

    const { error: historyError } = await supabase.from("mission_history").insert({
      mission_id: id,
      status,
      changed_at: nowIso(),
      changed_by: changedBy,
      reason: reason || null,
      new_planned_date: newDate ?? null,
    });
    if (historyError) throw historyError;
    await auditService.log("missions", "status_change", id, changedBy, `Status changed to ${status}`);
  },
};
