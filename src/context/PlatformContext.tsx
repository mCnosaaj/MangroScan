import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import {
  platformApi,
  type ApiCapabilities,
  type ApiHealth,
  type FastApiHealth,
  type MicroserviceHealthState,
  type SystemServiceHealth,
} from "../api/platform";
import { apiConfigError, isApiConfigured } from "../api/client";

interface PlatformContextValue {
  checking: boolean;
  health: ApiHealth | null;
  fastApiHealth: FastApiHealth | null;
  capabilities: ApiCapabilities | null;
  serviceStatus: SystemServiceHealth;
  overallStatus: "operational" | "degraded" | "offline";
  error: string | null;
  refresh: () => Promise<void>;
}

const PlatformContext = createContext<PlatformContextValue | undefined>(undefined);

function resolveFastApiHealthUrl(): string | undefined {
  const configured = (import.meta.env.VITE_FASTAPI_URL as string | undefined)?.trim();
  if (configured) return configured;
  if (import.meta.env.DEV) return undefined; // Let platformCore route through /ai-api proxy in dev.
  const host = typeof window !== "undefined" && window.location.hostname ? window.location.hostname : "127.0.0.1";
  return `http://${host}:8001/api/v1/health`;
}

export function PlatformProvider({ children }: PropsWithChildren) {
  const [checking, setChecking] = useState(true);
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [fastApiHealth, setFastApiHealth] = useState<FastApiHealth | null>(null);
  const [capabilities, setCapabilities] = useState<ApiCapabilities | null>(null);
  const [error, setError] = useState<string | null>(null);
  const startupRetriesRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const refreshRef = useRef<(() => Promise<void>) | null>(null);

  const refresh = useCallback(async () => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    if (!isApiConfigured) {
      setError(apiConfigError);
      setChecking(false);
      return;
    }
    setChecking(true);

    const fastApiUrl = resolveFastApiHealthUrl();

    try {
      const [nextHealth, nextCapabilities, nextFastApi] = await Promise.all([
        platformApi.health().catch(() => null),
        platformApi.capabilities().catch(() => null),
        platformApi.fastApiHealth(fastApiUrl).catch(() => ({ status: "unavailable" as const })),
      ]);

      setHealth(nextHealth);
      setCapabilities(nextCapabilities);
      setFastApiHealth(nextFastApi);

      if (!nextHealth) {
        setError("The MangroScan Core API is unavailable.");
      } else if (nextHealth.status !== "ok" || nextFastApi?.status !== "healthy") {
        setError("One or more MangroScan services report degraded health.");
      } else {
        setError(null);
      }

      // Retry briefly during cold startup while Uvicorn finishes loading YOLO weights.
      if (
        (nextHealth === null || nextFastApi?.status === "unavailable") &&
        startupRetriesRef.current < 3
      ) {
        startupRetriesRef.current += 1;
        retryTimerRef.current = window.setTimeout(() => {
          void refreshRef.current?.();
        }, 3500);
      } else if (nextHealth?.status === "ok" && nextFastApi?.status === "healthy") {
        startupRetriesRef.current = 0;
      }
    } catch (failure) {
      setHealth(null);
      setFastApiHealth(null);
      setCapabilities(null);
      setError(failure instanceof Error ? failure.message : "The MangroScan API is unavailable.");
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    void refresh();
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, [refresh]);

  const serviceStatus = useMemo<SystemServiceHealth>(() => {
    const api = health?.status === "ok" ? "operational" : "offline";
    const database = health?.db === "ok" ? "operational" : "offline";
    const storage = health?.storage === "ok" ? "operational" : "offline";
    const queue = health?.queue === "ok" ? "operational" : "offline";

    const fastApi =
      fastApiHealth?.status === "healthy"
        ? "operational"
        : fastApiHealth?.status === "degraded"
          ? "degraded"
          : "offline";

    const yoloDetection: MicroserviceHealthState =
      fastApiHealth?.services?.yolo_detection ||
      fastApiHealth?.microservices?.yolo_detection?.status ||
      (fastApiHealth?.models_loaded?.detection ? "operational" : "offline");

    const hasIntegratedSpecies =
      Boolean(fastApiHealth?.microservices?.species_classification?.loaded) ||
      (Boolean(fastApiHealth?.microservices?.yolo_detection?.loaded) &&
        (fastApiHealth?.microservices?.yolo_detection?.task === "segment" ||
          (fastApiHealth?.microservices?.yolo_detection?.classes_count ?? 0) > 1));

    const speciesClassification: MicroserviceHealthState =
      fastApiHealth?.services?.species_classification ||
      fastApiHealth?.microservices?.species_classification?.status ||
      (fastApiHealth?.models_loaded?.classification || hasIntegratedSpecies
        ? "operational"
        : fastApiHealth?.status === "healthy"
          ? "disabled"
          : "offline");

    const requiredServices = [api, database, storage, queue, fastApi, yoloDetection];
    const operationalCount = requiredServices.filter((s) => s === "operational").length;
    const classificationHealthy =
      speciesClassification === "operational" || speciesClassification === "disabled";

    let overall: "operational" | "degraded" | "offline" = "offline";
    if (operationalCount === requiredServices.length && classificationHealthy) {
      overall = "operational";
    } else if (operationalCount > 0) {
      overall = "degraded";
    }

    return {
      api,
      database,
      storage,
      queue,
      fastApi,
      yoloDetection,
      speciesClassification,
      overall,
    };
  }, [health, fastApiHealth]);

  return (
    <PlatformContext.Provider
      value={{
        checking,
        health,
        fastApiHealth,
        capabilities,
        serviceStatus,
        overallStatus: serviceStatus.overall,
        error,
        refresh,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform() {
  const context = useContext(PlatformContext);
  if (!context) throw new Error("usePlatform must be used within PlatformProvider");
  return context;
}
