import type { Feature, FeatureCollection, Geometry, Point } from "geojson";
import { validationApi, type AccuracyMetricResource, type GroundTruthResource, type ValidationMatchResource, type ValidationScopesResource, type ValidationSessionResource, type ValidationWorkspaceResource } from "../api/validation";

export type ConfidenceResultType = "detection" | "species" | "height" | "age" | "count";
export type ConfidenceStatus = "open" | "assigned" | "in_review" | "awaiting_field_validation" | "resolved" | "dismissed";
export type ValidationDecision = "matched" | "false_positive" | "false_negative" | "corrected";
export interface ValidationFlightScope { flight_session_id: string; flight_code: string; status: string; review_status: string }
export interface ValidationPlotScope { plot_id: string; plot_code: string; name: string }
export interface ValidationMissionScope { mission_id: string; mission_code: string; mission_title: string; mission_status: string; site_id: string; site_code: string; site_name: string; flights: ValidationFlightScope[]; plots: ValidationPlotScope[] }
export interface ValidationSessionSummary { validation_session_id: string; session_name: string; mission_id: string; mission_code: string; mission_title: string; site_name: string; flight_session_id: string | null; flight_code: string | null; plot_id: string | null; plot_code: string | null; status: string; validation_method: string; validation_date: string; assigned_to: string; assigned_name: string; created_at: string; ground_truth_count: number | null; match_count: number | null }
export interface ValidationSpecies { species_id: string; scientific_name: string; common_name: string | null }
export interface ValidationAssignee { user_id: string; full_name: string; email: string; role_code: string }
export interface ValidationScopes { missions: ValidationMissionScope[]; sessions: ValidationSessionSummary[]; species: ValidationSpecies[]; assignees: ValidationAssignee[] }

export interface ConfidenceReviewRecord { result_id: string; tree_observation_id: string | null; tree_code: string | null; result_type: ConfidenceResultType; confidence: number | null; severity: "critical" | "high" | "moderate"; review_status: ConfidenceStatus; mission_id: string; mission_code: string; mission_title: string; site_id: string; site_name: string; flight_session_id: string | null; flight_code: string | null; processing_job_id: string | null; model_run_id: string | null; model_version_id: string | null; version_label: string | null; model_name: string | null; task_type: string | null; source_file_name: string | null; source_storage_path: string | null; ai_output: Record<string, unknown>; related_outputs: Record<string, unknown>; location: Geometry | null; crown_geometry: Geometry | null; bounding_box: Record<string, unknown> | null; flag_id: string | null; reason: string | null; review_note: string | null; dismissed_reason: string | null; assigned_to: string | null; assigned_name: string | null; validation_session_id: string | null }
export interface ConfidenceQueue { context: { mission_id: string; mission_code: string; mission_title: string; site_id: string; site_name: string; flight_session_id: string | null; flight_code: string | null }; summary: { total: number; critical: number; high: number; moderate: number; awaiting_field_validation: number; resolved: number }; groups: Array<{ result_type: ConfidenceResultType; severity: string; review_status: string; count: number }>; records: ConfidenceReviewRecord[]; map: FeatureCollection; page: number; page_size: number; total_count: number }

