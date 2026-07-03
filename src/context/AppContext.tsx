import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { AiServiceError, classifySpeciesImage, type PlantOrgan } from "../services/aiService";
import { batteryPacksService } from "../services/batteryPacksService";
import { capturedAssetsService } from "../services/capturedAssetsService";
import type { Actor } from "../services/crudService";
import { dronesService } from "../services/dronesService";
import { droneTelemetryService } from "../services/droneTelemetryService";
import { flightSessionsService } from "../services/flightSessionsService";
import { missionsService } from "../services/missionsService";
import { reportsService } from "../services/reportsService";
import { sensorsService } from "../services/sensorsService";
import { settingsService } from "../services/settingsService";
import { growthModelsService, speciesReferencesService } from "../services/speciesReferencesService";
import { surveySitesService } from "../services/surveySitesService";
import { validationSessionsService } from "../services/validationSessionsService";
import {
  defaultSettings,
  initialNotifications,
  processingJobs as initialProcessingJobs,
  treeObservations as initialTreeObservations,
} from "../data/mockData";
import type {
  BatteryPack,
  CapturedAsset,
  Checklist,
  DashboardSettings,
  Drone,
  DroneTelemetry,
  FlightSession,
  GrowthModel,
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
import { useAuth } from "./AuthContext";

interface ToastMessage { id: number; message: string; type: "success" | "error" | "info"; }
interface StartProcessingJobInput { missionCode: string; targetTreeCode: string; image: File; organ?: PlantOrgan; }
interface StartUploadInput { file: File; flightCode: string; entity: CapturedAsset["entity"]; fileType: string; location: string; altitude?: number; resolution?: string; }

interface AppContextValue {
  missions: Mission[]; drones: Drone[]; droneTelemetry: DroneTelemetry[]; notifications: Notification[]; settings: DashboardSettings;
  processingJobs: ProcessingJob[]; treeObservations: TreeObservation[];
  surveySites: SurveySite[]; sensors: Sensor[]; batteryPacks: BatteryPack[];
  flightSessions: FlightSession[]; checklists: Checklist[];
  validationSessions: ValidationSession[]; reports: Report[];
  speciesReferences: SpeciesReference[]; growthModels: GrowthModel[];
  capturedAssets: CapturedAsset[];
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
  addSpecies: (species: Omit<SpeciesReference, "id">) => void;
  addGrowthModel: (model: Omit<GrowthModel, "id">) => void;
  uploadCapturedAsset: (input: StartUploadInput) => void;
  retryCapturedAssetUpload: (id: string) => void;
  updateCapturedAssetQuality: (id: string, quality: CapturedAsset["qualityStatus"]) => void;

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
  const [processingJobs, setProcessingJobs] = useState<ProcessingJob[]>(initialProcessingJobs);
  const [treeObservations, setTreeObservations] = useState<TreeObservation[]>(initialTreeObservations);

  const [surveySites, setSurveySites] = useState<SurveySite[]>([]);
  const [drones, setDrones] = useState<Drone[]>([]);
  const [droneTelemetry, setDroneTelemetry] = useState<DroneTelemetry[]>([]);
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [batteryPacks, setBatteryPacks] = useState<BatteryPack[]>([]);
  const [flightSessions, setFlightSessions] = useState<FlightSession[]>([]);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [validationSessions, setValidationSessions] = useState<ValidationSession[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [speciesReferences, setSpeciesReferences] = useState<SpeciesReference[]>([]);
  const [growthModels, setGrowthModels] = useState<GrowthModel[]>([]);
  const [capturedAssets, setCapturedAssets] = useState<CapturedAsset[]>([]);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isMissionModalOpen, setMissionModalOpen] = useState(false);
  const pendingImages = useRef(new Map<string, { image: File; organ?: PlantOrgan }>()).current;
  const pendingUploads = useRef(new Map<string, File>()).current;

  const actor: Actor = { id: user?.id, name: profile?.name || "Unknown user" };

  const flash = (message: string, type: ToastMessage["type"] = "success") => setToast({ id: Date.now(), message, type });

  useEffect(() => { document.documentElement.dataset.theme = settings.theme; document.documentElement.dataset.compact = String(settings.compactMode); }, [settings]);
  useEffect(() => { if (!toast) return; const timeout = window.setTimeout(() => setToast(null), 3500); return () => window.clearTimeout(timeout); }, [toast]);

  useEffect(() => {
    if (!user) { setMissions([]); return; }
    missionsService.list().then(setMissions).catch(() => flash("Could not load missions from Supabase.", "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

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
      setSurveySites([]); setDrones([]); setSensors([]); setBatteryPacks([]);
      setFlightSessions([]); setChecklists([]); setValidationSessions([]);
      setReports([]); setSpeciesReferences([]); setGrowthModels([]); setCapturedAssets([]);
      return;
    }
    surveySitesService.list().then(setSurveySites).catch(() => flash("Could not load survey sites.", "error"));
    dronesService.list().then(setDrones).catch(() => flash("Could not load drones.", "error"));
    sensorsService.list().then(setSensors).catch(() => flash("Could not load sensors.", "error"));
    batteryPacksService.list().then(setBatteryPacks).catch(() => flash("Could not load battery packs.", "error"));
    flightSessionsService.list().then(setFlightSessions).catch(() => flash("Could not load flight sessions.", "error"));
    flightSessionsService.listChecklists().then(setChecklists).catch(() => flash("Could not load checklists.", "error"));
    validationSessionsService.list().then(setValidationSessions).catch(() => flash("Could not load validation sessions.", "error"));
    reportsService.list().then(setReports).catch(() => flash("Could not load reports.", "error"));
    speciesReferencesService.list().then(setSpeciesReferences).catch(() => flash("Could not load species references.", "error"));
    growthModelsService.list().then(setGrowthModels).catch(() => flash("Could not load growth models.", "error"));
    capturedAssetsService.list().then(setCapturedAssets).catch(() => flash("Could not load captured assets.", "error"));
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

  const runProcessingJob = async (jobId: string, targetTreeCode: string, image: File, organ?: PlantOrgan) => {
    setProcessingJobs((current) => current.map((j) => (j.id === jobId ? { ...j, status: "running", progress: 40 } : j)));
    try {
      const result = await classifySpeciesImage(image, { organ });
      const top = result.candidates[0];
      if (!top) throw new AiServiceError("Pl@ntNet returned no species candidates for this image.");

      setTreeObservations((current) =>
        current.map((t) =>
          t.treeCode === targetTreeCode
            ? { ...t, finalSpecies: top.scientificName, commonName: top.commonName ?? t.commonName, classificationConfidence: top.confidence }
            : t,
        ),
      );
      setProcessingJobs((current) =>
        current.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: "completed",
                progress: 100,
                completedAt: new Date().toLocaleString(),
                outputSummary: `${top.scientificName} · ${top.confidence.toFixed(1)}% (Pl@ntNet interim classifier)`,
                provider: result.provider,
              }
            : j,
        ),
      );
      flash(`Classification complete for ${targetTreeCode}.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Classification failed.";
      setProcessingJobs((current) => current.map((j) => (j.id === jobId ? { ...j, status: "failed", errorMessage: message } : j)));
      flash(message, "error");
    }
  };

  const value = useMemo<AppContextValue>(() => ({
    missions, drones, droneTelemetry, notifications, settings, processingJobs, treeObservations, toast, isMissionModalOpen,
    surveySites, sensors, batteryPacks, flightSessions, checklists, validationSessions, reports,
    speciesReferences, growthModels, capturedAssets,

    addMission: (mission) => {
      missionsService.create(mission, user?.id, actor.name).then(reloadMissions).catch(() => flash("Could not create mission.", "error"));
      setMissionModalOpen(false);
      flash(`${mission.code} created.`);
    },
    updateMission: (mission) => {
      missionsService.update(mission, actor.name).then(reloadMissions).catch(() => flash("Could not update mission.", "error"));
      flash(`${mission.code} updated.`);
    },
    deleteMission: (id) => {
      const mission = missions.find((m) => m.id === id);
      missionsService
        .remove(id, mission?.code ?? id, actor.name)
        .then(() => setMissions((current) => current.filter((m) => m.id !== id)))
        .catch(() => flash("Could not delete mission.", "error"));
      flash(`${mission?.code ?? "Mission"} deleted.`);
    },
    transitionMission: (id, status, reason, newDate) => {
      missionsService
        .transition(id, status, reason, profile?.name || "Unknown user", newDate)
        .then(reloadMissions)
        .catch(() => flash("Could not update mission status.", "error"));
      flash(`Mission marked ${status.replaceAll("_", " ")}.`, status === "failed" || status === "cancelled" ? "error" : "success");
    },

    addSite: (site) => {
      surveySitesService.create(site, actor).then(() => surveySitesService.list().then(setSurveySites)).catch(() => flash("Could not create survey site.", "error"));
      flash(`${site.code} created.`);
    },
    addDrone: (drone) => {
      dronesService.create(drone, actor).then(() => dronesService.list().then(setDrones)).catch(() => flash("Could not register drone.", "error"));
      flash(`${drone.name} registered.`);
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
      dronesService.update(updated, actor).catch(() => flash("Could not update drone status.", "error"));
      flash("Equipment availability updated.");
    },
    addSensor: (sensor) => {
      sensorsService.create(sensor, actor).then(() => sensorsService.list().then(setSensors)).catch(() => flash("Could not register sensor.", "error"));
      flash(`${sensor.name} registered.`);
    },
    addFlightSession: (session) => {
      flightSessionsService.create(session, actor).then(() => flightSessionsService.list().then(setFlightSessions)).catch(() => flash("Could not create flight session.", "error"));
      flash(`${session.code} created.`);
    },
    resolveChecklistIssue: (checklistId, notes) => {
      flightSessionsService
        .resolveChecklistIssue(checklistId, notes, actor)
        .then(() => flightSessionsService.listChecklists().then(setChecklists))
        .catch(() => flash("Could not record issue resolution.", "error"));
      flash("Issue resolution recorded; checklist must be repeated.", "info");
    },
    addValidationSession: (session) => {
      validationSessionsService.create(session, actor).then(() => validationSessionsService.list().then(setValidationSessions)).catch(() => flash("Could not create validation session.", "error"));
      flash(`${session.id} created.`);
    },
    correctTreeValidation: (treeId, status) => {
      setTreeObservations((current) => current.map((t) => (t.id === treeId ? { ...t, validationStatus: status } : t)));
    },
    addReport: (report) => {
      reportsService.create(report, actor).then(() => reportsService.list().then(setReports)).catch(() => flash("Could not create report.", "error"));
      flash(`${report.title} queued.`);
    },
    addSpecies: (species) => {
      speciesReferencesService.create(species, actor).then(() => speciesReferencesService.list().then(setSpeciesReferences)).catch(() => flash("Could not add species reference.", "error"));
      flash(`${species.scientificName} added.`);
    },
    addGrowthModel: (model) => {
      growthModelsService.create(model, actor).then(() => growthModelsService.list().then(setGrowthModels)).catch(() => flash("Could not add growth model.", "error"));
      flash(`${model.name} added.`);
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
    retryCapturedAssetUpload: (id) => {
      const asset = capturedAssets.find((a) => a.id === id);
      const file = pendingUploads.get(id);
      if (!asset || !file) {
        flash("The original file is no longer available -- start a new upload instead.", "error");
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
      setCapturedAssets((current) => current.map((a) => (a.id === id ? { ...a, qualityStatus: quality } : a)));
      capturedAssetsService.updateQuality(id, quality, actor).catch(() => flash("Could not update quality status.", "error"));
    },

    updateSettings: (next) => {
      setSettings(next);
      if (user) settingsService.upsert(user.id, next).catch(() => flash("Could not save settings.", "error"));
      flash("MangroScan settings saved.");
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
        inputSummary: `Target tree ${targetTreeCode} · organ: ${organ ?? "leaf"}`,
        outputSummary: "Awaiting classification",
        startedAt: new Date().toLocaleString(),
        parameters: `organ=${organ ?? "leaf"}`,
        targetTreeCode,
        provider: "plantnet",
      };
      pendingImages.set(id, { image, organ });
      setProcessingJobs((current) => [job, ...current]);
      runProcessingJob(id, targetTreeCode, image, organ);
    },
    retryProcessingJob: (id) => {
      const job = processingJobs.find((j) => j.id === id);
      const pending = pendingImages.get(id);
      if (!job?.targetTreeCode || !pending) {
        flash("The original image for this job is no longer available -- start a new processing job instead.", "error");
        return;
      }
      setProcessingJobs((current) => current.map((j) => (j.id === id ? { ...j, status: "queued", progress: 0, errorMessage: undefined } : j)));
      runProcessingJob(id, job.targetTreeCode, pending.image, pending.organ);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [
    drones, droneTelemetry, isMissionModalOpen, missions, notifications, processingJobs, profile, settings, toast, treeObservations, user,
    surveySites, sensors, batteryPacks, flightSessions, checklists, validationSessions, reports, speciesReferences, growthModels, capturedAssets,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
export function useApp() { const context = useContext(AppContext); if (!context) throw new Error("useApp must be used within AppProvider"); return context; }
