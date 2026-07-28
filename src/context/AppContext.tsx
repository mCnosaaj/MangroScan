import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { AiServiceError, classifySpeciesImage, type PlantOrgan } from "../services/aiService";
import { annotationService } from "../services/annotationService";
import { capturedAssetsService } from "../services/capturedAssetsService";
import type { Actor } from "../services/crudService";
import { dronesService } from "../services/dronesService";
import { droneTelemetryService } from "../services/droneTelemetryService";
import { flightSessionsService } from "../services/flightSessionsService";
import { missionsService } from "../services/missionsService";
import { processingJobsService } from "../services/processingJobsService";
import { reportsService } from "../services/reportsService";
import { exportedFilesService } from "../services/exportedFilesService";
import { sensorsService } from "../services/sensorsService";
import { settingsService } from "../services/settingsService";
import { growthModelsService, speciesReferencesService } from "../services/speciesReferencesService";
import { surveySitesService } from "../services/surveySitesService";
import { treeObservationsService } from "../services/treeObservationsService";
import { validationSessionsService } from "../services/validationSessionsService";
import { defaultSettings, initialNotifications } from "../data/mockData";
import { emptyWorkspaceData, loadWorkspaceData, type WorkspaceData } from "./workspaceData";
import type {
  AnnotationExportFormat,
  AnnotationExportRecord,
  AnnotationItem,
  AnnotationObject,
  AnnotationProject,
  AnnotationReview,
  BatteryPack,
  CapturedAsset,
  Checklist,
  DashboardSettings,
  Drone,
  DroneTelemetry,
  ExportedFileRecord,
  FlightSession,
  GrowthModel,
  GroundTruthRecord,
  Mission,
  MissionStatus,
  Notification,
  ProcessingJob,
  Report,
  Sensor,
  SpeciesReference,
  SurveySite,
  TreeObservation,
  ValidationSession,
} from "../types";
import { nowIso } from "../utils/date";
import { useAuth } from "./AuthContext";

interface ToastMessage { id: number; message: string; type: "success" | "error" | "info"; }
interface StartProcessingJobInput { missionCode: string; targetTreeCode: string; image: File; organ?: PlantOrgan; }
interface StartUploadInput { file: File; flightCode: string; entity: CapturedAsset["entity"]; fileType: string; location: string; altitude?: number; resolution?: string; }
interface AnnotationImageUploadInput { file: File; flightCode: string; fileType: string; location: string; resolution: string; altitude?: number; }
type NewAnnotationProject = Omit<AnnotationProject, "id" | "createdBy">;
type NewAnnotationItem = Omit<AnnotationItem, "id" | "createdBy">;
type NewAnnotationObject = Omit<AnnotationObject, "id" | "createdBy">;
type NewGroundTruthRecord = Omit<GroundTruthRecord, "id" | "createdBy">;

interface AppContextValue {
  dataLoading: boolean;
  missions: Mission[]; drones: Drone[]; droneTelemetry: DroneTelemetry[]; notifications: Notification[]; settings: DashboardSettings;
  processingJobs: ProcessingJob[]; treeObservations: TreeObservation[];
  surveySites: SurveySite[]; sensors: Sensor[]; batteryPacks: BatteryPack[];
  flightSessions: FlightSession[]; checklists: Checklist[];
  validationSessions: ValidationSession[]; reports: Report[]; exportedFiles: ExportedFileRecord[];
  speciesReferences: SpeciesReference[]; growthModels: GrowthModel[];
  capturedAssets: CapturedAsset[];
  annotationProjects: AnnotationProject[]; annotationItems: AnnotationItem[]; annotationObjects: AnnotationObject[];
  annotationReviews: AnnotationReview[]; groundTruthRecords: GroundTruthRecord[]; annotationExports: AnnotationExportRecord[];
  toast: ToastMessage | null; isMissionModalOpen: boolean;

