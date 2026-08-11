import { supabase } from "./supabaseClient";
import type { ProcessingJob, RunType } from "../types";

interface ProcessingJobRow {
  processing_job_id: string;
  survey_missions: { mission_code: string } | null;
  job_type: string;
  job_status: ProcessingJob["status"];
  capability: string | null;
  request_id: string | null;
  input_summary: unknown;
  output_summary: unknown;
  started_at: string | null;
  created_at: string;
  completed_at: string | null;
  error_message: string | null;
}

const COLUMNS =
  "processing_job_id, survey_missions(mission_code), job_type, job_status, capability, request_id, input_summary, output_summary, started_at, created_at, completed_at, error_message";

function toProcessingJob(row: ProcessingJobRow): ProcessingJob {
  const runType: RunType = [
    "tree_detection",
    "species_classification",
    "height_estimation",
    "age_estimation",
    "full_pipeline",
  ].includes(row.job_type)
    ? row.job_type as RunType
    : "full_pipeline";
  return {
    id: row.processing_job_id,
    missionCode: row.survey_missions?.mission_code ?? "Unknown mission",
    jobType: row.job_type,
    status: row.job_status,
    runType,
    modelVersion: row.capability ?? "FastAPI",
    progress: row.job_status === "completed" ? 100 : row.job_status === "running" ? 50 : 0,
    inputSummary: JSON.stringify(row.input_summary ?? {}),
    outputSummary: JSON.stringify(row.output_summary ?? {}),
    startedAt: row.started_at ?? row.created_at,
    completedAt: row.completed_at ?? undefined,
    errorMessage: row.error_message ?? undefined,
    parameters: row.request_id ?? "",
    provider: "MangroScan FastAPI",
    candidateSummary: [],
  };
}

export const processingJobsService = {
  async list(): Promise<ProcessingJob[]> {
    const { data, error } = await supabase
      .from("processing_jobs")
      .select(COLUMNS)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return ((data ?? []) as unknown as ProcessingJobRow[]).map(toProcessingJob);
  },
};
