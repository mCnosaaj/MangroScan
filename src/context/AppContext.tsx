import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { annotationService } from "../services/annotationService";
import { capturedAssetsService } from "../services/capturedAssetsService";
import type { Actor } from "../services/crudService";
import { dronesService } from "../services/dronesService";
import { droneTelemetryService } from "../services/droneTelemetryService";
import { flightSessionsService } from "../services/flightSessionsService";
import { missionsService } from "../services/missionsService";
import { reportsService } from "../services/reportsService";
import { exportedFilesService } from "../services/exportedFilesService";
import { sensorsService } from "../services/sensorsService";
import { settingsService } from "../services/settingsService";
import { growthModelsService, speciesReferencesService } from "../services/speciesReferencesService";
import { surveySitesService } from "../services/surveySitesService";
import { treeObservationsService } from "../services/treeObservationsService";
import { validationSessionsService } from "../services/validationSessionsService";
import { notificationService } from "../services/notificationService";
import { batteryPacksService } from "../services/batteryPacksService";
import { defaultSettings } from "../data/mockData";
import {
  emptyWorkspaceData,
  loadHardwareWorkspaceData,
  loadWorkspaceData,
  type WorkspaceData,
} from "./workspaceData";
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
import { useAuth } from "./AuthContext";

interface ToastMessage { id: number; message: string; type: "success" | "error" | "info"; }
export interface StartUploadInput {
  file: File;
  flightCode: string;
  flightSessionId?: string;
  entity: CapturedAsset["entity"];
  fileType: string;
  location: string;
  altitude?: number;
  resolution?: string;
  sensorId?: string;
  datasetType?: "lidar_point_cloud" | "depth_map" | "gps_log" | "imu_log";
  srtFile?: File;
  onProgress?: (percent: number) => void;
}
interface AnnotationImageUploadInput { file: File; flightCode: string; fileType: string; location: string; resolution: string; altitude?: number; }
type NewAnnotationProject = Omit<AnnotationProject, "id" | "createdBy">;
type NewAnnotationItem = Omit<AnnotationItem, "id" | "createdBy">;
type NewAnnotationObject = Omit<AnnotationObject, "id" | "createdBy">;
type NewGroundTruthRecord = Omit<GroundTruthRecord, "id" | "createdBy">;

interface AppContextValue {
  dataLoading: boolean;
  workspaceLoaded: boolean;
  hardwareLoaded: boolean;
  ensureWorkspaceData: () => Promise<void>;
  ensureHardwareData: () => Promise<void>;
  missions: Mission[]; drones: Drone[]; droneTelemetry: DroneTelemetry[]; notifications: Notification[]; settings: DashboardSettings;
  notificationsLoading: boolean; notificationsError: string; notificationsUnreadCount: number;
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

