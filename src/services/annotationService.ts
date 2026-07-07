import { supabase } from "./supabaseClient";
import type { Actor } from "./crudService";
import type {
  AnnotationBoundingBox,
  AnnotationExportFormat,
  AnnotationExportRecord,
  AnnotationItem,
  AnnotationObject,
  AnnotationPoint,
  AnnotationProject,
  AnnotationReview,
  AnnotationReviewDecision,
  GroundTruthRecord,
} from "../types";

interface AnnotationProjectRow {
  id: string;
  code: string;
  name: string;
  description: string;
  mission_code: string;
  target_labels: string[];
  annotation_type: AnnotationProject["annotationType"];
  status: AnnotationProject["status"];
  train_split: number;
  valid_split: number;
  test_split: number;
  created_by: string | null;
  updated_at: string | null;
}

interface AnnotationItemRow {
  id: string;
  project_id: string;
  asset_id: string | null;
  source_image: string;
  image_width: number;
  image_height: number;
  split: AnnotationItem["split"];
  status: AnnotationItem["status"];
  priority: number;
  notes: string;
  upload_source: AnnotationItem["uploadSource"] | null;
  gps_latitude: number | null;
  gps_longitude: number | null;
  assigned_to: string | null;
  created_by: string | null;
  updated_at: string | null;
}

interface AnnotationObjectRow {
  id: string;
  item_id: string;
  tree_observation_id: string | null;
  label: string;
  common_name: string;
  annotation_kind: AnnotationObject["annotationKind"];
  bbox: unknown;
  bbox_format: AnnotationObject["bboxFormat"] | null;
  polygon: unknown;
  confidence: number;
  source: AnnotationObject["source"];
  model_provider: string | null;
  model_version: string | null;
  annotator_id: string | null;
  reviewer_id: string | null;
  review_status: AnnotationObject["reviewStatus"];
  is_occluded: boolean;
  is_truncated: boolean;
  quality_flags: string[];
  notes: string;
  created_by: string | null;
  updated_at: string | null;
}

interface AnnotationReviewRow {
  id: string;
  object_id: string;
  decision: AnnotationReviewDecision;
  corrected_label: string | null;
  corrected_bbox: unknown;
  corrected_polygon: unknown;
  reviewer_id: string | null;
  notes: string;
  created_by: string | null;
  created_at: string;
}

interface GroundTruthRow {
  id: string;
  validation_session_id: string | null;
  tree_observation_id: string | null;
  annotation_object_id: string | null;
  asset_id: string | null;
  field_code: string;
  species: string;
  common_name: string;
  latitude: number | null;
  longitude: number | null;
  height_m: number | null;
  crown_diameter_m: number | null;
  decision: GroundTruthRecord["decision"];
  validator_id: string | null;
  validator_name: string;
  evidence_notes: string;
  evidence_image_url: string | null;
  captured_at: string;
  created_by: string | null;
}

interface AnnotationExportRow {
  id: string;
  project_id: string;
  format: AnnotationExportFormat;
  status: AnnotationExportRecord["status"];
  item_count: number;
  object_count: number;
  storage_path: string | null;
  manifest: Record<string, unknown> | null;
  generated_by: string | null;
  generated_at: string;
  created_by: string | null;
}

const PROJECT_COLUMNS =
  "id, code, name, description, mission_code, target_labels, annotation_type, status, train_split, valid_split, test_split, created_by, updated_at";
const ITEM_COLUMNS =
  "id, project_id, asset_id, source_image, image_width, image_height, split, status, priority, notes, upload_source, gps_latitude, gps_longitude, assigned_to, created_by, updated_at";
const OBJECT_COLUMNS =
  "id, item_id, tree_observation_id, label, common_name, annotation_kind, bbox, bbox_format, polygon, confidence, source, model_provider, model_version, annotator_id, reviewer_id, review_status, is_occluded, is_truncated, quality_flags, notes, created_by, updated_at";
const REVIEW_COLUMNS =
  "id, object_id, decision, corrected_label, corrected_bbox, corrected_polygon, reviewer_id, notes, created_by, created_at";
