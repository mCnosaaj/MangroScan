import { auditService } from "./auditService";
import { supabase } from "./supabaseClient";
import type { Actor } from "./crudService";
import type { ProcessingCandidate, ProcessingJob, ProcessingStatus } from "../types";

interface ProcessingJobRow {
  id: string;
  mission_code: string;
  job_type: string;
  status: ProcessingStatus;
  run_type: ProcessingJob["runType"];
  model_version: string;
  progress: number;
  input_summary: string;
  output_summary: string;
  started_at: string;
  completed_at: string | null;
  error_message: string | null;
  parameters: string;
  target_tree_code: string | null;
  provider: string | null;
  candidate_summary: ProcessingCandidate[] | null;
}

const COLUMNS =
  "id, mission_code, job_type, status, run_type, model_version, progress, input_summary, output_summary, started_at, completed_at, error_message, parameters, target_tree_code, provider, candidate_summary";

type ProcessingJobPatch = Partial<Omit<ProcessingJob, "errorMessage">> & {
  errorMessage?: string | null;
};

function toProcessingJob(row: ProcessingJobRow): ProcessingJob {
  return {
    id: row.id,
    missionCode: row.mission_code,
    jobType: row.job_type,
    status: row.status,
    runType: row.run_type,
    modelVersion: row.model_version,
    progress: row.progress,
    inputSummary: row.input_summary,
    outputSummary: row.output_summary,
    startedAt: row.started_at,
    completedAt: row.completed_at ?? undefined,
    errorMessage: row.error_message ?? undefined,
    parameters: row.parameters,
    targetTreeCode: row.target_tree_code ?? undefined,
    provider: row.provider ?? undefined,
    candidateSummary: Array.isArray(row.candidate_summary) ? row.candidate_summary : [],
  };
}

function toRow(job: ProcessingJob, actor?: Actor): Record<string, unknown> {
  return {
    id: job.id,
    mission_code: job.missionCode,
    job_type: job.jobType,
    status: job.status,
    run_type: job.runType,
    model_version: job.modelVersion,
    progress: job.progress,
    input_summary: job.inputSummary,
    output_summary: job.outputSummary,
    started_at: job.startedAt,
    completed_at: job.completedAt ?? null,
    error_message: job.errorMessage ?? null,
    parameters: job.parameters,
    target_tree_code: job.targetTreeCode ?? null,
    provider: job.provider ?? null,
    candidate_summary: job.candidateSummary ?? [],
    ...(actor ? { created_by: actor.id ?? null } : {}),
  };
}

export const processingJobsService = {
  async list(): Promise<ProcessingJob[]> {
    const { data, error } = await supabase
      .from("processing_jobs")
      .select(COLUMNS)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toProcessingJob);
  },

  async create(job: ProcessingJob, actor: Actor): Promise<void> {
    const { error } = await supabase.from("processing_jobs").insert(toRow(job, actor));
    if (error) throw error;
    await auditService.log("processing_jobs", "create", job.id, actor.name, "Created processing job");
  },

  async update(id: string, patch: ProcessingJobPatch, actor: Actor): Promise<void> {
    const row: Record<string, unknown> = {};
    if (patch.status) row.status = patch.status;
    if (patch.progress != null) row.progress = patch.progress;
    if (patch.outputSummary != null) row.output_summary = patch.outputSummary;
    if (patch.completedAt != null) row.completed_at = patch.completedAt;
    if (patch.errorMessage !== undefined) row.error_message = patch.errorMessage ?? null;
    if (patch.provider !== undefined) row.provider = patch.provider ?? null;
    if (patch.candidateSummary !== undefined) row.candidate_summary = patch.candidateSummary ?? [];

    const { error } = await supabase.from("processing_jobs").update(row).eq("id", id);
    if (error) throw error;
    await auditService.log("processing_jobs", "update", id, actor.name, "Updated processing job");
  },
};
