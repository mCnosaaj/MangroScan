import type { DashboardSettings, Notification } from "../types";

export const initialNotifications: Notification[] = [];

export const defaultSettings: DashboardSettings = {
  theme: "light",
  compactMode: false,
  showWeather: true,
  showFleetHealth: true,
  defaultMapLayer: "Tree points",
  refreshInterval: 5,
  confidenceThreshold: 75,
  notificationsEnabled: true,
};
