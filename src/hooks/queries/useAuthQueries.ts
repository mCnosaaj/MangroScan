import { useQuery } from "@tanstack/react-query";
import { authApi } from "../../api/auth";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";

export function useAuthMe(enabled = true) {
  return useQuery({
    queryKey: queryKeys.auth.me(),
    queryFn: () => authApi.me(),
    staleTime: STALE_TIME.REFERENCE,
    enabled,
  });
}

export function useEffectivePermissions(userId?: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.auth.effectivePermissions(),
    queryFn: () => authApi.permissions(),
    staleTime: STALE_TIME.REFERENCE,
    enabled: enabled && Boolean(userId),
  });
}
