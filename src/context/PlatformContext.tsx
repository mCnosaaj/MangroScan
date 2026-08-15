import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { platformApi, type ApiCapabilities, type ApiHealth } from "../api/platform";
import { apiConfigError, isApiConfigured } from "../api/client";

interface PlatformContextValue {
  checking: boolean;
  health: ApiHealth | null;
  capabilities: ApiCapabilities | null;
  error: string | null;
  refresh: () => Promise<void>;
}

const PlatformContext = createContext<PlatformContextValue | undefined>(undefined);

export function PlatformProvider({ children }: PropsWithChildren) {
  const [checking, setChecking] = useState(true);
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [capabilities, setCapabilities] = useState<ApiCapabilities | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isApiConfigured) {
      setError(apiConfigError);
      setChecking(false);
      return;
    }
    setChecking(true);
    try {
      const nextHealth = await platformApi.health();
      setHealth(nextHealth);
      const nextCapabilities = await platformApi.capabilities();
      setCapabilities(nextCapabilities);
      setError(nextHealth.status === "ok" ? null : "The MangroScan API reports degraded services.");
    } catch (failure) {
      setHealth(null);
      setCapabilities(null);
      setError(failure instanceof Error ? failure.message : "The MangroScan API is unavailable.");
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  return <PlatformContext.Provider value={{ checking, health, capabilities, error, refresh }}>
    {children}
  </PlatformContext.Provider>;
}

export function usePlatform() {
  const context = useContext(PlatformContext);
  if (!context) throw new Error("usePlatform must be used within PlatformProvider");
  return context;
}