  addMission: (mission: Mission) => void; updateMission: (mission: Mission) => void;
  deleteMission: (id: string) => void;
  transitionMission: (id: string, status: MissionStatus, reason: string, newDate?: string) => void;

  addSite: (site: SurveySite) => void;
  addDrone: (drone: Drone) => void; toggleDroneMaintenance: (id: string) => void;
  addSensor: (sensor: Sensor) => void;
  addFlightSession: (session: FlightSession) => void;
  resolveChecklistIssue: (checklistId: string, notes: string) => void;
  addValidationSession: (session: ValidationSession) => void;
  correctTreeValidation: (treeId: string, status: string) => void;
  addReport: (report: Report) => void;
  updateReport: (report: Report) => void;
  deleteReport: (id: string) => void;
  addExportedFileRecord: (record: ExportedFileRecord) => void;
  addSpecies: (species: Omit<SpeciesReference, "id">) => void;
  addGrowthModel: (model: Omit<GrowthModel, "id">) => void;
  uploadCapturedAsset: (input: StartUploadInput) => void;
  uploadAnnotationImage: (input: AnnotationImageUploadInput) => Promise<CapturedAsset>;
  retryCapturedAssetUpload: (id: string) => void;
  updateCapturedAssetQuality: (id: string, quality: CapturedAsset["qualityStatus"]) => void;
  createAnnotationProject: (project: NewAnnotationProject) => Promise<AnnotationProject | null>;
  createAnnotationItem: (item: NewAnnotationItem) => Promise<AnnotationItem | null>;
  updateAnnotationItem: (id: string, patch: Partial<Omit<AnnotationItem, "id" | "projectId" | "createdBy">>) => Promise<void>;
  createAnnotationObject: (object: NewAnnotationObject) => Promise<AnnotationObject | null>;
  updateAnnotationObject: (id: string, patch: Partial<Omit<AnnotationObject, "id" | "itemId" | "createdBy">>) => Promise<void>;
  deleteAnnotationObject: (id: string) => Promise<void>;
  reviewAnnotationObject: (objectId: string, decision: AnnotationReview["decision"], notes: string, correctedLabel?: string) => Promise<void>;
  createGroundTruthRecord: (record: NewGroundTruthRecord) => Promise<GroundTruthRecord | null>;
  recordAnnotationExport: (input: { projectId: string; format: AnnotationExportFormat; itemCount: number; objectCount: number; manifest: Record<string, unknown> }) => Promise<AnnotationExportRecord | null>;

