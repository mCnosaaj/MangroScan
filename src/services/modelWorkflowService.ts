import { supabase } from "./supabaseClient";
import type { Actor } from "./crudService";
import type { DatasetSnapshot, ModelVersion, PredictionResultRecord, TrainingRun } from "../types";

interface ModelVersionRow {
  id: string;
  model_name: string;
  version: string;
  dataset_version: string;
  model_type: ModelVersion["modelType"];
  model_file_url: string | null;
  status: ModelVersion["status"];
  map50: number | null;
  precision: number | null;
  recall: number | null;
  f1_score: number | null;
  confusion_matrix_url: string | null;
  trained_at: string | null;
  deployed_at: string | null;
  created_by: string | null;
}

interface TrainingRunRow {
  id: string;
  model_version_id: string | null;
  started_by: string | null;
  dataset_snapshot_id: string | null;
  training_status: TrainingRun["trainingStatus"];
  train_image_count: number;
  valid_image_count: number;
  test_image_count: number;
  metrics_json: Record<string, unknown> | null;
  logs_url: string | null;
  created_at: string;
}

interface PredictionResultRow {
  id: string;
  image_id: string | null;
  annotation_id: string | null;
  model_version_id: string | null;
  predicted_species_id: string | null;
  confidence: number;
  top3_predictions_json: Record<string, unknown>[] | null;
  detected_clues_json: string[] | null;
  needs_review: boolean;
  created_at: string;
}

interface DatasetSnapshotRow {
  id: string;
  project_id: string;
  snapshot_name: string;
  total_images: number;
  total_annotations: number;
  species_distribution_json: Record<string, unknown> | null;
  approved_count: number;
  ground_truth_count: number;
  export_yolo_url: string | null;
  export_coco_url: string | null;
  created_at: string;
}

const MODEL_COLUMNS =
  "id, model_name, version, dataset_version, model_type, model_file_url, status, map50, precision, recall, f1_score, confusion_matrix_url, trained_at, deployed_at, created_by";
const RUN_COLUMNS =
  "id, model_version_id, started_by, dataset_snapshot_id, training_status, train_image_count, valid_image_count, test_image_count, metrics_json, logs_url, created_at";
const PREDICTION_COLUMNS =
  "id, image_id, annotation_id, model_version_id, predicted_species_id, confidence, top3_predictions_json, detected_clues_json, needs_review, created_at";
const SNAPSHOT_COLUMNS =
  "id, project_id, snapshot_name, total_images, total_annotations, species_distribution_json, approved_count, ground_truth_count, export_yolo_url, export_coco_url, created_at";

export interface ModelWorkflowData {
  modelVersions: ModelVersion[];
  trainingRuns: TrainingRun[];
  predictionResults: PredictionResultRecord[];
  datasetSnapshots: DatasetSnapshot[];
}

function toModel(row: ModelVersionRow): ModelVersion {
  return {
    id: row.id,
    modelName: row.model_name,
    version: row.version,
    datasetVersion: row.dataset_version,
    modelType: row.model_type,
    modelFileUrl: row.model_file_url ?? undefined,
    status: row.status,
    mAP50: row.map50 ?? undefined,
    precision: row.precision ?? undefined,
    recall: row.recall ?? undefined,
    f1Score: row.f1_score ?? undefined,
    confusionMatrixUrl: row.confusion_matrix_url ?? undefined,
    trainedAt: row.trained_at ?? undefined,
    deployedAt: row.deployed_at ?? undefined,
    createdBy: row.created_by ?? undefined,
  };
}

function toRun(row: TrainingRunRow): TrainingRun {
  return {
    id: row.id,
    modelVersionId: row.model_version_id ?? undefined,
    startedBy: row.started_by ?? undefined,
    datasetSnapshotId: row.dataset_snapshot_id ?? undefined,
    trainingStatus: row.training_status,
    trainImageCount: row.train_image_count,
    validImageCount: row.valid_image_count,
    testImageCount: row.test_image_count,
    metrics: row.metrics_json ?? {},
    logsUrl: row.logs_url ?? undefined,
    createdAt: row.created_at,
  };
}

