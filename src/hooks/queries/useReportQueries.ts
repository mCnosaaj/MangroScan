import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { governanceApi, type ReportDraftInput, type ReportUpdateInput } from "../../api/governance";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";

export function useReports(query = { per_page: 100, page: 1 }, enabled = true) {
  return useQuery({
    queryKey: queryKeys.reports.list(query),
    queryFn: () => governanceApi.listReports(query),
    staleTime: STALE_TIME.STANDARD,
    enabled,
  });
}

export function useReport(reportId: string, enabled = Boolean(reportId)) {
  return useQuery({
    queryKey: queryKeys.reports.detail(reportId),
    queryFn: () => governanceApi.getReport(reportId),
    staleTime: STALE_TIME.STANDARD,
    enabled: enabled && Boolean(reportId),
  });
}

export function useReportPreview(reportId: string, enabled = Boolean(reportId)) {
  return useQuery({
    queryKey: queryKeys.reports.preview(reportId),
    queryFn: () => governanceApi.getReportPreview(reportId),
    staleTime: STALE_TIME.STANDARD,
    enabled: enabled && Boolean(reportId),
  });
}

export function useExportedFiles(reportId?: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.reports.exportedFiles(reportId),
    queryFn: () => governanceApi.listExportedFiles(reportId ? { report_id: reportId, page: 1 } : { page: 1 }),
    staleTime: STALE_TIME.STANDARD,
    enabled,
  });
}

export function useReportMutations() {
  const queryClient = useQueryClient();

  const createReport = useMutation({
    mutationFn: (body: ReportDraftInput) => governanceApi.createReport(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.lists() });
    },
  });

  const updateReport = useMutation({
    mutationFn: ({ id, body }: { id: string; body: ReportUpdateInput }) => governanceApi.updateReport(id, body),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.lists() });
    },
  });

  const approveReport = useMutation({
    mutationFn: ({ id, decision, notes }: { id: string; decision: "approved" | "rejected"; notes?: string | null }) =>
      governanceApi.approveReport(id, { decision, notes }),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.lists() });
    },
  });

  return {
    createReport,
    updateReport,
    approveReport,
  };
}
