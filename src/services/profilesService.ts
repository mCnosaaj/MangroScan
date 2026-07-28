import { supabase } from "./supabaseClient";
import { normalizeRole, type AppRole, type PermissionCode } from "../lib/authz";

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: AppRole | null;
  permissions: PermissionCode[];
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

export interface RoleOption {
  code: string;
  displayName: string;
}

interface AuthorizationRow {
  user_id: string;
  name: string;
  email: string;
  organization: string;
  status: string;
  role_code: string | null;
  permissions: string[] | null;
}
interface DirectoryRow {
  user_id: string; name: string; email: string; organization: string;
  status: string; role_code: string | null; last_login_at: string | null;
}

const COLUMNS = "id, name, email, role, organization, status, last_login";

function toProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: normalizeRole(row.role),
    permissions: [],
    organization: row.organization,
    status: row.status,
    lastLogin: row.last_login ?? "",
  };
}

export const profilesService = {
  async getById(id: string): Promise<Profile | null> {
    const authorization = await supabase.rpc("get_current_authorization").maybeSingle();
    if (!authorization.error && authorization.data) {
      const row = authorization.data as AuthorizationRow;
      return {
        id: row.user_id,
        name: row.name,
        email: row.email,
        organization: row.organization,
        status: row.status,
        role: normalizeRole(row.role_code),
        permissions: (row.permissions ?? []) as PermissionCode[],
        lastLogin: "",
      };
    }
    const { data, error } = await supabase
      .from("profiles")
      .select(COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? toProfile(data) : null;
  },

  async list(): Promise<Profile[]> {
    const { data, error } = await supabase.rpc("list_users_with_roles");
    if (error) throw error;
    return ((data ?? []) as DirectoryRow[]).map((row) => ({
      id: row.user_id, name: row.name, email: row.email, organization: row.organization,
      status: row.status, role: normalizeRole(row.role_code), permissions: [],
      lastLogin: row.last_login_at ?? "",
    }));
  },

  async listDirectory(): Promise<ProfileDirectoryEntry[]> {
    const { data, error } = await supabase.rpc("list_profile_directory");
    if (error) throw error;
    return (data ?? []) as ProfileDirectoryEntry[];
  },

  async listRoles(): Promise<RoleOption[]> {
    const { data, error } = await supabase.from("roles").select("code,display_name").order("display_name");
    if (error) throw error;
    return (data ?? []).map((row) => ({ code: row.code, displayName: row.display_name }));
  },

  async updateRole(id: string, role: string): Promise<void> {
    const { error } = await supabase.rpc("assign_user_role", { p_user_id: id, p_role_code: role });
    if (error) throw error;
  },

  async updateStatus(id: string, status: string): Promise<void> {
    const { error } = await supabase.from("users").update({ status }).eq("user_id", id);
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
