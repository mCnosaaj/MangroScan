import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { hardwareApi, type BatteryCreate, type DroneCreate } from "../../api/hardware";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";

export function useDrones(query = { per_page: 100 }, enabled = true) {
  return useQuery({
    queryKey: queryKeys.drones.list(query),
    queryFn: () => hardwareApi.listDrones(query),
    staleTime: STALE_TIME.REFERENCE,
    enabled,
  });
}

export function useDrone(droneId: string, enabled = Boolean(droneId)) {
  return useQuery({
    queryKey: queryKeys.drones.detail(droneId),
    queryFn: () => hardwareApi.getDrone(droneId),
    staleTime: STALE_TIME.REFERENCE,
    enabled: enabled && Boolean(droneId),
  });
}

export function useBatteries(query = { per_page: 100 }, enabled = true) {
  return useQuery({
    queryKey: queryKeys.batteries.list(query),
    queryFn: () => hardwareApi.listBatteries(query).catch(() => []),
    staleTime: STALE_TIME.REFERENCE,
    enabled,
  });
}

export function useHardwareMutations() {
  const queryClient = useQueryClient();

  const createDrone = useMutation({
    mutationFn: (body: DroneCreate) => hardwareApi.createDrone(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.drones.lists() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.lookups.all });
    },
  });

  const updateDrone = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<DroneCreate> }) => hardwareApi.updateDrone(id, body),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.drones.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.drones.lists() });
    },
  });

  const deleteDrone = useMutation({
    mutationFn: (id: string) => hardwareApi.deleteDrone(id),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.drones.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.drones.lists() });
    },
  });

  const createBattery = useMutation({
    mutationFn: (body: BatteryCreate) => hardwareApi.createBattery(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.batteries.lists() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.lookups.all });
    },
  });

  return {
    createDrone,
    updateDrone,
    deleteDrone,
    createBattery,
  };
}
