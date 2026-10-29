import { useQuery } from "@tanstack/react-query";
import { aiApi } from "../../api/ai";
import type { ApiQuery } from "../../api/client";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";

export function useAiModels(query: ApiQuery = {}, enabled = true) {
  return useQuery({
    queryKey: queryKeys.aiModels.list(query),
    queryFn: () => aiApi.listModels(query),
    staleTime: STALE_TIME.REFERENCE,
    enabled,
  });
}

export function useAiModel(modelId: string, enabled = Boolean(modelId)) {
  return useQuery({
    queryKey: queryKeys.aiModels.detail(modelId),
    queryFn: () => aiApi.getModel(modelId),
    staleTime: STALE_TIME.REFERENCE,
    enabled: enabled && Boolean(modelId),
  });
}

export function useAiServiceOverview(enabled = true) {
  return useQuery({
    queryKey: queryKeys.dashboard.adminSnapshot(),
    queryFn: () => aiApi.getServiceOverview(),
    staleTime: STALE_TIME.REFERENCE,
    enabled,
  });
}

export function useProcessingJobs(query: ApiQuery = {}, enabled = true) {
  return useQuery({
    queryKey: queryKeys.processingJobs.list(query),
    queryFn: () => aiApi.listJobs(query),
    staleTime: STALE_TIME.STANDARD,
    enabled,
  });
}

export function useProcessingJob(jobId: string, enabled = Boolean(jobId)) {
  return useQuery({
    queryKey: queryKeys.processingJobs.detail(jobId),
    queryFn: () => aiApi.getJob(jobId),
    // Poll only if active
    refetchInterval: (query) => {
      const status = query.state.data?.job?.job_status;
      if (status === "pending" || status === "running") {
        return 3_000; // Poll every 3 seconds while active
      }
      return false; // Stop polling on completion/failure
    },
    staleTime: STALE_TIME.FAST,
    enabled: enabled && Boolean(jobId),
  });
}
