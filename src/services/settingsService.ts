import { supabase } from "./supabaseClient";
import type { DashboardSettings } from "../types";

interface SettingsRow {
  theme: string;
  compact_mode: boolean;
  show_weather: boolean;
  show_fleet_health: boolean;
  default_map_layer: string;
  refresh_interval: number;
  confidence_threshold: number;
  notifications_enabled: boolean;
}

function toSettings(row: SettingsRow): DashboardSettings {
  return {
    theme: row.theme as DashboardSettings["theme"],
    compactMode: row.compact_mode,
    showWeather: row.show_weather,
    showFleetHealth: row.show_fleet_health,
    defaultMapLayer: row.default_map_layer as DashboardSettings["defaultMapLayer"],
    refreshInterval: row.refresh_interval,
    confidenceThreshold: row.confidence_threshold,
    notificationsEnabled: row.notifications_enabled,
  };
}

export const settingsService = {
  async get(userId: string): Promise<DashboardSettings | null> {
    const { data, error } = await supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return data ? toSettings(data) : null;
  },

  async upsert(userId: string, settings: DashboardSettings): Promise<void> {
    const { error } = await supabase.from("user_settings").upsert({
      user_id: userId,
      theme: settings.theme,
      compact_mode: settings.compactMode,
      show_weather: settings.showWeather,
      show_fleet_health: settings.showFleetHealth,
      default_map_layer: settings.defaultMapLayer,
      refresh_interval: settings.refreshInterval,
      confidence_threshold: settings.confidenceThreshold,
      notifications_enabled: settings.notificationsEnabled,
    });
    if (error) throw error;
  },
};
