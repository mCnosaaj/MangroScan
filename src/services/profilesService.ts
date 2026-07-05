import { supabase } from "./supabaseClient";

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: string;
  organization: string;
  status: string;
  lastLogin: string;
}

export interface ProfileDirectoryEntry {
  id: string;
  name: string;
  role: string;
}

interface ProfileRow {
  id: string;
  name: string;
  email: string;
  role: string;
  organization: string;
  status: string;
  last_login: string | null;
}

const COLUMNS = "id, name, email, role, organization, status, last_login";

function toProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    organization: row.organization,
    status: row.status,
    lastLogin: row.last_login ?? "",
  };
}

export const profilesService = {
  async getById(id: string): Promise<Profile | null> {
    const { data, error } = await supabase
      .from("profiles")
      .select(COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? toProfile(data) : null;
  },

  async list(): Promise<Profile[]> {
    const { data, error } = await supabase.from("profiles").select(COLUMNS).order("name");
    if (error) throw error;
    return (data ?? []).map(toProfile);
  },

  async listDirectory(): Promise<ProfileDirectoryEntry[]> {
    const { data, error } = await supabase.rpc("list_profile_directory");
    if (error) throw error;
    return (data ?? []) as ProfileDirectoryEntry[];
  },

  async updateRole(id: string, role: string): Promise<void> {
    const { error } = await supabase.from("profiles").update({ role }).eq("id", id);
    if (error) throw error;
  },

  async updateStatus(id: string, status: string): Promise<void> {
    const { error } = await supabase.from("profiles").update({ status }).eq("id", id);
    if (error) throw error;
  },
};