export interface ValidationObservation { tree_observation_id: string; tree_code: string; detection_confidence: number | null; validation_status: string; ai_category?: string | null; ai_confidence?: number | null; verified_by_name?: string | null; verified_at?: string | null; rejection_reason?: string | null; longitude: number | null; latitude: number | null; location: Geometry | null; crown_geometry: Geometry | null; bounding_box: Record<string, unknown> | null; species_id: string | null; species: string | null; species_confidence: number | null; height_m: number | null; height_confidence: number | null; estimated_age_years: number | null; age_confidence: number | null; source_media_id: string | null; source_dataset_id?: string | null; source_file_name: string | null; source_file_type: string | null; source_storage_path: string | null; match_state: ValidationDecision | null }
export interface GroundTruthRecord { ground_truth_id: string; validation_session_id: string; field_code: string; species_id: string | null; species: string | null; common_name: string | null; longitude: number; latitude: number; location: Geometry; height_m: number | null; crown_diameter_m: number | null; estimated_age_years: number | null; diameter_cm: number | null; health_status: string | null; photo_path: string | null; notes: string | null; is_tree: boolean | null; age_notes: string | null; recorded_at: string }
export interface ValidationMatch { validation_match_id: string; validation_session_id: string; ground_truth_id: string | null; tree_observation_id: string | null; field_code: string | null; tree_code: string | null; decision: ValidationDecision; distance_error_m: number | null; height_error_m: number | null; age_error_years: number | null; species_correct: boolean | null; accepted_species_id: string | null; accepted_species: string | null; accepted_height_m: number | null; accepted_age_years: number | null; accepted_is_tree: boolean | null; original_prediction: Record<string, unknown>; validation_evidence: Record<string, unknown>; notes: string | null; matched_at: string }
export interface AccuracyMetric { metric_id: string; validation_session_id: string; metric_code: string; metric_value: number; sample_size: number; computed_at: string }
export interface ValidationWorkspace { context: { validation_session_id: string; session_name: string; status: string; validation_method: string; validation_date: string; assigned_to: string; assigned_name: string; notes: string | null; site_id: string; site_code: string; site_name: string; mission_id: string; mission_code: string; mission_title: string; flight_session_id: string | null; flight_code: string | null; plot_id: string | null; plot_code: string | null }; observations: ValidationObservation[]; ground_truth_records: GroundTruthRecord[]; matches: ValidationMatch[]; metrics: AccuracyMetric[]; layers: { site_boundary: FeatureCollection; plot: FeatureCollection; ai_observations: FeatureCollection; ground_truth: FeatureCollection; match_lines: FeatureCollection; false_positives: FeatureCollection; false_negatives: FeatureCollection; corrections: FeatureCollection } }

const numberOrNull = (value: string | number | null | undefined) => value === null || value === undefined || value === "" ? null : Number(value);
const pointCoordinates = (geometry: Geometry | null | undefined): [number, number] | null => geometry?.type === "Point" && geometry.coordinates.length >= 2 ? [Number(geometry.coordinates[0]), Number(geometry.coordinates[1])] : null;
const collection = (features: Feature[] = []): FeatureCollection => ({ type: "FeatureCollection", features });
const feature = (geometry: Geometry, properties: Record<string, unknown>): Feature => ({ type: "Feature", geometry, properties });

function mapScopes(raw: ValidationScopesResource, sessions: ValidationSessionResource[]): ValidationScopes {
  const missions = raw.missions.map((mission) => ({ mission_id: mission.mission_id, mission_code: mission.mission_code, mission_title: mission.mission_title, mission_status: mission.status, site_id: mission.site.site_id, site_code: mission.site.site_code, site_name: mission.site.site_name, flights: [], plots: mission.plots.map((plot) => ({ plot_id: plot.plot_id, plot_code: plot.plot_code, name: plot.plot_name })) }));
  return {
    missions,
    species: raw.species.map((item) => ({ species_id: item.species_id, scientific_name: item.scientific_name, common_name: item.common_name })),
    assignees: raw.assignees.map((item) => ({ user_id: item.user_id, full_name: item.display_name, email: "", role_code: item.position_title ?? "validator" })),
    sessions: sessions.map((session) => {
      const mission = missions.find((item) => item.mission_id === session.mission_id);
      const assignee = raw.assignees.find((item) => item.user_id === session.validated_by);
      const plot = mission?.plots.find((item) => item.plot_id === session.plot_id);
      return { validation_session_id: session.validation_session_id, session_name: `${mission?.mission_code ?? "Mission"} validation`, mission_id: session.mission_id, mission_code: mission?.mission_code ?? session.mission_id, mission_title: mission?.mission_title ?? "Mission validation", site_name: mission?.site_name ?? session.site_id, flight_session_id: null, flight_code: null, plot_id: session.plot_id, plot_code: plot?.plot_code ?? null, status: session.status, validation_method: session.method, validation_date: session.validation_date, assigned_to: session.validated_by, assigned_name: assignee?.display_name ?? session.validated_by, created_at: session.created_at, ground_truth_count: null, match_count: null };
    }),
  };
}

