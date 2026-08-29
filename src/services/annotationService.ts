import type { Actor } from "./crudService";
import type {
  AnnotationBoundingBox, AnnotationExportFormat, AnnotationExportRecord, AnnotationItem, AnnotationObject,
  AnnotationPoint, AnnotationProject, AnnotationReview, AnnotationReviewDecision, GroundTruthRecord,
} from "../types";

export interface AnnotationWorkspaceData {
  annotationProjects: AnnotationProject[];
  annotationItems: AnnotationItem[];
  annotationObjects: AnnotationObject[];
  annotationReviews: AnnotationReview[];
  groundTruthRecords: GroundTruthRecord[];
  annotationExports: AnnotationExportRecord[];
}

function unavailable(): Error {
  return new Error("This legacy per-object action is not part of the Laravel item-replacement contract. Use the Training Data workspace to replace an item's complete annotation set.");
}

export const annotationService = {
  async listAll(): Promise<AnnotationWorkspaceData> {
    return { annotationProjects: [], annotationItems: [], annotationObjects: [], annotationReviews: [], groundTruthRecords: [], annotationExports: [] };
  },
  async createProject(_project: Omit<AnnotationProject, "id" | "createdBy">, _actor: Actor): Promise<AnnotationProject> { throw unavailable(); },
  async createItem(_item: Omit<AnnotationItem, "id" | "createdBy">, _actor: Actor): Promise<AnnotationItem> { throw unavailable(); },
  async updateItem(_id: string, _patch: Partial<Omit<AnnotationItem, "id" | "projectId" | "createdBy">>): Promise<void> { throw unavailable(); },
  async createObject(_object: Omit<AnnotationObject, "id" | "createdBy">, _actor: Actor): Promise<AnnotationObject> { throw unavailable(); },
  async updateObject(_id: string, _patch: Partial<Omit<AnnotationObject, "id" | "itemId" | "createdBy">>): Promise<void> { throw unavailable(); },
  async deleteObject(_id: string): Promise<void> { throw unavailable(); },
  async createReview(_objectId: string, _input: { decision: AnnotationReviewDecision; correctedLabel?: string; correctedBbox?: AnnotationBoundingBox; correctedPolygon?: AnnotationPoint[]; notes: string }, _actor: Actor): Promise<AnnotationReview> { throw unavailable(); },
  async createGroundTruth(_record: Omit<GroundTruthRecord, "id" | "createdBy">, _actor: Actor): Promise<GroundTruthRecord> { throw unavailable(); },
  async createExport(_input: { projectId: string; format: AnnotationExportFormat; itemCount: number; objectCount: number; manifest: Record<string, unknown>; storagePath?: string }, _actor: Actor): Promise<AnnotationExportRecord> { throw unavailable(); },
};
