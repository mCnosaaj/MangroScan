import type { User } from "@supabase/supabase-js";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { profilesService, type Profile } from "../services/profilesService";
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
} from "../services/supabaseClient";

export type { Profile };

interface AuthResult {
  error: string | null;
}

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string, name: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const AUTH_CONNECTION_ERROR =
  "Could not connect to Supabase. Check VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and your network connection.";

export const isPublicSignupEnabled = import.meta.env.VITE_ENABLE_PUBLIC_SIGNUP === "true";

function formatAuthError(message: string | null | undefined) {
  if (!message) return null;
  if (message.toLowerCase().includes("failed to fetch")) {
    return AUTH_CONNECTION_ERROR;
  }
  return message;
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    const loadProfile = async (userId: string) => {
      const loadedProfile = await profilesService.getById(userId);
      setProfile(loadedProfile);
      return loadedProfile;
    };

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        await loadProfile(session.user.id).catch(() => setProfile(null));
      }
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        await loadProfile(session.user.id).catch(() => setProfile(null));
      } else {
        setProfile(null);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string): Promise<AuthResult> => {
    if (!isSupabaseConfigured) {
      return { error: supabaseConfigError ?? "Supabase is not configured." };
    }

    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error: formatAuthError(error?.message) };
    } catch (error) {
      return {
        error: formatAuthError(error instanceof Error ? error.message : "Authentication failed."),
      };
    }
  };

  const signUp = async (email: string, password: string, name: string): Promise<AuthResult> => {
    if (!isPublicSignupEnabled) {
      return { error: "Public registration is disabled. Ask a System Administrator to create or invite your account." };
    }

    if (!isSupabaseConfigured) {
      return { error: supabaseConfigError ?? "Supabase is not configured." };
    }

    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { name } },
      });
      return { error: formatAuthError(error?.message) };
    } catch (error) {
      return {
        error: formatAuthError(error instanceof Error ? error.message : "Account registration failed."),
      };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