function mapGround(item: GroundTruthResource, speciesMap?: ReadonlyMap<string, ValidationSpecies>): GroundTruthRecord {
  const coordinates: [number, number] = [Number(item.ground_location.coordinates[0]), Number(item.ground_location.coordinates[1])];
  const species = item.species_id ? speciesMap?.get(item.species_id) : undefined;
  return {
    ground_truth_id: item.ground_truth_id,
    validation_session_id: item.validation_session_id,
    field_code: item.field_code ?? "Uncoded field record",
    species_id: item.species_id,
    species: species?.scientific_name ?? null,
    common_name: species?.common_name ?? null,
    longitude: coordinates[0],
    latitude: coordinates[1],
    location: item.ground_location,
    height_m: numberOrNull(item.measured_height_meters),
    crown_diameter_m: numberOrNull(item.crown_diameter_m),
    estimated_age_years: numberOrNull(item.estimated_age_years),
    diameter_cm: numberOrNull(item.diameter_cm),
    health_status: item.health_status,
    photo_path: null,
    notes: item.remarks,
    is_tree: item.is_tree,
    age_notes: null,
    recorded_at: item.created_at,
  };
}

function mapMetric(item: AccuracyMetricResource): AccuracyMetric { return { metric_id: item.accuracy_metric_id, validation_session_id: item.validation_session_id, metric_code: item.metric_type, metric_value: Number(item.metric_value), sample_size: item.sample_size, computed_at: item.computed_at }; }
function mapMatch(item: ValidationMatchResource, raw: ValidationWorkspaceResource): ValidationMatch {
  const tree = raw.observations.find((candidate) => candidate.tree_observation_id === item.tree_observation_id);
  const ground = raw.ground_truth_records.find((candidate) => candidate.ground_truth_id === item.ground_truth_id);
  const origPred = (item.validation_evidence?.original_prediction && typeof item.validation_evidence.original_prediction === "object")
    ? (item.validation_evidence.original_prediction as Record<string, unknown>)
    : {};
  return { validation_match_id: item.validation_match_id, validation_session_id: item.validation_session_id, ground_truth_id: item.ground_truth_id, tree_observation_id: item.tree_observation_id, field_code: ground?.field_code ?? null, tree_code: tree?.tree_code ?? null, decision: item.match_status, distance_error_m: numberOrNull(item.distance_error_meters), height_error_m: numberOrNull(item.height_error_meters), age_error_years: numberOrNull(item.age_error_years), species_correct: item.species_correct, accepted_species_id: item.accepted_species_id, accepted_species: null, accepted_height_m: numberOrNull(item.accepted_height_m), accepted_age_years: numberOrNull(item.accepted_age_years), accepted_is_tree: null, original_prediction: origPred, validation_evidence: item.validation_evidence, notes: item.notes, matched_at: item.validated_at };
}