function toPrediction(row: PredictionResultRow): PredictionResultRecord {
  return {
    id: row.id,
    imageId: row.image_id ?? undefined,
    annotationId: row.annotation_id ?? undefined,
    modelVersionId: row.model_version_id ?? undefined,
    predictedSpeciesId: row.predicted_species_id ?? undefined,
    confidence: row.confidence,
    top3Predictions: row.top3_predictions_json ?? [],
    detectedClues: row.detected_clues_json ?? [],
    needsReview: row.needs_review,
    createdAt: row.created_at,
  };
}

function toSnapshot(row: DatasetSnapshotRow): DatasetSnapshot {
  return {
    id: row.id,
    projectId: row.project_id,
    snapshotName: row.snapshot_name,
    totalImages: row.total_images,
    totalAnnotations: row.total_annotations,
    speciesDistribution: row.species_distribution_json ?? {},
    approvedCount: row.approved_count,
    groundTruthCount: row.ground_truth_count,
    exportYoloUrl: row.export_yolo_url ?? undefined,
    exportCocoUrl: row.export_coco_url ?? undefined,
    createdAt: row.created_at,
  };
}

export const modelWorkflowService = {
  async listAll(): Promise<ModelWorkflowData> {
    const [models, runs, predictions, snapshots] = await Promise.all([
      supabase.from("model_versions").select(MODEL_COLUMNS).order("trained_at", { ascending: false, nullsFirst: false }),
      supabase.from("training_runs").select(RUN_COLUMNS).order("created_at", { ascending: false }),
      supabase.from("prediction_results").select(PREDICTION_COLUMNS).order("created_at", { ascending: false }),
      supabase.from("dataset_snapshots").select(SNAPSHOT_COLUMNS).order("created_at", { ascending: false }),
    ]);
    const error = models.error ?? runs.error ?? predictions.error ?? snapshots.error;
    if (error) throw error;
    return {
      modelVersions: (models.data ?? []).map((row) => toModel(row as ModelVersionRow)),
      trainingRuns: (runs.data ?? []).map((row) => toRun(row as TrainingRunRow)),
      predictionResults: (predictions.data ?? []).map((row) => toPrediction(row as PredictionResultRow)),
      datasetSnapshots: (snapshots.data ?? []).map((row) => toSnapshot(row as DatasetSnapshotRow)),
    };
  },

  async createDatasetSnapshot(
    snapshot: Omit<DatasetSnapshot, "id" | "createdAt">,
    _actor: Actor,
  ): Promise<DatasetSnapshot> {
    const { data, error } = await supabase
      .from("dataset_snapshots")
      .insert({
        project_id: snapshot.projectId,
        snapshot_name: snapshot.snapshotName,
        total_images: snapshot.totalImages,
        total_annotations: snapshot.totalAnnotations,
        species_distribution_json: snapshot.speciesDistribution,
        approved_count: snapshot.approvedCount,
        ground_truth_count: snapshot.groundTruthCount,
        export_yolo_url: snapshot.exportYoloUrl ?? null,
        export_coco_url: snapshot.exportCocoUrl ?? null,
      })
      .select(SNAPSHOT_COLUMNS)
      .single();
    if (error) throw error;
    return toSnapshot(data as DatasetSnapshotRow);
  },

  async createModelVersion(model: Omit<ModelVersion, "id">, actor: Actor): Promise<ModelVersion> {
    const { data, error } = await supabase
      .from("model_versions")
      .insert({
        model_name: model.modelName,
        version: model.version,
        dataset_version: model.datasetVersion,
        model_type: model.modelType,
        model_file_url: model.modelFileUrl ?? null,
        status: model.status,
        map50: model.mAP50 ?? null,
        precision: model.precision ?? null,
        recall: model.recall ?? null,
        f1_score: model.f1Score ?? null,
        confusion_matrix_url: model.confusionMatrixUrl ?? null,
        trained_at: model.trainedAt ?? null,
        deployed_at: model.deployedAt ?? null,
        created_by: actor.id ?? null,
      })
      .select(MODEL_COLUMNS)
      .single();
    if (error) throw error;
    return toModel(data as ModelVersionRow);
  },

  async updateModelVersion(id: string, patch: Partial<ModelVersion>): Promise<void> {
    const row: Record<string, unknown> = {};
    if (patch.modelFileUrl !== undefined) row.model_file_url = patch.modelFileUrl ?? null;
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.mAP50 !== undefined) row.map50 = patch.mAP50 ?? null;
    if (patch.precision !== undefined) row.precision = patch.precision ?? null;
    if (patch.recall !== undefined) row.recall = patch.recall ?? null;
    if (patch.f1Score !== undefined) row.f1_score = patch.f1Score ?? null;
    if (patch.confusionMatrixUrl !== undefined) row.confusion_matrix_url = patch.confusionMatrixUrl ?? null;
    if (patch.trainedAt !== undefined) row.trained_at = patch.trainedAt ?? null;
    if (patch.deployedAt !== undefined) row.deployed_at = patch.deployedAt ?? null;
    const { error } = await supabase.from("model_versions").update(row).eq("id", id);
    if (error) throw error;
  },

  async createTrainingRun(
    run: Omit<TrainingRun, "id" | "createdAt">,
    actor: Actor,
  ): Promise<TrainingRun> {
    const { data, error } = await supabase
      .from("training_runs")
      .insert({
        model_version_id: run.modelVersionId ?? null,
        started_by: run.startedBy ?? actor.id ?? null,
        dataset_snapshot_id: run.datasetSnapshotId ?? null,
        training_status: run.trainingStatus,
        train_image_count: run.trainImageCount,
        valid_image_count: run.validImageCount,
        test_image_count: run.testImageCount,
        metrics_json: run.metrics,
        logs_url: run.logsUrl ?? null,
      })
      .select(RUN_COLUMNS)
      .single();
    if (error) throw error;
    return toRun(data as TrainingRunRow);
  },

  async createPredictionResult(
    prediction: Omit<PredictionResultRecord, "id" | "createdAt">,
    _actor: Actor,
  ): Promise<PredictionResultRecord> {
    const { data, error } = await supabase
      .from("prediction_results")
      .insert({
        image_id: prediction.imageId ?? null,
        annotation_id: prediction.annotationId ?? null,
        model_version_id: prediction.modelVersionId ?? null,
        predicted_species_id: prediction.predictedSpeciesId ?? null,
        confidence: prediction.confidence,
        top3_predictions_json: prediction.top3Predictions,
        detected_clues_json: prediction.detectedClues,
        needs_review: prediction.needsReview,
      })
      .select(PREDICTION_COLUMNS)
      .single();
    if (error) throw error;
    return toPrediction(data as PredictionResultRow);
  },

  async requestTraining(payload: Record<string, unknown>): Promise<{ status: string; message: string }> {
    try {
      const response = await fetch("/api/train-model", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (response.status === 404 || response.status === 501) {
        return {
          status: "blocked",
          message: "Training backend not connected. Export YOLO/COCO and train with a real YOLO pipeline before deployment.",
        };
      }
      if (!response.ok) return { status: "failed", message: `Training endpoint returned HTTP ${response.status}.` };
      const data = (await response.json()) as { status?: string; message?: string };
      return { status: data.status ?? "queued", message: data.message ?? "Training request queued." };
    } catch {
      return {
        status: "blocked",
        message: "Training backend not connected. Export YOLO/COCO and train with a real YOLO pipeline before deployment.",
      };
    }
  },
};
