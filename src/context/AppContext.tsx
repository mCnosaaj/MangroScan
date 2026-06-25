import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import {
  defaultSettings,
  initialDrones,
  initialMissions,
  initialNotifications,
} from "../data/mockData";
import { useLocalStorage } from "../hooks/useLocalStorage";
import type {
  DashboardSettings,
  Drone,
  Mission,
  Notification,
} from "../types";

interface ToastMessage {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}

interface AppContextValue {
  missions: Mission[];
  drones: Drone[];
  notifications: Notification[];
  settings: DashboardSettings;
  toast: ToastMessage | null;
  isMissionModalOpen: boolean;
  addMission: (mission: Mission) => void;
  updateMission: (mission: Mission) => void;
  deleteMission: (id: string) => void;
  toggleDroneMaintenance: (id: string) => void;
  updateSettings: (settings: DashboardSettings) => void;
  markNotificationsRead: () => void;
  showToast: (message: string, type?: ToastMessage["type"]) => void;
  closeToast: () => void;
  openMissionModal: () => void;
  closeMissionModal: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: PropsWithChildren) {
  const [missions, setMissions] = useLocalStorage<Mission[]>(
    "mangroscan-missions",
    initialMissions,
  );
  const [settings, setSettings] = useLocalStorage<DashboardSettings>(
    "mangroscan-settings",
    defaultSettings,
  );
  const [drones, setDrones] = useState(initialDrones);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isMissionModalOpen, setMissionModalOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.compact = String(settings.compactMode);
  }, [settings.compactMode, settings.theme]);

  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const value = useMemo<AppContextValue>(
    () => ({
      missions,
      drones,
      notifications,
      settings,
      toast,
      isMissionModalOpen,
      addMission: (mission) => {
        setMissions((current) => [mission, ...current]);
        setMissionModalOpen(false);
        setToast({
          id: Date.now(),
          message: "Mission created and saved locally.",
          type: "success",
        });
      },
      updateMission: (mission) => {
        setMissions((current) =>
          current.map((item) => (item.id === mission.id ? mission : item)),
        );
        setToast({
          id: Date.now(),
          message: "Mission details updated.",
          type: "success",
        });
      },
      deleteMission: (id) => {
        setMissions((current) => current.filter((mission) => mission.id !== id));
        setToast({
          id: Date.now(),
          message: "Mission removed.",
          type: "info",
        });
      },
      toggleDroneMaintenance: (id) => {
        setDrones((current) =>
          current.map((drone) =>
            drone.id === id
              ? {
                  ...drone,
                  status:
                    drone.status === "Maintenance" ? "Standby" : "Maintenance",
                }
              : drone,
          ),
        );
        setToast({
          id: Date.now(),
          message: "Fleet maintenance state updated.",
          type: "success",
        });
      },
      updateSettings: (nextSettings) => {
        setSettings(nextSettings);
        setToast({
          id: Date.now(),
          message: "Dashboard preferences saved.",
          type: "success",
        });
      },
      markNotificationsRead: () =>
        setNotifications((current) =>
          current.map((notification) => ({ ...notification, read: true })),
        ),
      showToast: (message, type = "success") =>
        setToast({ id: Date.now(), message, type }),
      closeToast: () => setToast(null),
      openMissionModal: () => setMissionModalOpen(true),
      closeMissionModal: () => setMissionModalOpen(false),
    }),
    [
      drones,
      isMissionModalOpen,
      missions,
      notifications,
      setMissions,
      setSettings,
      settings,
      toast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within AppProvider");
  }
  return context;
}