  addSite: (site: SurveySite) => Promise<void>;
  updateSite: (site: SurveySite) => Promise<void>;
  deleteSite: (id: string) => Promise<void>;
  addDrone: (drone: Drone) => Promise<void>;
  updateDrone: (drone: Drone) => Promise<void>;
  deleteDrone: (id: string) => Promise<void>;
  addSensor: (sensor: Sensor, droneId: string) => Promise<void>;
  updateSensor: (sensor: Sensor) => Promise<void>;
  deleteSensor: (id: string) => Promise<void>;
  addBatteryPack: (pack: { serialNumber: string; batteryType?: string; capacityMah?: number; voltage?: number; status?: string }) => Promise<void>;
  updateBatteryPack: (id: string, pack: Partial<{ serialNumber: string; batteryType: string; capacityMah: number; voltage: number; status: string }>) => Promise<void>;
  deleteBatteryPack: (id: string) => Promise<void>;
  deleteCapturedAsset: (id: string) => Promise<void>;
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
  uploadCapturedAsset: (input: StartUploadInput) => Promise<void>;
  uploadAnnotationImage: (input: AnnotationImageUploadInput) => Promise<CapturedAsset>;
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
  markNotificationRead: (id: string) => void;
  refreshNotifications: () => Promise<void>; showToast: (message: string, type?: ToastMessage["type"]) => void;
  closeToast: () => void; openMissionModal: () => void; closeMissionModal: () => void;
}
const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: PropsWithChildren) {
  const { user, profile } = useAuth();
  const [missions, setMissions] = useState<Mission[]>([]);
  const [settings, setSettings] = useState<DashboardSettings>(defaultSettings);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationsUnreadCount, setNotificationsUnreadCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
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
  const [loadedWorkspaceKey, setLoadedWorkspaceKey] = useState<string | null>(null);
  const [loadedHardwareKey, setLoadedHardwareKey] = useState<string | null>(null);
  const workspaceRequest = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const hardwareRequest = useRef<{ key: string; promise: Promise<void> } | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const recentToast = useRef<{ at: number; message: string; type: ToastMessage["type"] } | null>(null);
  const [isMissionModalOpen, setMissionModalOpen] = useState(false);

  const actor: Actor = { id: user?.id, name: profile?.name || "Unknown user" };
  const workspaceKey = user && profile
    ? `${user.id}:${[...profile.permissions].sort().join(",")}`
    : null;
  const currentWorkspaceKey = useRef<string | null>(workspaceKey);

  useEffect(() => {
    currentWorkspaceKey.current = workspaceKey;
  }, [workspaceKey]);

  const flash = useCallback((message: string, type: ToastMessage["type"] = "success") => {
    const now = Date.now();
    if (
      recentToast.current
      && recentToast.current.message === message
      && recentToast.current.type === type
      && now - recentToast.current.at < 1_500
    ) return;
    recentToast.current = { at: now, message, type };
    setToast({ id: now, message, type });
  }, []);
  const applyWorkspaceData = useCallback((data: WorkspaceData) => {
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
  }, []);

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
      .catch(() => flash("Managed settings are under construction in the MangroScan API.", "info"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const refreshNotifications = useCallback(async () => {
    if (!user || !profile?.permissions.includes("notifications.read")) {
      setNotifications([]);
      setNotificationsUnreadCount(0);
      setNotificationsError("");
      setNotificationsLoading(false);
      return;
    }
    setNotificationsLoading(true);
    try {
      const [items, unreadCount] = await Promise.all([
        notificationService.list(),
        notificationService.unreadCount(),
      ]);
      setNotifications(items);
      setNotificationsUnreadCount(unreadCount);
      setNotificationsError("");
    } catch (failure) {
      setNotificationsError(failure instanceof Error ? failure.message : "Could not load notifications.");
    } finally {
      setNotificationsLoading(false);
    }
  }, [profile?.permissions, user]);

  useEffect(() => {
    if (!user || !profile?.permissions.includes("notifications.read")) {
      setNotifications([]);
      setNotificationsUnreadCount(0);
      setNotificationsError("");
      return undefined;
    }
    notificationService
      .unreadCount()
      .then(setNotificationsUnreadCount)
      .catch((failure) => setNotificationsError(
        failure instanceof Error ? failure.message : "Could not load the unread notification count.",
      ));
    return undefined;
  }, [profile?.permissions, user]);

  useEffect(() => {
    if (!workspaceKey) {
      applyWorkspaceData(emptyWorkspaceData());
      setDataLoading(false);
      setLoadedWorkspaceKey(null);
      setLoadedHardwareKey(null);
      workspaceRequest.current = null;
      hardwareRequest.current = null;
    }
  }, [applyWorkspaceData, workspaceKey]);

  const ensureHardwareData = useCallback((): Promise<void> => {
    if (!workspaceKey || !profile) return Promise.resolve();
    if (loadedWorkspaceKey === workspaceKey || loadedHardwareKey === workspaceKey) return Promise.resolve();
    if (workspaceRequest.current?.key === workspaceKey) return workspaceRequest.current.promise;
    if (hardwareRequest.current?.key === workspaceKey) return hardwareRequest.current.promise;

    setDataLoading(true);
    const requestedKey = workspaceKey;
    const promise = loadHardwareWorkspaceData(profile.permissions)
      .then(({ data, errors }) => {
        if (currentWorkspaceKey.current !== requestedKey) return;
        setDrones(data.drones);
        setSensors(data.sensors);
        setBatteryPacks(data.batteryPacks);
        errors.forEach((message) => flash(message, "error"));
      })
      .finally(() => {
        if (currentWorkspaceKey.current === requestedKey) {
          setLoadedHardwareKey(requestedKey);
          setDataLoading(false);
        }
        if (hardwareRequest.current?.key === requestedKey) hardwareRequest.current = null;
      });
    hardwareRequest.current = { key: requestedKey, promise };
    return promise;
  }, [flash, loadedHardwareKey, loadedWorkspaceKey, profile, workspaceKey]);

  const ensureWorkspaceData = useCallback((): Promise<void> => {
    if (!workspaceKey || !profile) return Promise.resolve();
    if (loadedWorkspaceKey === workspaceKey) return Promise.resolve();
    if (workspaceRequest.current?.key === workspaceKey) return workspaceRequest.current.promise;

    setDataLoading(true);
    const requestedKey = workspaceKey;
    const promise = loadWorkspaceData(profile.permissions)
      .then(async ({ data, errors }) => {
        if (currentWorkspaceKey.current !== requestedKey) return;
        applyWorkspaceData(data);
        if (profile.permissions.includes("exports.download")) {
          try { setExportedFiles(await exportedFilesService.list()); }
          catch { errors.push("Could not load exported files."); }
        } else {
          setExportedFiles([]);
        }
        errors.forEach((message) => flash(message, "error"));
      })
      .finally(() => {
        if (currentWorkspaceKey.current === requestedKey) {
          setLoadedWorkspaceKey(requestedKey);
          setDataLoading(false);
        }
        if (workspaceRequest.current?.key === requestedKey) workspaceRequest.current = null;
      });
    workspaceRequest.current = { key: requestedKey, promise };
    return promise;
  }, [applyWorkspaceData, flash, loadedWorkspaceKey, profile, workspaceKey]);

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

  const value = useMemo<AppContextValue>(() => ({
    dataLoading,
    workspaceLoaded: Boolean(workspaceKey && loadedWorkspaceKey === workspaceKey),
    hardwareLoaded: Boolean(workspaceKey && (loadedHardwareKey === workspaceKey || loadedWorkspaceKey === workspaceKey)),
    ensureWorkspaceData,
    ensureHardwareData,
    missions, drones, droneTelemetry, notifications, settings, processingJobs, treeObservations, toast, isMissionModalOpen,
    notificationsLoading, notificationsError,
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

    addSite: async (site) => {
      try {
        await surveySitesService.create(site, actor);
        const items = await surveySitesService.list();
        setSurveySites(items);
        flash(`${site.code} created.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not create survey site.", "error");
        throw failure;
      }
    },
    updateSite: async (site) => {
      try {
        await surveySitesService.update(site, actor);
        const items = await surveySitesService.list();
        setSurveySites(items);
        flash(`${site.name} updated successfully.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not update survey site.", "error");
        throw failure;
      }
    },
    deleteSite: async (id) => {
      const site = surveySites.find((s) => s.id === id);
      try {
        await surveySitesService.remove(id);
        setSurveySites((current) => current.filter((s) => s.id !== id));
        flash(`${site?.name ?? "Survey site"} removed successfully.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not remove survey site.", "error");
        throw failure;
      }
    },
    addDrone: async (drone) => {
      try {
        await dronesService.create(drone, actor);
        setDrones(await dronesService.list());
        flash(`${drone.name} registered.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not register drone.", "error");
        throw failure;
      }
    },
    updateDrone: async (drone) => {
      try {
        await dronesService.update(drone, actor);
        setDrones(await dronesService.list());
        flash(`${drone.name} updated successfully.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not update drone.", "error");
        throw failure;
      }
    },
    deleteDrone: async (id) => {
      const drone = drones.find((d) => d.id === id);
      try {
        await dronesService.remove(id);
        setDrones((current) => current.filter((d) => d.id !== id));
        flash(`${drone?.name ?? "Drone"} removed successfully.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not remove drone.", "error");
        throw failure;
      }
    },
    addSensor: async (sensor, droneId) => {
      try {
        await sensorsService.create(sensor, actor, droneId);
        setSensors(await sensorsService.list());
        flash(`${sensor.name} registered.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not register sensor.", "error");
        throw failure;
      }
    },
    updateSensor: async (sensor) => {
      try {
        await sensorsService.update(sensor, actor);
        setSensors(await sensorsService.list());
        flash(`${sensor.name} updated successfully.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not update sensor.", "error");
        throw failure;
      }
    },
    deleteSensor: async (id) => {
      const sensor = sensors.find((s) => s.id === id);
      try {
        await sensorsService.remove(id);
        setSensors((current) => current.filter((s) => s.id !== id));
        flash(`${sensor?.name ?? "Sensor"} removed successfully.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not remove sensor.", "error");
        throw failure;
      }
    },
    addBatteryPack: async (pack) => {
      try {
        await batteryPacksService.create(pack, actor);
        setBatteryPacks(await batteryPacksService.list());
        flash(`Battery ${pack.serialNumber} registered.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not register battery.", "error");
        throw failure;
      }
    },
    updateBatteryPack: async (id, pack) => {
      try {
        await batteryPacksService.update(id, pack, actor);
        setBatteryPacks(await batteryPacksService.list());
        flash("Battery updated successfully.");
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not update battery.", "error");
        throw failure;
      }
    },
    deleteBatteryPack: async (id) => {
      const b = batteryPacks.find((item) => item.id === id);
      try {
        await batteryPacksService.remove(id);
        setBatteryPacks((current) => current.filter((item) => item.id !== id));
        flash(`Battery ${b?.serialNumber ?? id} removed successfully.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not remove battery.", "error");
        throw failure;
      }
    },
    deleteCapturedAsset: async (id) => {
      const asset = capturedAssets.find((a) => a.id === id);
      try {
        await capturedAssetsService.remove(id);
        setCapturedAssets((current) => current.filter((a) => a.id !== id));
        flash(`${asset?.fileName ?? "Media asset"} deleted.`);
      } catch (failure) {
        flash(failure instanceof Error ? failure.message : "Could not delete media asset.", "error");
        throw failure;
      }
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
    uploadCapturedAsset: async (input) => {
      flash(`Uploading ${input.file.name}...`, "info");
      try {
        const { id, failed, asset } = await capturedAssetsService.upload(input, actor);
        setCapturedAssets((current) => [asset, ...current.filter((candidate) => candidate.id !== id)]);
        if (failed) throw new Error("The upload did not finalize.");
        flash(`${input.file.name} uploaded and finalized.`);
      } catch (error) {
        flash(error instanceof Error ? error.message : "Could not start upload.", "error");
        throw error;
      }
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
      const nextAsset = asset ?? (await capturedAssetsService.list()).find((candidate) => candidate.id === id);
      if (!nextAsset) throw new Error("The image was uploaded, but its metadata could not be loaded.");
      setCapturedAssets((current) => [nextAsset, ...current.filter((candidate) => candidate.id !== nextAsset.id)]);
      if (failed) {
        flash(`${input.file.name} failed to upload.`, "error");
        throw new Error("Private storage rejected the upload.");
      }
      flash(`${input.file.name} uploaded.`);
      return nextAsset;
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
    markNotificationRead: (id) => {
      const previous = notifications;
      const previousUnreadCount = notificationsUnreadCount;
      setNotifications((current) => current.map((notification) =>
        notification.id === id ? { ...notification, read: true } : notification
      ));
      setNotificationsUnreadCount((current) => Math.max(0, current - 1));
      void notificationService.markRead(id)
        .then(() => flash("Notification marked as read."))
        .catch(() => {
          setNotifications(previous);
          setNotificationsUnreadCount(previousUnreadCount);
          flash("Could not mark the notification as read.", "error");
        });
    },
    notificationsUnreadCount,
    refreshNotifications,
    showToast: flash, closeToast: () => setToast(null), openMissionModal: () => setMissionModalOpen(true), closeMissionModal: () => setMissionModalOpen(false),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [
    dataLoading, drones, droneTelemetry, ensureHardwareData, ensureWorkspaceData, isMissionModalOpen, loadedHardwareKey, loadedWorkspaceKey, missions, notifications, notificationsError, notificationsLoading, notificationsUnreadCount, processingJobs, profile, refreshNotifications, settings, toast, treeObservations, user, workspaceKey,
    surveySites, sensors, batteryPacks, flightSessions, checklists, validationSessions, reports, exportedFiles, speciesReferences, growthModels, capturedAssets,
    annotationProjects, annotationItems, annotationObjects, annotationReviews, groundTruthRecords, annotationExports,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
export function useApp() { const context = useContext(AppContext); if (!context) throw new Error("useApp must be used within AppProvider"); return context; }