  updateSettings: (settings: DashboardSettings) => void;
  markNotificationsRead: () => void; showToast: (message: string, type?: ToastMessage["type"]) => void;
  closeToast: () => void; openMissionModal: () => void; closeMissionModal: () => void;
  startProcessingJob: (input: StartProcessingJobInput) => void; retryProcessingJob: (id: string) => void;
}
const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: PropsWithChildren) {
  const { user, profile } = useAuth();
  const [missions, setMissions] = useState<Mission[]>([]);
  const [settings, setSettings] = useState<DashboardSettings>(defaultSettings);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [processingJobs, setProcessingJobs] = useState<ProcessingJob[]>([]);
  const [treeObservations, setTreeObservations] = useState<TreeObservation[]>([]);

  const [surveySites, setSurveySites] = useState<SurveySite[]>([]);
  const [drones, setDrones] = useState<Drone[]>([]);
  const [droneTelemetry, setDroneTelemetry] = useState<DroneTelemetry[]>([]);
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [batteryPacks, setBatteryPacks] = useState<BatteryPack[]>([]);
  const [flightSessions, setFlightSessions] = useState<FlightSession[]>([]);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [validationSessions, setValidationSessions] = useState<ValidationSession[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [exportedFiles, setExportedFiles] = useState<ExportedFileRecord[]>([]);
  const [speciesReferences, setSpeciesReferences] = useState<SpeciesReference[]>([]);
  const [growthModels, setGrowthModels] = useState<GrowthModel[]>([]);
  const [capturedAssets, setCapturedAssets] = useState<CapturedAsset[]>([]);
  const [annotationProjects, setAnnotationProjects] = useState<AnnotationProject[]>([]);
  const [annotationItems, setAnnotationItems] = useState<AnnotationItem[]>([]);
  const [annotationObjects, setAnnotationObjects] = useState<AnnotationObject[]>([]);
  const [annotationReviews, setAnnotationReviews] = useState<AnnotationReview[]>([]);
  const [groundTruthRecords, setGroundTruthRecords] = useState<GroundTruthRecord[]>([]);
  const [annotationExports, setAnnotationExports] = useState<AnnotationExportRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isMissionModalOpen, setMissionModalOpen] = useState(false);
  const pendingImages = useRef(new Map<string, { image: File; organ?: PlantOrgan }>()).current;
  const pendingUploads = useRef(new Map<string, File>()).current;

  const actor: Actor = { id: user?.id, name: profile?.name || "Unknown user" };

  const flash = (message: string, type: ToastMessage["type"] = "success") => setToast({ id: Date.now(), message, type });
  const applyWorkspaceData = (data: WorkspaceData) => {
    setMissions(data.missions);
    setSurveySites(data.surveySites);
    setDrones(data.drones);
    setSensors(data.sensors);
    setBatteryPacks(data.batteryPacks);
    setFlightSessions(data.flightSessions);
    setChecklists(data.checklists);
    setValidationSessions(data.validationSessions);
    setReports(data.reports);
    setSpeciesReferences(data.speciesReferences);
    setGrowthModels(data.growthModels);
    setCapturedAssets(data.capturedAssets);
    setAnnotationProjects(data.annotationProjects);
    setAnnotationItems(data.annotationItems);
    setAnnotationObjects(data.annotationObjects);
    setAnnotationReviews(data.annotationReviews);
    setGroundTruthRecords(data.groundTruthRecords);
    setAnnotationExports(data.annotationExports);
    setProcessingJobs(data.processingJobs);
    setTreeObservations(data.treeObservations);
  };

  useEffect(() => { document.documentElement.dataset.theme = settings.theme; document.documentElement.dataset.compact = String(settings.compactMode); }, [settings]);
  useEffect(() => { if (!toast) return; const timeout = window.setTimeout(() => setToast(null), 3500); return () => window.clearTimeout(timeout); }, [toast]);

  useEffect(() => {
    if (!user) { setSettings(defaultSettings); return; }
    settingsService
      .get(user.id)
      .then((loaded) => {
        if (loaded) setSettings(loaded);
        else settingsService.upsert(user.id, defaultSettings).catch(() => undefined);
      })
      .catch(() => flash("Could not load settings from Supabase.", "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!user) {
      applyWorkspaceData(emptyWorkspaceData());
      setDataLoading(false);
      return;
    }
    let cancelled = false;

    setDataLoading(true);
    loadWorkspaceData()
      .then(({ data, errors }) => {
        if (cancelled) return;
        applyWorkspaceData(data);
        exportedFilesService.list().then(setExportedFiles).catch(() => undefined);
        errors.forEach((message) => flash(message, "error"));
      })
      .finally(() => {
        if (!cancelled) setDataLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!user) {
      setDroneTelemetry([]);
      return;
    }

    const upsertTelemetry = (incoming: DroneTelemetry) => {
      setDroneTelemetry((current) => {
        const existing = current.find((item) => item.droneId === incoming.droneId);
        if (existing && Date.parse(existing.lastSeenAt) > Date.parse(incoming.lastSeenAt)) return current;
        return [incoming, ...current.filter((item) => item.droneId !== incoming.droneId)];
      });
      setDrones((current) => current.map((drone) =>
        drone.id === incoming.droneId
          ? { ...drone, battery: Math.round(incoming.battery), lastSync: incoming.lastSeenAt }
          : drone,
      ));
    };

    const unsubscribe = droneTelemetryService.subscribe(
      upsertTelemetry,
      (droneId) => setDroneTelemetry((current) => current.filter((item) => item.droneId !== droneId)),
    );

    droneTelemetryService
      .list()
      .then((items) => items.forEach(upsertTelemetry))
      .catch(() => flash("Could not load live drone telemetry.", "error"));

    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const reloadMissions = () =>
    missionsService.list().then(setMissions).catch(() => flash("Could not refresh missions.", "error"));
  const reloadAnnotations = () =>
    annotationService
      .listAll()
      .then((workspace) => {
        setAnnotationProjects(workspace.annotationProjects);
        setAnnotationItems(workspace.annotationItems);
        setAnnotationObjects(workspace.annotationObjects);
        setAnnotationReviews(workspace.annotationReviews);
        setGroundTruthRecords(workspace.groundTruthRecords);
        setAnnotationExports(workspace.annotationExports);
      })
      .catch(() => flash("Could not refresh annotation workspace.", "error"));

  const summarizeCandidates = (candidates: { scientificName: string; commonName?: string; confidence: number }[]) =>
    candidates.slice(0, 5).map((candidate, index) => ({
      rank: index + 1,
      scientificName: candidate.scientificName,
      commonName: candidate.commonName,
      confidence: candidate.confidence,
    }));

  const runProcessingJob = async (jobId: string, targetTreeCode: string, image: File, organ?: PlantOrgan) => {
    setProcessingJobs((current) => current.map((j) => (j.id === jobId ? { ...j, status: "running", progress: 40 } : j)));
    try {
      await processingJobsService.update(jobId, { status: "running", progress: 40, errorMessage: null }, actor);
      const result = await classifySpeciesImage(image, { organ });
      const top = result.candidates[0];
      if (!top) throw new AiServiceError("Pl@ntNet returned no species candidates for this image.");

      const commonName = top.commonName ?? "";
      await treeObservationsService.updateClassification(
        targetTreeCode,
        {
          finalSpecies: top.scientificName,
          commonName,
          classificationConfidence: top.confidence,
        },
        actor,
      );
      setTreeObservations((current) =>
        current.map((t) =>
          t.treeCode === targetTreeCode
            ? { ...t, finalSpecies: top.scientificName, commonName: commonName || t.commonName, classificationConfidence: top.confidence }
            : t,
        ),
      );
      const completedAt = nowIso();
      const candidateSummary = summarizeCandidates(result.candidates);
      const candidateText = candidateSummary
        .map((candidate) => `#${candidate.rank} ${candidate.scientificName} ${candidate.confidence.toFixed(1)}%`)
        .join("; ");
      const outputSummary = `${top.scientificName} - ${top.confidence.toFixed(1)}% (Pl@ntNet interim classifier). Top candidates: ${candidateText}`;
      await processingJobsService.update(
        jobId,
        {
          status: "completed",
          progress: 100,
          completedAt,
          outputSummary,
          provider: result.provider,
          candidateSummary,
          errorMessage: null,
        },
        actor,
      );
      setProcessingJobs((current) =>
        current.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: "completed",
                progress: 100,
                completedAt,
                outputSummary,
                provider: result.provider,
                candidateSummary,
              }
            : j,
        ),
      );
      flash(`Classification complete for ${targetTreeCode}.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Classification failed.";
      await processingJobsService.update(jobId, { status: "failed", errorMessage: message }, actor).catch(() => undefined);
      setProcessingJobs((current) => current.map((j) => (j.id === jobId ? { ...j, status: "failed", errorMessage: message } : j)));
      flash(message, "error");
    }
  };

  const value = useMemo<AppContextValue>(() => ({
    dataLoading, missions, drones, droneTelemetry, notifications, settings, processingJobs, treeObservations, toast, isMissionModalOpen,
    surveySites, sensors, batteryPacks, flightSessions, checklists, validationSessions, reports, exportedFiles,
    speciesReferences, growthModels, capturedAssets,
    annotationProjects, annotationItems, annotationObjects, annotationReviews, groundTruthRecords, annotationExports,

    addMission: (mission) => {
      missionsService.create(mission, user?.id, actor.name).then(() => { setMissionModalOpen(false); flash(`${mission.code} created.`); return reloadMissions(); }).catch(() => flash("Could not create mission.", "error"));
    },
    updateMission: (mission) => {
      missionsService.update(mission, actor.name).then(() => { flash(`${mission.code} updated.`); return reloadMissions(); }).catch(() => flash("Could not update mission.", "error"));
    },
    deleteMission: (id) => {
      const mission = missions.find((m) => m.id === id);
      missionsService
        .remove(id, mission?.code ?? id, actor.name)
        .then(() => { setMissions((current) => current.filter((m) => m.id !== id)); flash(`${mission?.code ?? "Mission"} deleted.`); })
        .catch(() => flash("Could not delete mission.", "error"));
    },
    transitionMission: (id, status, reason, newDate) => {
      missionsService
        .transition(id, status, reason, profile?.name || "Unknown user", newDate)
        .then(() => { flash(`Mission marked ${status.replaceAll("_", " ")}.`, status === "failed" || status === "cancelled" ? "error" : "success"); return reloadMissions(); })
        .catch(() => flash("Could not update mission status.", "error"));
    },

    addSite: (site) => {
      surveySitesService.create(site, actor).then(() => surveySitesService.list().then((items) => { setSurveySites(items); flash(`${site.code} created.`); })).catch(() => flash("Could not create survey site.", "error"));
    },
    addDrone: (drone) => {
      dronesService.create(drone, actor).then(() => dronesService.list().then((items) => { setDrones(items); flash(`${drone.name} registered.`); })).catch(() => flash("Could not register drone.", "error"));
    },
    toggleDroneMaintenance: (id) => {
      const drone = drones.find((d) => d.id === id);
      if (!drone) return;
      const updated: Drone = {
        ...drone,
        status: drone.status === "maintenance" ? "available" : "maintenance",
        availability: drone.status === "maintenance" ? "Mission-ready" : "Unavailable",
      };
      setDrones((current) => current.map((d) => (d.id === id ? updated : d)));
      dronesService.update(updated, actor).then(() => flash("Equipment availability updated.")).catch(() => {
        setDrones((current) => current.map((d) => (d.id === id ? drone : d)));
        flash("Could not update drone status.", "error");
      });
    },
    addSensor: (sensor) => {
      sensorsService.create(sensor, actor).then(() => sensorsService.list().then((items) => { setSensors(items); flash(`${sensor.name} registered.`); })).catch(() => flash("Could not register sensor.", "error"));
    },
    addFlightSession: (session) => {
      flightSessionsService.create(session, actor).then(() => flightSessionsService.list().then((items) => { setFlightSessions(items); flash(`${session.code} created.`); })).catch(() => flash("Could not create flight session.", "error"));
    },
    resolveChecklistIssue: (checklistId, notes) => {
      flightSessionsService
        .resolveChecklistIssue(checklistId, notes, actor)
        .then(() => flightSessionsService.listChecklists().then((items) => { setChecklists(items); flash("Issue resolution recorded; checklist must be repeated.", "info"); }))
        .catch(() => flash("Could not record issue resolution.", "error"));
    },
    addValidationSession: (session) => {
      validationSessionsService.create(session, actor).then(() => validationSessionsService.list().then((items) => { setValidationSessions(items); flash(`${session.id} created.`); })).catch(() => flash("Could not create validation session.", "error"));
    },
    correctTreeValidation: (treeId, status) => {
      const previous = treeObservations.find((t) => t.id === treeId)?.validationStatus;
      setTreeObservations((current) => current.map((t) => (t.id === treeId ? { ...t, validationStatus: status } : t)));
      treeObservationsService.updateValidationStatus(treeId, status, actor).catch(() => {
        if (previous) setTreeObservations((current) => current.map((t) => (t.id === treeId ? { ...t, validationStatus: previous } : t)));
        flash("Could not update tree validation status.", "error");
      });
    },
    addReport: (report) => {
      setReports((prev) => [report, ...prev.filter((r) => r.id !== report.id)]);
      reportsService
        .create(report, actor)
        .then(() => reportsService.list().then((items) => { setReports(items); flash(`${report.title} created.`); }))
        .catch(() => flash("Report registered locally.", "info"));
    },
    updateReport: (report) => {
      setReports((prev) => prev.map((r) => (r.id === report.id ? report : r)));
      reportsService
        .update(report, actor)
        .then(() => reportsService.list().then((items) => { setReports(items); flash(`${report.title} updated.`); }))
        .catch(() => flash("Report updated locally.", "info"));
    },
    deleteReport: (id) => {
      setReports((prev) => prev.filter((r) => r.id !== id));
      reportsService
        .remove(id, actor)
        .then(() => flash("Report archived."))
        .catch(() => flash("Report archived locally.", "info"));
    },
    addExportedFileRecord: (record) => {
      setExportedFiles((prev) => [record, ...prev.filter((e) => e.id !== record.id)]);
    },
    addSpecies: (species) => {
      speciesReferencesService.create(species, actor).then(() => speciesReferencesService.list().then((items) => { setSpeciesReferences(items); flash(`${species.scientificName} added.`); })).catch(() => flash("Could not add species reference.", "error"));
    },
    addGrowthModel: (model) => {
      growthModelsService.create(model, actor).then(() => growthModelsService.list().then((items) => { setGrowthModels(items); flash(`${model.name} added.`); })).catch(() => flash("Could not add growth model.", "error"));
    },
    uploadCapturedAsset: (input) => {
      capturedAssetsService
        .upload(input, actor)
        .then(({ id, failed }) => {
          pendingUploads.set(id, input.file);
          if (failed) flash(`${input.file.name} failed to upload.`, "error");
          return capturedAssetsService.list().then(setCapturedAssets);
        })
        .catch(() => flash("Could not start upload.", "error"));
      flash(`Uploading ${input.file.name}...`, "info");
    },
    uploadAnnotationImage: async (input) => {
      flash(`Uploading ${input.file.name}...`, "info");
      const { id, failed, asset } = await capturedAssetsService.upload(
        {
          file: input.file,
          flightCode: input.flightCode,
          entity: "media_assets",
          fileType: input.fileType,
          location: input.location,
          altitude: input.altitude,
          resolution: input.resolution,
        },
        actor,
      );
      pendingUploads.set(id, input.file);
      const nextAsset = asset ?? (await capturedAssetsService.list()).find((candidate) => candidate.id === id);
      if (!nextAsset) throw new Error("The image was uploaded, but its metadata could not be loaded.");
      setCapturedAssets((current) => [nextAsset, ...current.filter((candidate) => candidate.id !== nextAsset.id)]);
      if (failed) {
        flash(`${input.file.name} failed to upload.`, "error");
        throw new Error("Supabase Storage rejected the upload.");
      }
      flash(`${input.file.name} uploaded.`);
      return nextAsset;
    },
    retryCapturedAssetUpload: (id) => {
      const asset = capturedAssets.find((a) => a.id === id);
      const file = pendingUploads.get(id);
      if (!asset || !file) {
        flash("The original browser file is no longer available. Open Upload Dataset and choose the file again.", "error");
        return;
      }
      capturedAssetsService
        .retryUpload(asset, file, actor)
        .then(({ failed }) => {
          flash(failed ? `${asset.fileName} failed again.` : `${asset.fileName} uploaded successfully.`, failed ? "error" : "success");
          return capturedAssetsService.list().then(setCapturedAssets);
        })
        .catch(() => flash("Retry failed.", "error"));
    },
    updateCapturedAssetQuality: (id, quality) => {
      const previous = capturedAssets.find((asset) => asset.id === id)?.qualityStatus;
      setCapturedAssets((current) => current.map((a) => (a.id === id ? { ...a, qualityStatus: quality } : a)));
      capturedAssetsService.updateQuality(id, quality, actor).then(() => flash("Quality status updated.")).catch(() => {
        if (previous) setCapturedAssets((current) => current.map((a) => (a.id === id ? { ...a, qualityStatus: previous } : a)));
        flash("Could not update quality status.", "error");
      });
    },
    createAnnotationProject: async (project) => {
      try {
        const created = await annotationService.createProject(project, actor);
        setAnnotationProjects((current) => [created, ...current.filter((candidate) => candidate.id !== created.id)]);
        flash(`${created.code} created.`);
        return created;
      } catch {
        flash("Could not create annotation project.", "error");
        return null;
      }
    },
    createAnnotationItem: async (item) => {
      try {
        const created = await annotationService.createItem(item, actor);
        setAnnotationItems((current) => [created, ...current.filter((candidate) => candidate.id !== created.id)]);
        flash(`${created.sourceImage || "Annotation item"} added.`);
        return created;
      } catch {
        flash("Could not add annotation item.", "error");
        return null;
      }
    },
    updateAnnotationItem: async (id, patch) => {
      const previous = annotationItems.find((item) => item.id === id);
      if (!previous) return;
      setAnnotationItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
      try {
        await annotationService.updateItem(id, patch);
        flash("Image metadata updated.");
      } catch {
        setAnnotationItems((current) => current.map((item) => (item.id === id ? previous : item)));
        flash("Could not update image metadata.", "error");
      }
    },
    createAnnotationObject: async (object) => {
      try {
        const created = await annotationService.createObject(object, actor);
        setAnnotationObjects((current) => [created, ...current.filter((candidate) => candidate.id !== created.id)]);
        setAnnotationItems((current) =>
          current.map((item) => (item.id === created.itemId ? { ...item, status: "pending_review" } : item)),
        );
        annotationService.updateItem(created.itemId, { status: "pending_review" }).catch(() => undefined);
        flash(`${created.label} label saved.`);
        return created;
      } catch {
        flash("Could not save annotation object.", "error");
        return null;
      }
    },
    updateAnnotationObject: async (id, patch) => {
      const previous = annotationObjects.find((object) => object.id === id);
      if (!previous) return;
      setAnnotationObjects((current) => current.map((object) => (object.id === id ? { ...object, ...patch } : object)));
      try {
        await annotationService.updateObject(id, patch);
        flash("Annotation object updated.");
      } catch {
        setAnnotationObjects((current) => current.map((object) => (object.id === id ? previous : object)));
        flash("Could not update annotation object.", "error");
      }
    },
    deleteAnnotationObject: async (id) => {
      const previous = annotationObjects;
      setAnnotationObjects((current) => current.filter((object) => object.id !== id));
      try {
        await annotationService.deleteObject(id);
        flash("Annotation object deleted.");
      } catch {
        setAnnotationObjects(previous);
        flash("Could not delete annotation object.", "error");
      }
    },
    reviewAnnotationObject: async (objectId, decision, notes, correctedLabel) => {
      const status: AnnotationObject["reviewStatus"] =
        decision === "approved" || decision === "rejected" || decision === "corrected" ? decision : "pending_review";
      try {
        const review = await annotationService.createReview(objectId, { decision, correctedLabel, notes }, actor);
        setAnnotationReviews((current) => [review, ...current]);
        setAnnotationObjects((current) =>
          current.map((object) =>
            object.id === objectId
              ? { ...object, reviewStatus: status, reviewerId: actor.id, label: correctedLabel || object.label }
              : object,
          ),
        );
        await annotationService.updateObject(objectId, {
          reviewStatus: status,
          reviewerId: actor.id,
          ...(correctedLabel ? { label: correctedLabel } : {}),
        });
        flash("Annotation review recorded.");
      } catch {
        flash("Could not record annotation review.", "error");
        reloadAnnotations();
      }
    },
    createGroundTruthRecord: async (record) => {
      try {
        const created = await annotationService.createGroundTruth(record, actor);
        setGroundTruthRecords((current) => [created, ...current.filter((candidate) => candidate.id !== created.id)]);
        if (created.annotationObjectId) {
          setAnnotationObjects((current) =>
            current.map((object) =>
              object.id === created.annotationObjectId
                ? { ...object, reviewStatus: "ground_truth", reviewerId: actor.id }
                : object,
            ),
          );
          annotationService.updateObject(created.annotationObjectId, { reviewStatus: "ground_truth" }).catch(() => undefined);
        }
        flash(`${created.fieldCode || "Ground truth"} recorded.`);
        return created;
      } catch {
        flash("Could not save ground-truth record.", "error");
        return null;
      }
    },
    recordAnnotationExport: async (input) => {
      try {
        const created = await annotationService.createExport(input, actor);
        setAnnotationExports((current) => [created, ...current]);
        flash(`${created.format.toUpperCase()} export recorded.`);
        return created;
      } catch {
        flash("Could not record annotation export.", "error");
        return null;
      }
    },

    updateSettings: (next) => {
      const previous = settings;
      setSettings(next);
      if (user) settingsService.upsert(user.id, next).then(() => flash("MangroScan settings saved.")).catch(() => {
        setSettings(previous);
        flash("Could not save settings.", "error");
      });
      else flash("MangroScan settings saved.");
    },
    markNotificationsRead: () => setNotifications((current) => current.map((n) => ({ ...n, read: true }))),
    showToast: flash, closeToast: () => setToast(null), openMissionModal: () => setMissionModalOpen(true), closeMissionModal: () => setMissionModalOpen(false),
    startProcessingJob: ({ missionCode, targetTreeCode, image, organ }) => {
      const id = `job-${Date.now()}`;
      const job: ProcessingJob = {
        id,
        missionCode,
        jobType: "Species classification",
        status: "queued",
        runType: "species_classification",
        modelVersion: "plantnet-interim",
        progress: 0,
        inputSummary: `Target tree ${targetTreeCode} - organ: ${organ ?? "leaf"}`,
        outputSummary: "Awaiting classification",
        startedAt: nowIso(),
        parameters: `organ=${organ ?? "leaf"}`,
        targetTreeCode,
        provider: "plantnet",
        candidateSummary: [],
      };
      processingJobsService
        .create(job, actor)
        .then(() => {
          pendingImages.set(id, { image, organ });
          setProcessingJobs((current) => [job, ...current]);
          runProcessingJob(id, targetTreeCode, image, organ);
        })
        .catch(() => flash("Could not create processing job.", "error"));
    },
    retryProcessingJob: (id) => {
      const job = processingJobs.find((j) => j.id === id);
      const pending = pendingImages.get(id);
      if (!job?.targetTreeCode || !pending) {
        flash("The original browser image is no longer available. Start a new processing job and select the image again.", "error");
        return;
      }
      const targetTreeCode = job.targetTreeCode;
      processingJobsService
        .update(id, { status: "queued", progress: 0, errorMessage: null, candidateSummary: [] }, actor)
        .then(() => {
          setProcessingJobs((current) => current.map((j) => (j.id === id ? { ...j, status: "queued", progress: 0, errorMessage: undefined, candidateSummary: [] } : j)));
          runProcessingJob(id, targetTreeCode, pending.image, pending.organ);
        })
        .catch(() => flash("Could not retry processing job.", "error"));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [
    dataLoading, drones, droneTelemetry, isMissionModalOpen, missions, notifications, processingJobs, profile, settings, toast, treeObservations, user,
    surveySites, sensors, batteryPacks, flightSessions, checklists, validationSessions, reports, exportedFiles, speciesReferences, growthModels, capturedAssets,
    annotationProjects, annotationItems, annotationObjects, annotationReviews, groundTruthRecords, annotationExports,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
export function useApp() { const context = useContext(AppContext); if (!context) throw new Error("useApp must be used within AppProvider"); return context; }
