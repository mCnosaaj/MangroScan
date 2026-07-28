import type { Session, User } from "@supabase/supabase-js";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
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
  const currentUserIdRef = useRef<string | null>(null);
  const sessionSyncRef = useRef<Promise<void> | null>(null);
  const sessionInitializedRef = useRef(false);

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

    // Supabase re-emits auth events on token refresh and whenever the tab regains
    // focus, each time with a fresh user object. Only react when the signed-in
    // identity actually changes -- otherwise `user` churns, which re-runs the
    // workspace data load and unmounts the current page, wiping in-progress UI
    // state (e.g. a detection result).
    const syncSession = async (session: Session | null) => {
      const nextUser = session?.user ?? null;
      const nextUserId = nextUser?.id ?? null;
      if (nextUserId === currentUserIdRef.current && sessionSyncRef.current) {
        await sessionSyncRef.current;
        return;
      }
      if (nextUserId === currentUserIdRef.current && sessionInitializedRef.current) return;
      currentUserIdRef.current = nextUserId;
      setLoading(true);
      const sync = (async () => {
        setUser(nextUser);
        if (nextUser) {
          await loadProfile(nextUser.id).catch(() => setProfile(null));
        } else {
          setProfile(null);
        }
      })();
      sessionSyncRef.current = sync;
      try {
        await sync;
      } finally {
        if (currentUserIdRef.current === nextUserId && sessionSyncRef.current === sync) {
          sessionSyncRef.current = null;
          sessionInitializedRef.current = true;
          setLoading(false);
        }
      }
    };

    supabase.auth.getSession()
      .then(({ data: { session } }) => syncSession(session))
      .catch(() => {
        sessionInitializedRef.current = true;
        setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void syncSession(session);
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
