import { aiApi, type ProcessingJobResource } from "../api/ai";
import { operationsApi } from "../api/operations";
import type { ProcessingJob, RunType } from "../types";

function runType(jobType: ProcessingJobResource["job_type"]): RunType {
  if (jobType === "detection") return "tree_detection";
  if (jobType === "classification") return "species_classification";
  return "full_pipeline";
}

function entity(item: ProcessingJobResource, missionCode: string): ProcessingJob {
  const status = item.job_status === "pending" ? "queued" : item.job_status;
  return {
    id: item.processing_job_id,
    missionCode,
    jobType: item.job_type,
    status,
    runType: runType(item.job_type),
    modelVersion: "Laravel-orchestrated",
    progress: status === "completed" ? 100 : status === "running" ? 50 : 0,
    inputSummary: JSON.stringify(item.input_summary ?? {}),
    outputSummary: JSON.stringify(item.output_summary ?? {}),
    startedAt: item.started_at ?? item.created_at ?? "",
    completedAt: item.completed_at ?? undefined,
    errorMessage: item.error_message ?? undefined,
    parameters: "",
    provider: "MangroScan Laravel API",
    candidateSummary: [],
  };
}

export const processingJobsService = {
  async list(): Promise<ProcessingJob[]> {
    const [jobs, missions] = await Promise.all([
      aiApi.listJobs({ per_page: 100 }),
      operationsApi.listMissions({ per_page: 100 }),
    ]);
    const codes = new Map(missions.map((mission) => [mission.mission_id, mission.mission_code]));
    return jobs.map((job) => entity(job, codes.get(job.mission_id) ?? job.mission_id));
  },
};
