import {
  AlertTriangle,
  Button,
  ClassifierDisclaimer,
  Empty,
  MangroveDetectionPanel,
  PageHeader,
  Play,
  Progress,
  RefreshCw,
  StartProcessingJobModal,
  StatCard,
  StatusBadge,
  canManageAiResults,
  label,
  useApp,
  useAuth,
  useState,
} from "./shared";
import { formatDateTime } from "../../utils/date";

export function AIProcessingPage() {
  const { processingJobs: jobs, retryProcessingJob } = useApp();
  const [creating, setCreating] = useState(false);
  const { profile } = useAuth();
  const canEditAi = canManageAiResults(profile?.role);

  return (
    <div className="page">
      <PageHeader
        actions={canEditAi ? <Button icon={<Play size={17} />} onClick={() => setCreating(true)}>Start Processing Job</Button> : undefined}
        description="Track MangroScan model runs from accepted field data to georeferenced ecological results."
        eyebrow="processing_jobs - model_runs - ai_model_versions"
        title="AI Processing Job Monitor"
      />
      <ClassifierDisclaimer />
      <MangroveDetectionPanel />
      <section className="stats-grid">
        <StatCard label="Queued" value={jobs.filter((j) => j.status === "queued").length.toString()} />
        <StatCard label="Running" value={jobs.filter((j) => j.status === "running").length.toString()} tone="cyan" />
        <StatCard label="Completed" value={jobs.filter((j) => j.status === "completed").length.toString()} />
        <StatCard label="Failed" value={jobs.filter((j) => j.status === "failed").length.toString()} tone="red" />
      </section>
      <section className="job-grid">
        {jobs.map((job) => (
          <article className="panel job-card" key={job.id}>
            <div className="job-card__header">
              <div>
                <span className="eyebrow">{job.id} - {label(job.runType)}</span>
                <h3>{job.jobType}</h3>
              </div>
              <StatusBadge status={job.status} />
            </div>
            <Progress value={job.progress} />
            <dl>
              <div><dt>Mission</dt><dd>{job.missionCode}</dd></div>
              <div><dt>Model version</dt><dd>{job.modelVersion}</dd></div>
              <div><dt>Input</dt><dd>{job.inputSummary}</dd></div>
              <div><dt>Output</dt><dd>{job.outputSummary}</dd></div>
              <div><dt>Parameters</dt><dd>{job.parameters}</dd></div>
              <div><dt>Time</dt><dd>{formatDateTime(job.startedAt)}{job.completedAt ? ` - ${formatDateTime(job.completedAt)}` : ""}</dd></div>
            </dl>
            {job.candidateSummary?.length ? (
              <div className="candidate-list">
                {job.candidateSummary.map((candidate) => (
                  <span key={`${job.id}-${candidate.rank}`}>
                    #{candidate.rank} <em>{candidate.scientificName}</em> {candidate.confidence.toFixed(1)}%
                  </span>
                ))}
              </div>
            ) : null}
            {job.errorMessage && <p className="error-message"><AlertTriangle size={16} /> {job.errorMessage}</p>}
            {canEditAi && job.status === "failed" && (
              <Button icon={<RefreshCw size={16} />} onClick={() => retryProcessingJob(job.id)}>
                Retry Processing Job
              </Button>
            )}
          </article>
        ))}
        <Empty show={!jobs.length} />
      </section>
      <StartProcessingJobModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
