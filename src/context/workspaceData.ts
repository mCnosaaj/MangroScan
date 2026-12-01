import { batteryPacksService } from "../services/batteryPacksService";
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
import type { PermissionCode } from "../lib/authz";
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

interface WorkspaceLoaders {
  missions: () => Promise<Mission[]>;
  surveySites: () => Promise<SurveySite[]>;
  drones: () => Promise<Drone[]>;
  sensors: () => Promise<Sensor[]>;
  batteryPacks: () => Promise<BatteryPack[]>;
  flightSessions: () => Promise<FlightSession[]>;
  checklists: () => Promise<Checklist[]>;
  validationSessions: () => Promise<ValidationSession[]>;
  reports: () => Promise<Report[]>;
  speciesReferences: () => Promise<SpeciesReference[]>;
  growthModels: () => Promise<GrowthModel[]>;
  capturedAssets: () => Promise<CapturedAsset[]>;
  processingJobs: () => Promise<ProcessingJob[]>;
  treeObservations: () => Promise<TreeObservation[]>;
}

const workspaceLoaders: WorkspaceLoaders = {
  missions: () => missionsService.list(),
  surveySites: () => surveySitesService.list(),
  drones: () => dronesService.list(),
  sensors: () => sensorsService.list(),
  batteryPacks: () => batteryPacksService.list(),
  flightSessions: () => flightSessionsService.list(),
  checklists: () => flightSessionsService.listChecklists(),
  validationSessions: () => validationSessionsService.list(),
  reports: () => reportsService.list(),
  speciesReferences: () => speciesReferencesService.list(),
  growthModels: () => growthModelsService.list(),
  capturedAssets: () => capturedAssetsService.list(),
  processingJobs: () => processingJobsService.list(),
  treeObservations: () => treeObservationsService.list(),
};

export interface HardwareWorkspaceData {
  drones: Drone[];
  sensors: Sensor[];
  batteryPacks: BatteryPack[];
}

function createAllowedLoader(permissions: readonly PermissionCode[], errors: string[]) {
  return async <T,>(
    permission: PermissionCode,
    request: () => Promise<T>,
    fallback: T,
    message: string,
  ): Promise<T> => {
    if (!permissions.includes(permission)) return fallback;
    try {
      return await request();
    } catch {
      errors.push(message);
      return fallback;
    }
  };
}

export async function loadHardwareWorkspaceData(
  permissions: readonly PermissionCode[],
  loaders: WorkspaceLoaders = workspaceLoaders,
): Promise<{ data: HardwareWorkspaceData; errors: string[] }> {
  const errors: string[] = [];
  const allowed = createAllowedLoader(permissions, errors);
  const [drones, sensors, batteryPacks] = await Promise.all([
    allowed("drones.read", loaders.drones, [] as Drone[], "Could not load drones."),
    allowed("sensors.manage", loaders.sensors, [] as Sensor[], "Could not load sensors."),
    allowed("batteries.read", loaders.batteryPacks, [] as BatteryPack[], "Could not load battery packs."),
  ]);
  return { data: { drones, sensors, batteryPacks }, errors };
}

export async function loadWorkspaceData(
  permissions: readonly PermissionCode[],
  loaders: WorkspaceLoaders = workspaceLoaders,
): Promise<{ data: WorkspaceData; errors: string[] }> {
  const errors: string[] = [];
  const allowed = createAllowedLoader(permissions, errors);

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
    processingJobs,
    treeObservations,
  ] = await Promise.all([
    allowed("missions.read", loaders.missions, [] as Mission[], "Could not load missions."),
    allowed("sites.read", loaders.surveySites, [] as SurveySite[], "Could not load survey sites."),
    allowed("drones.read", loaders.drones, [] as Drone[], "Could not load drones."),
    allowed("sensors.manage", loaders.sensors, [] as Sensor[], "Could not load sensors."),
    allowed("batteries.read", loaders.batteryPacks, [] as BatteryPack[], "Could not load battery packs."),
    allowed("flights.read", loaders.flightSessions, [] as FlightSession[], "Could not load flight sessions."),
    allowed("flights.read", loaders.checklists, [] as Checklist[], "Could not load checklists."),
    allowed("validation.read", loaders.validationSessions, [] as ValidationSession[], "Could not load validation sessions."),
    allowed("reports.read", loaders.reports, [] as Report[], "Could not load reports."),
    allowed("species.manage", loaders.speciesReferences, [] as SpeciesReference[], "Could not load species references."),
    allowed("species.manage", loaders.growthModels, [] as GrowthModel[], "Could not load growth models."),
    allowed("media.read", loaders.capturedAssets, [] as CapturedAsset[], "Could not load captured assets."),
    allowed("processing_jobs.manage", loaders.processingJobs, [] as ProcessingJob[], "Could not load processing jobs."),
    allowed("results.read", loaders.treeObservations, [] as TreeObservation[], "Could not load tree observations."),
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
      annotationProjects: [],
      annotationItems: [],
      annotationObjects: [],
      annotationReviews: [],
      groundTruthRecords: [],
      annotationExports: [],
      processingJobs,
      treeObservations,
    },
    errors,
  };
}