const GROUND_TRUTH_COLUMNS =
  "id, validation_session_id, tree_observation_id, annotation_object_id, asset_id, field_code, species, common_name, latitude, longitude, height_m, crown_diameter_m, decision, validator_id, validator_name, evidence_notes, evidence_image_url, captured_at, created_by";
const EXPORT_COLUMNS =
  "id, project_id, format, status, item_count, object_count, storage_path, manifest, generated_by, generated_at, created_by";

export interface AnnotationWorkspaceData {
  annotationProjects: AnnotationProject[];
  annotationItems: AnnotationItem[];
  annotationObjects: AnnotationObject[];
  annotationReviews: AnnotationReview[];
  groundTruthRecords: GroundTruthRecord[];
  annotationExports: AnnotationExportRecord[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function numberField(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function toBbox(value: unknown): AnnotationBoundingBox | undefined {
  if (!isRecord(value)) return undefined;
  const x = numberField(value.x);
  const y = numberField(value.y);
  const width = numberField(value.width);
  const height = numberField(value.height);
  return width > 0 && height > 0 ? { x, y, width, height } : undefined;
}

function toPolygon(value: unknown): AnnotationPoint[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .map((point) => ({ x: numberField(point.x), y: numberField(point.y) }))
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
}

function toProject(row: AnnotationProjectRow): AnnotationProject {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    missionCode: row.mission_code,
    targetLabels: row.target_labels ?? [],
    annotationType: row.annotation_type,
    status: row.status,
    trainSplit: row.train_split,
    validSplit: row.valid_split,
    testSplit: row.test_split,
    createdBy: row.created_by ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

function toItem(row: AnnotationItemRow): AnnotationItem {
  return {
    id: row.id,
    projectId: row.project_id,
    assetId: row.asset_id ?? undefined,
    sourceImage: row.source_image,
    imageWidth: row.image_width,
    imageHeight: row.image_height,
    split: row.split,
    status: row.status,
    priority: row.priority,
    notes: row.notes,
    uploadSource: row.upload_source ?? undefined,
    gpsLatitude: row.gps_latitude ?? undefined,
    gpsLongitude: row.gps_longitude ?? undefined,
    assignedTo: row.assigned_to ?? undefined,
    createdBy: row.created_by ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

function toObject(row: AnnotationObjectRow): AnnotationObject {
  return {
    id: row.id,
    itemId: row.item_id,
    treeObservationId: row.tree_observation_id ?? undefined,
    label: row.label,
    commonName: row.common_name,
    annotationKind: row.annotation_kind,
    bbox: toBbox(row.bbox),
    bboxFormat: row.bbox_format ?? "normalized",
    polygon: toPolygon(row.polygon),
    confidence: row.confidence,
    source: row.source,
    modelProvider: row.model_provider ?? undefined,
    modelVersion: row.model_version ?? undefined,
    annotatorId: row.annotator_id ?? undefined,
    reviewerId: row.reviewer_id ?? undefined,
    reviewStatus: row.review_status,
    isOccluded: row.is_occluded,
    isTruncated: row.is_truncated,
    qualityFlags: row.quality_flags ?? [],
    notes: row.notes,
    createdBy: row.created_by ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

function toReview(row: AnnotationReviewRow): AnnotationReview {
  return {
    id: row.id,
    objectId: row.object_id,
    decision: row.decision,
    correctedLabel: row.corrected_label ?? undefined,
    correctedBbox: toBbox(row.corrected_bbox),
    correctedPolygon: toPolygon(row.corrected_polygon),
    reviewerId: row.reviewer_id ?? undefined,
    notes: row.notes,
    createdBy: row.created_by ?? undefined,
    createdAt: row.created_at,
  };
}

function toGroundTruth(row: GroundTruthRow): GroundTruthRecord {
  return {
    id: row.id,
    validationSessionId: row.validation_session_id ?? undefined,
    treeObservationId: row.tree_observation_id ?? undefined,
    annotationObjectId: row.annotation_object_id ?? undefined,
    assetId: row.asset_id ?? undefined,
    fieldCode: row.field_code,
    species: row.species,
    commonName: row.common_name,
    latitude: row.latitude ?? undefined,
    longitude: row.longitude ?? undefined,
    heightM: row.height_m ?? undefined,
    crownDiameterM: row.crown_diameter_m ?? undefined,
    decision: row.decision,
    validatorId: row.validator_id ?? undefined,
    validatorName: row.validator_name,
    evidenceNotes: row.evidence_notes,
    evidenceImageUrl: row.evidence_image_url ?? undefined,
    capturedAt: row.captured_at,
    createdBy: row.created_by ?? undefined,
  };
}

function toExport(row: AnnotationExportRow): AnnotationExportRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    format: row.format,
    status: row.status,
    itemCount: row.item_count,
    objectCount: row.object_count,
    storagePath: row.storage_path ?? undefined,
    manifest: row.manifest ?? {},
    generatedBy: row.generated_by ?? undefined,
    generatedAt: row.generated_at,
    createdBy: row.created_by ?? undefined,
  };
}

function projectToRow(project: Omit<AnnotationProject, "id" | "createdBy">, actor: Actor): Record<string, unknown> {
  return {
    code: project.code,
    name: project.name,
    description: project.description,
    mission_code: project.missionCode,
    target_labels: project.targetLabels,
    annotation_type: project.annotationType,
    status: project.status,
    train_split: project.trainSplit,
    valid_split: project.validSplit,
    test_split: project.testSplit,
    created_by: actor.id ?? null,
    updated_at: new Date().toISOString(),
  };
}

function itemToRow(item: Omit<AnnotationItem, "id" | "createdBy">, actor: Actor): Record<string, unknown> {
  return {
    project_id: item.projectId,
    asset_id: item.assetId ?? null,
    source_image: item.sourceImage,
    image_width: item.imageWidth,
    image_height: item.imageHeight,
    split: item.split,
    status: item.status,
    priority: item.priority,
    notes: item.notes,
    upload_source: item.uploadSource ?? "manual",
    gps_latitude: item.gpsLatitude ?? null,
    gps_longitude: item.gpsLongitude ?? null,
    assigned_to: item.assignedTo ?? null,
    created_by: actor.id ?? null,
    updated_at: new Date().toISOString(),
  };
}

function objectToRow(object: Omit<AnnotationObject, "id" | "createdBy">, actor: Actor): Record<string, unknown> {
  return {
    item_id: object.itemId,
    tree_observation_id: object.treeObservationId ?? null,
    label: object.label,
    common_name: object.commonName,
    annotation_kind: object.annotationKind,
    bbox: object.bbox ?? {},
    bbox_format: object.bboxFormat ?? "normalized",
    polygon: object.polygon,
    confidence: object.confidence,
    source: object.source,
    model_provider: object.modelProvider ?? null,
    model_version: object.modelVersion ?? null,
    annotator_id: object.annotatorId ?? actor.id ?? null,
    reviewer_id: object.reviewerId ?? null,
    review_status: object.reviewStatus,
    is_occluded: object.isOccluded,
    is_truncated: object.isTruncated,
    quality_flags: object.qualityFlags,
    notes: object.notes,
    created_by: actor.id ?? null,
    updated_at: new Date().toISOString(),
  };
}

function groundTruthToRow(record: Omit<GroundTruthRecord, "id" | "createdBy">, actor: Actor): Record<string, unknown> {
  return {
    validation_session_id: record.validationSessionId ?? null,
    tree_observation_id: record.treeObservationId ?? null,
    annotation_object_id: record.annotationObjectId ?? null,
    asset_id: record.assetId ?? null,
    field_code: record.fieldCode,
    species: record.species,
    common_name: record.commonName,
    latitude: record.latitude ?? null,
    longitude: record.longitude ?? null,
    height_m: record.heightM ?? null,
    crown_diameter_m: record.crownDiameterM ?? null,
    decision: record.decision,
    validator_id: record.validatorId ?? actor.id ?? null,
    validator_name: record.validatorName,
    evidence_notes: record.evidenceNotes,
    evidence_image_url: record.evidenceImageUrl ?? null,
    captured_at: record.capturedAt,
    created_by: actor.id ?? null,
  };
}

export const annotationService = {
  async listAll(): Promise<AnnotationWorkspaceData> {
    const [projects, items, objects, reviews, groundTruth, exports] = await Promise.all([
      supabase.from("annotation_projects").select(PROJECT_COLUMNS).order("created_at", { ascending: false }),
      supabase.from("annotation_items").select(ITEM_COLUMNS).order("priority").order("created_at", { ascending: false }),
      supabase.from("annotation_objects").select(OBJECT_COLUMNS).order("created_at", { ascending: false }),
      supabase.from("annotation_reviews").select(REVIEW_COLUMNS).order("created_at", { ascending: false }),
      supabase.from("ground_truth_records").select(GROUND_TRUTH_COLUMNS).order("created_at", { ascending: false }),
      supabase.from("annotation_exports").select(EXPORT_COLUMNS).order("generated_at", { ascending: false }),
    ]);

    const error = projects.error ?? items.error ?? objects.error ?? reviews.error ?? groundTruth.error ?? exports.error;
    if (error) throw error;

    return {
      annotationProjects: (projects.data ?? []).map(toProject),
      annotationItems: (items.data ?? []).map(toItem),
      annotationObjects: (objects.data ?? []).map(toObject),
      annotationReviews: (reviews.data ?? []).map(toReview),
      groundTruthRecords: (groundTruth.data ?? []).map(toGroundTruth),
      annotationExports: (exports.data ?? []).map(toExport),
    };
  },

  async createProject(project: Omit<AnnotationProject, "id" | "createdBy">, actor: Actor): Promise<AnnotationProject> {
    const { data, error } = await supabase
      .from("annotation_projects")
      .insert(projectToRow(project, actor))
      .select(PROJECT_COLUMNS)
      .single();
    if (error) throw error;
    return toProject(data as AnnotationProjectRow);
  },

  async createItem(item: Omit<AnnotationItem, "id" | "createdBy">, actor: Actor): Promise<AnnotationItem> {
    const { data, error } = await supabase
      .from("annotation_items")
      .insert(itemToRow(item, actor))
      .select(ITEM_COLUMNS)
      .single();
    if (error) throw error;
    return toItem(data as AnnotationItemRow);
  },

  async updateItem(id: string, patch: Partial<Omit<AnnotationItem, "id" | "projectId" | "createdBy">>): Promise<void> {
    const row: Record<string, unknown> = {};
    if (patch.assetId !== undefined) row.asset_id = patch.assetId ?? null;
    if (patch.sourceImage !== undefined) row.source_image = patch.sourceImage;
    if (patch.imageWidth !== undefined) row.image_width = patch.imageWidth;
    if (patch.imageHeight !== undefined) row.image_height = patch.imageHeight;
    if (patch.split !== undefined) row.split = patch.split;
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.priority !== undefined) row.priority = patch.priority;
    if (patch.notes !== undefined) row.notes = patch.notes;
    if (patch.uploadSource !== undefined) row.upload_source = patch.uploadSource ?? "manual";
    if (patch.gpsLatitude !== undefined) row.gps_latitude = patch.gpsLatitude ?? null;
    if (patch.gpsLongitude !== undefined) row.gps_longitude = patch.gpsLongitude ?? null;
    if (patch.assignedTo !== undefined) row.assigned_to = patch.assignedTo ?? null;
    row.updated_at = new Date().toISOString();
    const { error } = await supabase.from("annotation_items").update(row).eq("id", id);
    if (error) throw error;
  },

  async createObject(object: Omit<AnnotationObject, "id" | "createdBy">, actor: Actor): Promise<AnnotationObject> {
    const { data, error } = await supabase
      .from("annotation_objects")
      .insert(objectToRow(object, actor))
      .select(OBJECT_COLUMNS)
      .single();
    if (error) throw error;
    return toObject(data as AnnotationObjectRow);
  },

  async updateObject(id: string, patch: Partial<Omit<AnnotationObject, "id" | "itemId" | "createdBy">>): Promise<void> {
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.treeObservationId !== undefined) row.tree_observation_id = patch.treeObservationId ?? null;
    if (patch.label !== undefined) row.label = patch.label;
    if (patch.commonName !== undefined) row.common_name = patch.commonName;
    if (patch.annotationKind !== undefined) row.annotation_kind = patch.annotationKind;
    if (patch.bbox !== undefined) row.bbox = patch.bbox ?? {};
    if (patch.bboxFormat !== undefined) row.bbox_format = patch.bboxFormat ?? "normalized";
    if (patch.polygon !== undefined) row.polygon = patch.polygon;
    if (patch.confidence !== undefined) row.confidence = patch.confidence;
    if (patch.source !== undefined) row.source = patch.source;
    if (patch.modelProvider !== undefined) row.model_provider = patch.modelProvider ?? null;
    if (patch.modelVersion !== undefined) row.model_version = patch.modelVersion ?? null;
    if (patch.annotatorId !== undefined) row.annotator_id = patch.annotatorId ?? null;
    if (patch.reviewerId !== undefined) row.reviewer_id = patch.reviewerId ?? null;
    if (patch.reviewStatus !== undefined) row.review_status = patch.reviewStatus;
    if (patch.isOccluded !== undefined) row.is_occluded = patch.isOccluded;
    if (patch.isTruncated !== undefined) row.is_truncated = patch.isTruncated;
    if (patch.qualityFlags !== undefined) row.quality_flags = patch.qualityFlags;
    if (patch.notes !== undefined) row.notes = patch.notes;
    const { error } = await supabase.from("annotation_objects").update(row).eq("id", id);
    if (error) throw error;
  },

  async deleteObject(id: string): Promise<void> {
    const { error } = await supabase.from("annotation_objects").delete().eq("id", id);
    if (error) throw error;
  },

  async createReview(
    objectId: string,
    input: {
      decision: AnnotationReviewDecision;
      correctedLabel?: string;
      correctedBbox?: AnnotationBoundingBox;
      correctedPolygon?: AnnotationPoint[];
      notes: string;
    },
    actor: Actor,
  ): Promise<AnnotationReview> {
    const { data, error } = await supabase
      .from("annotation_reviews")
      .insert({
        object_id: objectId,
        decision: input.decision,
        corrected_label: input.correctedLabel ?? null,
        corrected_bbox: input.correctedBbox ?? null,
        corrected_polygon: input.correctedPolygon ?? null,
        reviewer_id: actor.id ?? null,
        notes: input.notes,
        created_by: actor.id ?? null,
      })
      .select(REVIEW_COLUMNS)
      .single();
    if (error) throw error;
    return toReview(data as AnnotationReviewRow);
  },

  async createGroundTruth(record: Omit<GroundTruthRecord, "id" | "createdBy">, actor: Actor): Promise<GroundTruthRecord> {
    const { data, error } = await supabase
      .from("ground_truth_records")
      .insert(groundTruthToRow(record, actor))
      .select(GROUND_TRUTH_COLUMNS)
      .single();
    if (error) throw error;
    return toGroundTruth(data as GroundTruthRow);
  },

  async createExport(
    input: {
      projectId: string;
      format: AnnotationExportFormat;
      itemCount: number;
      objectCount: number;
      manifest: Record<string, unknown>;
      storagePath?: string;
    },
    actor: Actor,
  ): Promise<AnnotationExportRecord> {
    const { data, error } = await supabase
      .from("annotation_exports")
      .insert({
        project_id: input.projectId,
        format: input.format,
        status: "generated",
        item_count: input.itemCount,
        object_count: input.objectCount,
        storage_path: input.storagePath ?? null,
        manifest: input.manifest,
        generated_by: actor.id ?? null,
        created_by: actor.id ?? null,
      })
      .select(EXPORT_COLUMNS)
      .single();
    if (error) throw error;
    return toExport(data as AnnotationExportRow);
  },
};
