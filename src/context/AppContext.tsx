import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { capturedAssetsService, type CapturedUploadInput } from "../services/capturedAssetsService";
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
  BatteryPack,
  CapturedAsset,
  Checklist,
  DashboardSettings,
  Drone,
  DroneTelemetry,
  ExportedFileRecord,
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
export type StartUploadInput = CapturedUploadInput;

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
  updateCapturedAssetQuality: (id: string, quality: CapturedAsset["qualityStatus"]) => void;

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
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
export function useApp() { const context = useContext(AppContext); if (!context) throw new Error("useApp must be used within AppProvider"); return context; }
