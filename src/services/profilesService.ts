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

  async inviteUser(input: { email: string; name: string; organization: string; role: string }): Promise<{ warning?: string }> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error("Sign in again before inviting users.");

    const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
    const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();

    let response: Response;
    try {
      response = await fetch(`${supabaseUrl}/functions/v1/invite-user`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          authorization: `Bearer ${session.access_token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(input),
      });
    } catch {
      throw new Error("Could not reach the invite function. Is it deployed?");
    }

    const data = await response.json().catch(() => null) as { error?: string; warning?: string } | null;
    if (!response.ok) {
      throw new Error(data?.error ?? `Invite request failed (HTTP ${response.status}).`);
    }
    return { warning: data?.warning };
  },
};