function mapWorkspace(raw: ValidationWorkspaceResource, speciesList?: readonly ValidationSpecies[]): ValidationWorkspace {
  const speciesMap = new Map((speciesList ?? []).map((item) => [item.species_id, item]));
  const matches = raw.matches.map((item) => mapMatch(item, raw));
  const observations = raw.observations.map((item) => { const coordinates = pointCoordinates(item.tree_location); const rawSource = (item as { source_media?: { media_asset_id?: string; file_name?: string; file_type?: string } | null }).source_media; return { tree_observation_id: item.tree_observation_id, tree_code: item.tree_code, detection_confidence: numberOrNull(item.detection_confidence), validation_status: item.validation_status, ai_category: item.ai_category ?? null, ai_confidence: item.ai_confidence ?? item.detection_confidence ?? null, verified_by_name: item.verified_by_name ?? null, verified_at: item.verified_at ?? null, rejection_reason: item.rejection_reason ?? null, longitude: coordinates?.[0] ?? null, latitude: coordinates?.[1] ?? null, location: item.tree_location ?? null, crown_geometry: item.crown_polygon ?? null, bounding_box: item.bounding_box ?? null, species_id: item.final_species_id ?? null, species: item.final_species_name ?? null, species_confidence: null, height_m: item.final_height_meters ?? null, height_confidence: null, estimated_age_years: item.final_estimated_age_years ?? null, age_confidence: null, source_media_id: item.source_media_id ?? rawSource?.media_asset_id ?? null, source_dataset_id: item.source_dataset_id ?? null, source_file_name: rawSource?.file_name ?? item.source_image_filename ?? null, source_file_type: rawSource?.file_type ?? null, source_storage_path: null, match_state: matches.find((match) => match.tree_observation_id === item.tree_observation_id)?.decision ?? null }; });
  const grounds = raw.ground_truth_records.map((item) => mapGround(item, speciesMap));
  const observationFeatures = observations.flatMap((item) => item.location ? [feature(item.location, { tree_observation_id: item.tree_observation_id, tree_code: item.tree_code })] : []);
  const groundFeatures = grounds.map((item) => feature(item.location, { ground_truth_id: item.ground_truth_id, field_code: item.field_code }));
  const matchLines = matches.flatMap((match) => { const start = observations.find((item) => item.tree_observation_id === match.tree_observation_id); const end = grounds.find((item) => item.ground_truth_id === match.ground_truth_id); return start?.longitude != null && start.latitude != null && end ? [feature({ type: "LineString", coordinates: [[start.longitude, start.latitude], [end.longitude, end.latitude]] }, { decision: match.decision })] : []; });
  const corrected = raw.matches.flatMap((item) => item.corrected_geometry ? [feature(item.corrected_geometry, { validation_match_id: item.validation_match_id })] : []);
  const session = raw.context.session;
  return { context: { validation_session_id: session.validation_session_id, session_name: `${raw.context.mission.mission_code} validation`, status: session.status, validation_method: session.method, validation_date: session.validation_date, assigned_to: session.validated_by, assigned_name: raw.context.validator.display_name, notes: session.notes, site_id: raw.context.site.site_id, site_code: raw.context.site.site_code, site_name: raw.context.site.site_name, mission_id: raw.context.mission.mission_id, mission_code: raw.context.mission.mission_code, mission_title: raw.context.mission.mission_title, flight_session_id: null, flight_code: null, plot_id: raw.context.plot?.plot_id ?? null, plot_code: raw.context.plot?.plot_code ?? null }, observations, ground_truth_records: grounds, matches, metrics: raw.metrics.map(mapMetric), layers: { site_boundary: collection(), plot: collection(), ai_observations: collection(observationFeatures), ground_truth: collection(groundFeatures), match_lines: collection(matchLines), false_positives: collection(observationFeatures.filter((item) => matches.some((match) => match.decision === "false_positive" && match.tree_observation_id === item.properties?.tree_observation_id))), false_negatives: collection(groundFeatures.filter((item) => matches.some((match) => match.decision === "false_negative" && match.ground_truth_id === item.properties?.ground_truth_id))), corrections: collection(corrected) } };
}

