import { useQuery } from "@tanstack/react-query";
import { adminAccessApi } from "../../api/adminAccess";
import type { ApiQuery } from "../../api/client";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";

export function useUsers(query: ApiQuery = { per_page: 100 }, enabled = true) {
  return useQuery({
    queryKey: queryKeys.users.list(query),
    queryFn: () => adminAccessApi.listUsers(query),
    staleTime: STALE_TIME.STANDARD,
    enabled,
  });
}

export function useUser(userId: string, enabled = Boolean(userId)) {
  return useQuery({
    queryKey: queryKeys.users.detail(userId),
    queryFn: () => adminAccessApi.getUser(userId),
    staleTime: STALE_TIME.STANDARD,
    enabled: enabled && Boolean(userId),
  });
}

export function useOrganizations(query: ApiQuery = { per_page: 100 }, enabled = true) {
  return useQuery({
    queryKey: ["organizations", query],
    queryFn: () => adminAccessApi.listOrganizations(query),
    staleTime: STALE_TIME.REFERENCE,
    enabled,
  });
}

export function useRoles(enabled = true) {
  return useQuery({
    queryKey: ["roles"],
    queryFn: () => adminAccessApi.listRoles(),
    staleTime: STALE_TIME.STATIC,
    enabled,
  });
}
