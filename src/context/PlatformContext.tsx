import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import {
  platformApi,
  type ApiCapabilities,
  type ApiHealth,
  type FastApiHealth,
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

export function PlatformProvider({ children }: PropsWithChildren) {
  const [checking, setChecking] = useState(true);
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [fastApiHealth, setFastApiHealth] = useState<FastApiHealth | null>(null);
  const [capabilities, setCapabilities] = useState<ApiCapabilities | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isApiConfigured) {
      setError(apiConfigError);
      setChecking(false);
      return;
    }
    setChecking(true);

    const fastApiUrl =
      (import.meta.env.VITE_FASTAPI_URL as string | undefined) || "http://127.0.0.1:8001/api/v1/health";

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
    void refresh();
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

    const yoloDetection =
      fastApiHealth?.services?.yolo_detection ||
      fastApiHealth?.microservices?.yolo_detection?.status ||
      (fastApiHealth?.models_loaded?.detection ? "operational" : "offline");

    const speciesClassification =
      fastApiHealth?.services?.species_classification ||
      fastApiHealth?.microservices?.species_classification?.status ||
      (fastApiHealth?.models_loaded?.classification ? "operational" : "offline");

    const services = [api, database, storage, queue, fastApi, yoloDetection, speciesClassification];
    const operationalCount = services.filter((s) => s === "operational").length;

    let overall: "operational" | "degraded" | "offline" = "offline";
    if (operationalCount === services.length) {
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
