import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { AiServiceError, classifySpeciesImage, type PlantOrgan } from "../services/aiService";
import { batteryPacksService } from "../services/batteryPacksService";
import { capturedAssetsService } from "../services/capturedAssetsService";
import type { Actor } from "../services/crudService";
import { dronesService } from "../services/dronesService";
import { droneTelemetryService } from "../services/droneTelemetryService";
import { flightSessionsService } from "../services/flightSessionsService";
import { missionsService } from "../services/missionsService";
import { processingJobsService } from "../services/processingJobsService";
import { reportsService } from "../services/reportsService";
import { sensorsService } from "../services/sensorsService";
import { settingsService } from "../services/settingsService";
import { growthModelsService, speciesReferencesService } from "../services/speciesReferencesService";
import { surveySitesService } from "../services/surveySitesService";
import { treeObservationsService } from "../services/treeObservationsService";
import { validationSessionsService } from "../services/validationSessionsService";
import { defaultSettings, initialNotifications } from "../data/mockData";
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
  dataLoading: boolean;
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
  const [speciesReferences, setSpeciesReferences] = useState<SpeciesReference[]>([]);
  const [growthModels, setGrowthModels] = useState<GrowthModel[]>([]);
  const [capturedAssets, setCapturedAssets] = useState<CapturedAsset[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isMissionModalOpen, setMissionModalOpen] = useState(false);
  const pendingImages = useRef(new Map<string, { image: File; organ?: PlantOrgan }>()).current;
  const pendingUploads = useRef(new Map<string, File>()).current;

  const actor: Actor = { id: user?.id, name: profile?.name || "Unknown user" };

  const flash = (message: string, type: ToastMessage["type"] = "success") => setToast({ id: Date.now(), message, type });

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
      setSurveySites([]); setDrones([]); setSensors([]); setBatteryPacks([]);
      setFlightSessions([]); setChecklists([]); setValidationSessions([]);
      setReports([]); setSpeciesReferences([]); setGrowthModels([]); setCapturedAssets([]);
      setProcessingJobs([]); setTreeObservations([]); setMissions([]); setDataLoading(false);
      return;
    }
    let cancelled = false;
    const load = <T,>(request: Promise<T>, apply: (value: T) => void, message: string) =>
      request
        .then((value) => {
          if (!cancelled) apply(value);
        })
        .catch(() => {
          if (!cancelled) flash(message, "error");
        });

    setDataLoading(true);
    Promise.allSettled([
      load(missionsService.list(), setMissions, "Could not load missions from Supabase."),
      load(surveySitesService.list(), setSurveySites, "Could not load survey sites."),
      load(dronesService.list(), setDrones, "Could not load drones."),
      load(sensorsService.list(), setSensors, "Could not load sensors."),
      load(batteryPacksService.list(), setBatteryPacks, "Could not load battery packs."),
      load(flightSessionsService.list(), setFlightSessions, "Could not load flight sessions."),
      load(flightSessionsService.listChecklists(), setChecklists, "Could not load checklists."),
      load(validationSessionsService.list(), setValidationSessions, "Could not load validation sessions."),
      load(reportsService.list(), setReports, "Could not load reports."),
      load(speciesReferencesService.list(), setSpeciesReferences, "Could not load species references."),
      load(growthModelsService.list(), setGrowthModels, "Could not load growth models."),
      load(capturedAssetsService.list(), setCapturedAssets, "Could not load captured assets."),
      load(processingJobsService.list(), setProcessingJobs, "Could not load processing jobs."),
      load(treeObservationsService.list(), setTreeObservations, "Could not load tree observations."),
    ]).finally(() => {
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
      const completedAt = new Date().toLocaleString();
      const outputSummary = `${top.scientificName} - ${top.confidence.toFixed(1)}% (Pl@ntNet interim classifier)`;
      await processingJobsService.update(
        jobId,
        {
          status: "completed",
          progress: 100,
          completedAt,
          outputSummary,
          provider: result.provider,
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
    surveySites, sensors, batteryPacks, flightSessions, checklists, validationSessions, reports,
    speciesReferences, growthModels, capturedAssets,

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
      reportsService.create(report, actor).then(() => reportsService.list().then((items) => { setReports(items); flash(`${report.title} queued.`); })).catch(() => flash("Could not create report.", "error"));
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
      const previous = capturedAssets.find((asset) => asset.id === id)?.qualityStatus;
      setCapturedAssets((current) => current.map((a) => (a.id === id ? { ...a, qualityStatus: quality } : a)));
      capturedAssetsService.updateQuality(id, quality, actor).then(() => flash("Quality status updated.")).catch(() => {
        if (previous) setCapturedAssets((current) => current.map((a) => (a.id === id ? { ...a, qualityStatus: previous } : a)));
        flash("Could not update quality status.", "error");
      });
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
        inputSummary: `Target tree ${targetTreeCode} · organ: ${organ ?? "leaf"}`,
        outputSummary: "Awaiting classification",
        startedAt: new Date().toLocaleString(),
        parameters: `organ=${organ ?? "leaf"}`,
        targetTreeCode,
        provider: "plantnet",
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
        flash("The original image for this job is no longer available -- start a new processing job instead.", "error");
        return;
      }
      const targetTreeCode = job.targetTreeCode;
      processingJobsService
        .update(id, { status: "queued", progress: 0, errorMessage: null }, actor)
        .then(() => {
          setProcessingJobs((current) => current.map((j) => (j.id === id ? { ...j, status: "queued", progress: 0, errorMessage: undefined } : j)));
          runProcessingJob(id, targetTreeCode, pending.image, pending.organ);
        })
        .catch(() => flash("Could not retry processing job.", "error"));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [
    dataLoading, drones, droneTelemetry, isMissionModalOpen, missions, notifications, processingJobs, profile, settings, toast, treeObservations, user,
    surveySites, sensors, batteryPacks, flightSessions, checklists, validationSessions, reports, speciesReferences, growthModels, capturedAssets,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
export function useApp() { const context = useContext(AppContext); if (!context) throw new Error("useApp must be used within AppProvider"); return context; }
