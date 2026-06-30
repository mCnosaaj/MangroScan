import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import { defaultSettings, initialDrones, initialMissions, initialNotifications } from "../data/mockData";
import { useLocalStorage } from "../hooks/useLocalStorage";
import type { DashboardSettings, Drone, Mission, MissionStatus, Notification } from "../types";

interface ToastMessage { id: number; message: string; type: "success" | "error" | "info"; }
interface AppContextValue {
  missions: Mission[]; drones: Drone[]; notifications: Notification[]; settings: DashboardSettings;
  toast: ToastMessage | null; isMissionModalOpen: boolean;
  addMission: (mission: Mission) => void; updateMission: (mission: Mission) => void;
  transitionMission: (id: string, status: MissionStatus, reason: string, newDate?: string) => void;
  toggleDroneMaintenance: (id: string) => void; updateSettings: (settings: DashboardSettings) => void;
  markNotificationsRead: () => void; showToast: (message: string, type?: ToastMessage["type"]) => void;
  closeToast: () => void; openMissionModal: () => void; closeMissionModal: () => void;
}
const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: PropsWithChildren) {
  const [missions, setMissions] = useLocalStorage<Mission[]>("mangroscan-missions-v2", initialMissions);
  const [settings, setSettings] = useLocalStorage<DashboardSettings>("mangroscan-settings-v2", defaultSettings);
  const [drones, setDrones] = useState(initialDrones);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isMissionModalOpen, setMissionModalOpen] = useState(false);
  useEffect(() => { document.documentElement.dataset.theme = settings.theme; document.documentElement.dataset.compact = String(settings.compactMode); }, [settings]);
  useEffect(() => { if (!toast) return; const timeout = window.setTimeout(() => setToast(null), 3500); return () => window.clearTimeout(timeout); }, [toast]);
  const flash = (message: string, type: ToastMessage["type"] = "success") => setToast({ id: Date.now(), message, type });
  const value = useMemo<AppContextValue>(() => ({
    missions, drones, notifications, settings, toast, isMissionModalOpen,
    addMission: (mission) => { setMissions((current) => [mission, ...current]); setMissionModalOpen(false); flash(`${mission.code} created and saved locally.`); },
    updateMission: (mission) => { setMissions((current) => current.map((item) => item.id === mission.id ? mission : item)); flash(`${mission.code} updated.`); },
    transitionMission: (id, status, reason, newDate) => {
      setMissions((current) => current.map((mission) => mission.id === id ? {
        ...mission, status,
        plannedStart: newDate ? `${newDate}T${mission.plannedStart.split("T")[1] || "07:00"}` : mission.plannedStart,
        history: [...mission.history, { id: `history-${Date.now()}`, status, reason, newPlannedDate: newDate, changedAt: new Date().toLocaleString(), changedBy: "Current Administrator" }],
      } : mission));
      flash(`Mission marked ${status.replaceAll("_", " ")}.`, status === "failed" || status === "cancelled" ? "error" : "success");
    },
    toggleDroneMaintenance: (id) => { setDrones((current) => current.map((drone) => drone.id === id ? { ...drone, status: drone.status === "maintenance" ? "available" : "maintenance", availability: drone.status === "maintenance" ? "Mission-ready" : "Unavailable" } : drone)); flash("Equipment availability updated."); },
    updateSettings: (next) => { setSettings(next); flash("MangroScan settings saved."); },
    markNotificationsRead: () => setNotifications((current) => current.map((n) => ({ ...n, read: true }))),
    showToast: flash, closeToast: () => setToast(null), openMissionModal: () => setMissionModalOpen(true), closeMissionModal: () => setMissionModalOpen(false),
  }), [drones, isMissionModalOpen, missions, notifications, setMissions, setSettings, settings, toast]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
export function useApp() { const context = useContext(AppContext); if (!context) throw new Error("useApp must be used within AppProvider"); return context; }
