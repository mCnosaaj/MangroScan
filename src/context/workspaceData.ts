import { batteryPacksService } from "../services/batteryPacksService";
import { annotationService } from "../services/annotationService";
import { capturedAssetsService } from "../services/capturedAssetsService";
import { dronesService } from "../services/dronesService";
import { flightSessionsService } from "../services/flightSessionsService";
import { missionsService } from "../services/missionsService";
import { processingJobsService } from "../services/processingJobsService";
import { reportsService } from "../services/reportsService";
import { sensorsService } from "../services/sensorsService";
import { growthModelsService, speciesReferencesService } from "../services/speciesReferencesService";
import { surveySitesService } from "../services/surveySitesService";
import { treeObservationsService } from "../services/treeObservationsService";
import { validationSessionsService } from "../services/validationSessionsService";
import type {
  BatteryPack,
  AnnotationExportRecord,
  AnnotationItem,
  AnnotationObject,
  AnnotationProject,
  AnnotationReview,
  CapturedAsset,
  Checklist,
  Drone,
  FlightSession,
  GrowthModel,
  GroundTruthRecord,
  Mission,
  ProcessingJob,
  Report,
  Sensor,
  SpeciesReference,
  SurveySite,
  TreeObservation,
  ValidationSession,
} from "../types";

export interface WorkspaceData {
  missions: Mission[];
  surveySites: SurveySite[];
  drones: Drone[];
  sensors: Sensor[];
  batteryPacks: BatteryPack[];
  flightSessions: FlightSession[];
  checklists: Checklist[];
  validationSessions: ValidationSession[];
  reports: Report[];
  speciesReferences: SpeciesReference[];
  growthModels: GrowthModel[];
  capturedAssets: CapturedAsset[];
  annotationProjects: AnnotationProject[];
  annotationItems: AnnotationItem[];
  annotationObjects: AnnotationObject[];
  annotationReviews: AnnotationReview[];
  groundTruthRecords: GroundTruthRecord[];
  annotationExports: AnnotationExportRecord[];
  processingJobs: ProcessingJob[];
  treeObservations: TreeObservation[];
}

export function emptyWorkspaceData(): WorkspaceData {
  return {
    missions: [],
    surveySites: [],
    drones: [],
    sensors: [],
    batteryPacks: [],
    flightSessions: [],
    checklists: [],
    validationSessions: [],
    reports: [],
    speciesReferences: [],
    growthModels: [],
    capturedAssets: [],
    annotationProjects: [],
    annotationItems: [],
    annotationObjects: [],
    annotationReviews: [],
    groundTruthRecords: [],
    annotationExports: [],
    processingJobs: [],
    treeObservations: [],
  };
}

export async function loadWorkspaceData(): Promise<{ data: WorkspaceData; errors: string[] }> {
  const errors: string[] = [];
  const load = async <T,>(request: Promise<T>, fallback: T, message: string): Promise<T> => {
    try {
      return await request;
    } catch {
      errors.push(message);
      return fallback;
    }
  };

  const [
    missions,
    surveySites,
    drones,
    sensors,
    batteryPacks,
    flightSessions,
    checklists,
    validationSessions,
    reports,
    speciesReferences,
    growthModels,
    capturedAssets,
    annotationWorkspace,
    processingJobs,
    treeObservations,
  ] = await Promise.all([
    load(missionsService.list(), [] as Mission[], "Could not load missions from Supabase."),
    load(surveySitesService.list(), [] as SurveySite[], "Could not load survey sites."),
    load(dronesService.list(), [] as Drone[], "Could not load drones."),
    load(sensorsService.list(), [] as Sensor[], "Could not load sensors."),
    load(batteryPacksService.list(), [] as BatteryPack[], "Could not load battery packs."),
    load(flightSessionsService.list(), [] as FlightSession[], "Could not load flight sessions."),
    load(flightSessionsService.listChecklists(), [] as Checklist[], "Could not load checklists."),
    load(validationSessionsService.list(), [] as ValidationSession[], "Could not load validation sessions."),
    load(reportsService.list(), [] as Report[], "Could not load reports."),
    load(speciesReferencesService.list(), [] as SpeciesReference[], "Could not load species references."),
    load(growthModelsService.list(), [] as GrowthModel[], "Could not load growth models."),
    load(capturedAssetsService.list(), [] as CapturedAsset[], "Could not load captured assets."),
    load(annotationService.listAll(), {
      annotationProjects: [],
      annotationItems: [],
      annotationObjects: [],
      annotationReviews: [],
      groundTruthRecords: [],
      annotationExports: [],
    }, "Could not load annotation workspace."),
    load(processingJobsService.list(), [] as ProcessingJob[], "Could not load processing jobs."),
    load(treeObservationsService.list(), [] as TreeObservation[], "Could not load tree observations."),
  ]);

  return {
    data: {
      missions,
      surveySites,
      drones,
      sensors,
      batteryPacks,
      flightSessions,
      checklists,
      validationSessions,
      reports,
      speciesReferences,
      growthModels,
      capturedAssets,
      ...annotationWorkspace,
      processingJobs,
      treeObservations,
    },
    errors,
  };
}
