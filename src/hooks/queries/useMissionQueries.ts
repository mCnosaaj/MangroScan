import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { operationsApi, type FlightWrite, type MissionWrite } from "../../api/operations";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";

export function useMissions(query = { per_page: 100 }, enabled = true) {
  return useQuery({
    queryKey: queryKeys.missions.list(query),
    queryFn: () => operationsApi.listMissions(query),
    staleTime: STALE_TIME.STANDARD,
    enabled,
  });
}

export function useMission(missionId: string, enabled = Boolean(missionId)) {
  return useQuery({
    queryKey: queryKeys.missions.detail(missionId),
    queryFn: () => operationsApi.getMission(missionId),
    staleTime: STALE_TIME.STANDARD,
    enabled: enabled && Boolean(missionId),
  });
}

export function useMissionFlights(missionId: string, enabled = Boolean(missionId)) {
  return useQuery({
    queryKey: queryKeys.missions.flights(missionId),
    queryFn: () => operationsApi.listFlights(missionId, { per_page: 100 }),
    staleTime: STALE_TIME.STANDARD,
    enabled: enabled && Boolean(missionId),
  });
}

export function useFlight(flightId: string, enabled = Boolean(flightId)) {
  return useQuery({
    queryKey: queryKeys.flights.detail(flightId),
    queryFn: () => operationsApi.getFlight(flightId),
    staleTime: STALE_TIME.STANDARD,
    enabled: enabled && Boolean(flightId),
  });
}

export function useMissionMutations() {
  const queryClient = useQueryClient();

  const createMission = useMutation({
    mutationFn: (body: MissionWrite) => operationsApi.createMission(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.lists() });
    },
  });

  const updateMission = useMutation({
    mutationFn: ({ id, body }: { id: string; body: MissionWrite }) => operationsApi.updateMission(id, body),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.lists() });
    },
  });

  const approveMission = useMutation({
    mutationFn: ({ id, decision, notes }: { id: string; decision: "approved" | "rejected"; notes?: string }) =>
      operationsApi.approveMission(id, decision, notes),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.lists() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });

  const startMission = useMutation({
    mutationFn: ({ id, startedAt }: { id: string; startedAt?: string }) => operationsApi.startMission(id, startedAt),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.lists() });
    },
  });

  const completeMission = useMutation({
    mutationFn: ({ id, endedAt, notes }: { id: string; endedAt?: string; notes?: string }) =>
      operationsApi.completeMission(id, endedAt, notes),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.lists() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });

  const createFlight = useMutation({
    mutationFn: ({ missionId, body }: { missionId: string; body: FlightWrite }) =>
      operationsApi.createFlight(missionId, body),
    onSuccess: (_data, { missionId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.flights(missionId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.missions.detail(missionId) });
    },
  });

  return {
    createMission,
    updateMission,
    approveMission,
    startMission,
    completeMission,
    createFlight,
  };
}