export const validationWorkflowService = {
  async scopes(): Promise<ValidationScopes> { const [raw, sessions] = await Promise.all([validationApi.scopes(), validationApi.listSessions({ page: 1 })]); return mapScopes(raw, sessions); },
  async confidenceQueue(filters: { missionId: string; flightId?: string; resultType?: string; status?: string; severity?: string; page?: number; pageSize?: number }): Promise<ConfidenceQueue> {
    const raw = await validationApi.listConfidenceReview<ConfidenceReviewRecord>({
      mission_id: filters.missionId,
      ...(filters.flightId ? { flight_id: filters.flightId } : {}),
      ...(filters.resultType ? { result_type: filters.resultType } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.severity ? { severity: filters.severity } : {}),
      page: filters.page ?? 1,
      per_page: filters.pageSize ?? 25,
    });
    const records = raw.data ?? [];
    const first = records[0];
    const summary = raw.summary ?? {};
    const meta = raw.meta ?? {};
    return {
      context: {
        mission_id: first?.mission_id ?? filters.missionId,
        mission_code: first?.mission_code ?? String(meta.mission_code ?? filters.missionId),
        mission_title: first?.mission_title ?? String(meta.mission_title ?? "Mission confidence review"),
        site_id: first?.site_id ?? String(meta.site_id ?? ""),
        site_name: first?.site_name ?? String(meta.site_name ?? ""),
        flight_session_id: first?.flight_session_id ?? filters.flightId ?? null,
        flight_code: first?.flight_code ?? null,
      },
      summary: {
        total: Number(summary.total ?? meta.total ?? records.length),
        critical: Number(summary.critical ?? 0),
        high: Number(summary.high ?? 0),
        moderate: Number(summary.moderate ?? 0),
        awaiting_field_validation: Number(summary.awaiting_field_validation ?? 0),
        resolved: Number(summary.resolved ?? 0),
      },
      groups: (raw.groups ?? []) as ConfidenceQueue["groups"],
      records,
      map: raw.map ?? collection(),
      page: Number(meta.current_page ?? meta.page ?? filters.page ?? 1),
      page_size: Number(meta.per_page ?? meta.page_size ?? filters.pageSize ?? 25),
      total_count: Number(meta.total ?? summary.total ?? records.length),
    };
  },
  async saveConfidenceFlag(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const resultId = String(payload.source_result_id ?? "");
    if (!resultId) throw new Error("A confidence result is required before saving a review action.");
    return validationApi.updateConfidenceReview<Record<string, unknown>>(resultId, {
      status: String(payload.status),
      ...(payload.review_note ? { review_note: String(payload.review_note) } : {}),
      ...(Object.prototype.hasOwnProperty.call(payload, "assigned_to") ? { assigned_to: payload.assigned_to ? String(payload.assigned_to) : null } : {}),
      ...(payload.reason ? { reason: String(payload.reason) } : {}),
      ...(payload.resolution_notes ? { resolution_notes: String(payload.resolution_notes) } : {}),
    });
  },
  async createSession(payload: Record<string, unknown>) { return validationApi.createSession({ mission_id: String(payload.mission_id), site_id: String(payload.site_id), plot_id: payload.plot_id ? String(payload.plot_id) : null, validated_by: String(payload.validated_by), validation_date: String(payload.validation_date), method: payload.method as ValidationSessionResource["method"], notes: payload.notes ? String(payload.notes) : null }); },
  async workspace(sessionId: string, speciesList?: readonly ValidationSpecies[]) { return mapWorkspace(await validationApi.workspace(sessionId), speciesList); },
  async createGroundTruth(payload: Record<string, unknown>) { const sessionId = String(payload.validation_session_id); const notes = [payload.notes, payload.age_notes].filter(Boolean).map(String).join("\n"); return mapGround(await validationApi.createGroundTruth(sessionId, { field_code: payload.field_code ? String(payload.field_code) : null, species_id: payload.species_id ? String(payload.species_id) : null, location: { type: "Point", coordinates: [Number(payload.longitude), Number(payload.latitude)] } as Point, height_m: numberOrNull(payload.height_m as string), age_years: numberOrNull(payload.estimated_age_years as string), diameter_cm: numberOrNull(payload.diameter_cm as string), crown_diameter_m: numberOrNull(payload.crown_diameter_m as string), health_status: String(payload.health_status), is_tree: Boolean(payload.is_tree), photo_path: payload.photo_path ? String(payload.photo_path) : null, notes: notes || null })); },
  async saveDecision(payload: Record<string, unknown>) { const decision = payload.decision as ValidationDecision; const correction = decision === "corrected"; const body = { decision, ...(decision !== "false_negative" && payload.tree_observation_id ? { tree_observation_id: String(payload.tree_observation_id) } : {}), ...(decision !== "false_positive" && payload.ground_truth_id ? { ground_truth_id: String(payload.ground_truth_id) } : {}), ...(correction && payload.accepted_species_id ? { accepted_species_id: String(payload.accepted_species_id) } : {}), ...(correction && numberOrNull(payload.accepted_height_m as string) !== null ? { accepted_height_m: numberOrNull(payload.accepted_height_m as string) } : {}), ...(correction && numberOrNull(payload.accepted_age_years as string) !== null ? { accepted_age_years: numberOrNull(payload.accepted_age_years as string) } : {}), ...(correction && payload.corrected_geometry ? { corrected_geometry: payload.corrected_geometry as Geometry } : {}), ...(decision === "false_positive" && payload.rejection_reason ? { rejection_reason: String(payload.rejection_reason) } : {}), notes: payload.notes ? String(payload.notes) : null, validation_evidence: payload.validation_evidence as Record<string, unknown> | undefined }; return validationApi.createDecision(String(payload.validation_session_id), body); },
  recomputeAccuracy: (sessionId: string) => validationApi.recomputeAccuracy(sessionId).then((items) => items.map(mapMetric)),
  completeTask: (sessionId: string, notes: string) => validationApi.complete(sessionId, notes.trim()),
};
