import { supabase } from "./supabaseClient";

export type ApprovalEntityType = "mission" | "flight";
export type ApprovalDecision = "approved" | "rejected" | "changes_requested";

export interface ApprovalQueueItem {
  entity_type: ApprovalEntityType;
  entity_id: string;
  code: string;
  title: string;
  objective: string;
  status: string;
  revision: number;
  submitted_at: string;
  submitter: string;
  site_name: string;
  planned_start: string;
  planned_end: string;
  pilot?: string;
  drone?: string;
}

export interface ValidationQueueItem {
  validation_session_id: string;
  validation_state: string;
  revision: number;
  assigned_to: string | null;
  mission_id: string;
  mission_code: string;
  flight_session_id: string;
  flight_code: string;
  media_id: string;
  file_name: string;
  storage_path: string;
  processing_job_id: string;
  capability: string;
  tree_count: number;
  species_summary: Record<string, number>;
  processing_time_ms: number | null;
  processed_at: string;
  annotated_output_path: string | null;
  low_confidence_count: number;
}

export interface OperationalDashboard {
  generated_at: string;
  metrics: {
    pending_mission_approvals: number;
    pending_flight_approvals: number;
    approved_upcoming_flights: number;
    downloadable_flights: number;
    flights_in_progress: number;
    completed_flights: number;
    uploaded_assets: number;
    assets_ready_for_processing: number;
    results_awaiting_validation: number;
    recently_validated: number;
  };
  mission_approvals: ApprovalQueueItem[];
  flight_approvals: ApprovalQueueItem[];
  validation_queue: ValidationQueueItem[];
  recent_validations: Array<Record<string, unknown>>;
}

export interface ApprovalDetail {
  entity_type: ApprovalEntityType;
  entity: Record<string, unknown>;
  mission?: Record<string, unknown>;
  site: Record<string, unknown>;
  submitter?: Record<string, unknown>;
  pilot?: Record<string, unknown>;
  drone?: Record<string, unknown>;
  team?: Record<string, unknown>[];
  drones?: Record<string, unknown>[];
  sensors: Record<string, unknown>[];
  batteries: Record<string, unknown>[];
  flights?: Record<string, unknown>[];
  waypoints?: Record<string, unknown>[];
  history: Record<string, unknown>[];
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export const operationalLifecycleService = {
  dashboard: () => rpc<OperationalDashboard>("get_operational_lifecycle_dashboard"),
  approvalDetail: (entityType: ApprovalEntityType, entityId: string) =>
    rpc<ApprovalDetail>("get_approval_work_item", {
      p_entity_type: entityType,
      p_entity: entityId,
    }),
  submitMission: (missionId: string, revision: number) =>
    rpc<Record<string, unknown>>("submit_mission_for_approval", {
      p_mission: missionId,
      p_expected_revision: revision,
    }),
  reviewMission: (missionId: string, decision: ApprovalDecision, notes: string, revision: number) =>
    rpc<Record<string, unknown>>("review_mission_approval", {
      p_mission: missionId,
      p_decision: decision,
      p_notes: notes,
      p_expected_revision: revision,
    }),
  submitFlight: (flightId: string, revision: number) =>
    rpc<Record<string, unknown>>("submit_flight_for_approval", {
      p_flight: flightId,
      p_expected_revision: revision,
    }),
  reviewFlight: (flightId: string, decision: ApprovalDecision, notes: string, revision: number) =>
    rpc<Record<string, unknown>>("review_flight_approval", {
      p_flight: flightId,
      p_decision: decision,
      p_notes: notes,
      p_expected_revision: revision,
    }),
  updateFlightObjective: async (flightId: string, objective: string) => {
    const { error } = await supabase.from("flight_sessions")
      .update({ objective: objective.trim() })
      .eq("flight_session_id", flightId);
    if (error) throw error;
  },
};
