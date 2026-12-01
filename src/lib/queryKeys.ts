export const STALE_TIME = {
  REALTIME: 0,
  FAST: 15_000,           // 15 seconds (active telemetry, job status)
  STANDARD: 60_000,       // 1 minute (missions, trees, reports, captured assets)
  REFERENCE: 10 * 60_000, // 10 minutes (drones, batteries, ai models, candidates, auth/me)
  STATIC: 45 * 60_000,    // 45 minutes (sites, boundaries, plots, species catalog)
} as const;

export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    me: () => [...queryKeys.auth.all, "me"] as const,
    effectivePermissions: () => [...queryKeys.auth.all, "permissions"] as const,
  },
  lookups: {
    all: ["lookups"] as const,
    bundle: (role?: string | null) => [...queryKeys.lookups.all, "bundle", role ?? "anonymous"] as const,
  },
  sites: {
    all: ["sites"] as const,
    lists: () => [...queryKeys.sites.all, "list"] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.sites.lists(), filters] as const,
    entities: (filters?: Record<string, unknown>) => [...queryKeys.sites.all, "entities", filters] as const,
    details: () => [...queryKeys.sites.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.sites.details(), id] as const,
    boundaries: (siteId: string) => [...queryKeys.sites.detail(siteId), "boundaries"] as const,
    plots: (siteId: string) => [...queryKeys.sites.detail(siteId), "plots"] as const,
    map: (siteId: string) => [...queryKeys.sites.detail(siteId), "map"] as const,
  },
  drones: {
    all: ["drones"] as const,
    lists: () => [...queryKeys.drones.all, "list"] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.drones.lists(), filters] as const,
    details: () => [...queryKeys.drones.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.drones.details(), id] as const,
  },
  batteries: {
    all: ["batteries"] as const,
    lists: () => [...queryKeys.batteries.all, "list"] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.batteries.lists(), filters] as const,
    details: () => [...queryKeys.batteries.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.batteries.details(), id] as const,
  },
  aiModels: {
    all: ["aiModels"] as const,
    lists: () => [...queryKeys.aiModels.all, "list"] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.aiModels.lists(), filters] as const,
    details: () => [...queryKeys.aiModels.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.aiModels.details(), id] as const,
  },
  teamCandidates: {
    all: ["teamCandidates"] as const,
    list: () => [...queryKeys.teamCandidates.all, "list"] as const,
  },
  missions: {
    all: ["missions"] as const,
    lists: () => [...queryKeys.missions.all, "list"] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.missions.lists(), filters] as const,
    details: () => [...queryKeys.missions.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.missions.details(), id] as const,
    flights: (missionId: string) => [...queryKeys.missions.detail(missionId), "flights"] as const,
    workspace: (missionId: string) => [...queryKeys.missions.detail(missionId), "workspace"] as const,
  },
  flights: {
    all: ["flights"] as const,
    details: () => [...queryKeys.flights.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.flights.details(), id] as const,
    media: (flightId: string) => [...queryKeys.flights.detail(flightId), "media"] as const,
  },
  treeObservations: {
    all: ["treeObservations"] as const,
    lists: () => [...queryKeys.treeObservations.all, "list"] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.treeObservations.lists(), filters] as const,
    details: () => [...queryKeys.treeObservations.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.treeObservations.details(), id] as const,
    species: (treeId: string) => [...queryKeys.treeObservations.detail(treeId), "species"] as const,
    heights: (treeId: string) => [...queryKeys.treeObservations.detail(treeId), "heights"] as const,
    ages: (treeId: string) => [...queryKeys.treeObservations.detail(treeId), "ages"] as const,
    geoJson: (missionId: string) => [...queryKeys.treeObservations.all, "geojson", missionId] as const,
  },
  reports: {
    all: ["reports"] as const,
    lists: () => [...queryKeys.reports.all, "list"] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.reports.lists(), filters] as const,
    details: () => [...queryKeys.reports.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.reports.details(), id] as const,
    preview: (id: string) => [...queryKeys.reports.detail(id), "preview"] as const,
    exportedFiles: (reportId?: string) => [...queryKeys.reports.all, "exportedFiles", reportId] as const,
  },
  users: {
    all: ["users"] as const,
    lists: () => [...queryKeys.users.all, "list"] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.users.lists(), filters] as const,
    details: () => [...queryKeys.users.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.users.details(), id] as const,
  },
  capturedAssets: {
    all: ["capturedAssets"] as const,
    lists: () => [...queryKeys.capturedAssets.all, "list"] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.capturedAssets.lists(), filters] as const,
    details: () => [...queryKeys.capturedAssets.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.capturedAssets.details(), id] as const,
  },
  dashboard: {
    all: ["dashboard"] as const,
    overview: (role?: string | null) => [...queryKeys.dashboard.all, "overview", role ?? "all"] as const,
    adminSnapshot: () => [...queryKeys.dashboard.all, "adminSnapshot"] as const,
  },
  processingJobs: {
    all: ["processingJobs"] as const,
    lists: () => [...queryKeys.processingJobs.all, "list"] as const,
    list: (filters?: Record<string, unknown>) => [...queryKeys.processingJobs.lists(), filters] as const,
    detail: (id: string) => [...queryKeys.processingJobs.all, "detail", id] as const,
  },
};
