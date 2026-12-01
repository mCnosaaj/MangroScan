import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { authApi, type AuthAccess, type AuthUser, type CurrentIdentityResponse } from "../api/auth";
import { ApiError, apiClient, apiConfigError, isApiConfigured } from "../api/client";
import { apiTokenStore } from "../api/tokenStore";
import { normalizeRole } from "../lib/authz";
import type { Profile } from "../services/profilesService";

export type { Profile };

export interface AuthenticatedUser extends AuthUser {
  id: string;
}

interface AuthResult {
  error: string | null;
  profile?: Profile;
}

interface AuthContextValue {
  user: AuthenticatedUser | null;
  profile: Profile | null;
  loading: boolean;
  sessionExpired: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  refreshPermissions: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const AUTH_CONNECTION_ERROR =
  "Could not connect to the MangroScan API. Check VITE_API_BASE_URL and your network connection.";
let restoreIdentityRequest: Promise<CurrentIdentityResponse> | null = null;

function restoreIdentityOnce() {
  if (!restoreIdentityRequest) {
    restoreIdentityRequest = authApi.me().finally(() => { restoreIdentityRequest = null; });
  }
  return restoreIdentityRequest;
}

export const isPublicSignupEnabled = false;

function displayName(user: AuthUser): string {
  const name = [user.first_name, user.middle_name, user.last_name]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(" ");
  return name || user.email;
}

function toAuthenticatedUser(user: AuthUser): AuthenticatedUser {
  return { ...user, id: user.user_id };
}

function toProfile(
  identity: Pick<CurrentIdentityResponse, "user" | "organization"> & AuthAccess,
): Profile {
  const userObj = identity.user as unknown as Record<string, unknown>;
  return {
    id: identity.user.user_id,
    name: displayName(identity.user),
    email: identity.user.email,
    role: normalizeRole(identity.roles[0]),
    permissions: identity.permissions,
    organization: identity.organization?.organization_name ?? "",
    status: identity.user.is_active === false ? "inactive" : "active",
    lastLogin: (userObj.last_login_at as string) || "",
    avatar: (userObj.avatar_path as string) || (userObj.avatar_url as string) || null,
    avatarUrl: (userObj.avatar_url as string) || null,
  };
}

function formatAuthError(error: unknown): string {
  if (error instanceof ApiError) {
    const validationMessage = Object.values(error.fieldErrors)[0]?.[0];
    return validationMessage ?? error.message;
  }
  if (error instanceof TypeError || (error instanceof Error && /fetch|network/i.test(error.message))) {
    return AUTH_CONNECTION_ERROR;
  }
  return error instanceof Error ? error.message : "Authentication failed.";
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  const clearIdentity = useCallback(() => {
    apiTokenStore.clear();
    setUser(null);
    setProfile(null);
  }, []);

  const handleUnauthorized = useCallback(() => {
    setSessionExpired(true);
    clearIdentity();
  }, [clearIdentity]);

  useEffect(() => {
    apiClient.setUnauthorizedHandler(handleUnauthorized);
    return () => apiClient.setUnauthorizedHandler(undefined);
  }, [handleUnauthorized]);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      if (!isApiConfigured || !apiTokenStore.getSession()) {
        if (active) setLoading(false);
        return;
      }
      try {
        const identity = await restoreIdentityOnce();
        if (!active) return;
        setSessionExpired(false);
        setUser(toAuthenticatedUser(identity.user));
        setProfile(toProfile(identity));
      } catch {
        if (active) {
          setSessionExpired(true);
          clearIdentity();
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void restore();
    return () => { active = false; };
  }, [clearIdentity]);

  const signIn = async (email: string, password: string): Promise<AuthResult> => {
    if (!isApiConfigured) return { error: apiConfigError ?? "The MangroScan API is not configured." };
    setLoading(true);
    setSessionExpired(false);
    try {
      const response = await authApi.login(email, password);
      apiTokenStore.setSession({ accessToken: response.access_token, expiresAt: response.expires_at });
      const nextUser = toAuthenticatedUser(response.user);
      const nextProfile = toProfile({
        user: response.user,
        organization: null,
        roles: response.roles,
        permissions: response.permissions,
      });
      setUser(nextUser);
      setProfile(nextProfile);
      return { error: null, profile: nextProfile };
    } catch (error) {
      clearIdentity();
      return { error: formatAuthError(error) };
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    setSessionExpired(false);
    try {
      if (apiTokenStore.getAccessToken()) await authApi.logout();
    } catch {
      // Local logout must still complete if the token is invalid or the API is unreachable.
    } finally {
      setSessionExpired(false);
      clearIdentity();
    }
  };

  const refreshPermissions = useCallback(async () => {
    if (!apiTokenStore.getAccessToken()) return;
    const access = await authApi.permissions();
    setProfile((current) => current ? {
      ...current,
      role: normalizeRole(access.roles[0]),
      permissions: access.permissions,
    } : current);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!apiTokenStore.getAccessToken()) return;
    try {
      const identity = await restoreIdentityOnce();
      setUser(toAuthenticatedUser(identity.user));
      setProfile(toProfile(identity));
    } catch {
      // Ignore background refresh errors
    }
  }, []);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible" && user) {
        void refreshPermissions().catch(() => undefined);
      }
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => document.removeEventListener("visibilitychange", refreshWhenVisible);
  }, [refreshPermissions, user]);

  return (
    <AuthContext.Provider value={{ user, profile, loading, sessionExpired, signIn, signOut, refreshPermissions, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
