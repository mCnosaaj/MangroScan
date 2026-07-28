import { supabase } from "./supabaseClient";

export interface RoleDashboardSummary {
  role: string | null;
  sites: number;
  missions: number;
  flights: { planned: number; pending_review: number; recapture: number; approved: number };
  results: { trees: number; low_confidence: number; validated: number };
  validation: { sessions: number; matches: number };
  hardware: { drones: number; sensors: number; batteries: number };
  reports: number;
}

export async function getRoleDashboardSummary(): Promise<RoleDashboardSummary> {
  const { data, error } = await supabase.rpc("get_role_dashboard_summary");
  if (error) throw error;
  return data as RoleDashboardSummary;
}
