import {
  AlertTriangle,
  ArrowLeft,
  BrainCircuit,
  CheckCircle2,
  FileImage,
  FileVideo,
  RefreshCw,
  RotateCcw,
  WifiOff,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { researcherMediaService } from "../../services/researcherMediaService";
import {
  activeJob,
  capabilityChoices,
  confidenceLabel,
  humanFileSize,
  mediaKind,
  processingBlockReason,
  type CapturedAsset,
  type CapturedAssetDetail,
  type MediaProcessingJob,
} from "../../services/researcherMediaTypes";
import type { AiCapability } from "../../services/fastApiTypes";
import { useAuth } from "../../context/AuthContext";
import { hasPermission } from "../../lib/authz";

const dateTime = (value: string | null) => value
  ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "Not recorded";

const metadataValue = (metadata: Record<string, unknown>, keys: string[]): string | null => {
  for (const key of keys) {
    const value = metadata[key];
    if (typeof value === "string" || typeof value === "number") return String(value);
  }
  return null;
};

const locationLabel = (value: unknown): string => {
  if (!value) return "Not recorded";
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    const coordinates = (value as { coordinates?: unknown }).coordinates;
    if (Array.isArray(coordinates) && coordinates.length >= 2) return `${coordinates[1]}, ${coordinates[0]}`;
  }
  return "Recorded in spatial metadata";
};

function ErrorPanel({ message, retry }: { message: string; retry: () => void }) {
  return <section className="enterprise-error" role="alert">
    <div><strong>Captured media needs attention</strong><p>{message}</p></div>
    <Button icon={<RefreshCw size={15}/>} onClick={retry} variant="outline">Retry</Button>
  </section>;
}

function MediaThumb({ asset }: { asset: CapturedAsset }) {
  const kind = mediaKind(asset.mimeType, asset.fileName);
  if (asset.previewUrl && kind === "image") {
    return <img alt="" className="captured-media-thumb" loading="lazy" src={asset.previewUrl}/>;
  }
  return <div className="captured-media-thumb captured-media-thumb--placeholder" aria-hidden="true">
    {kind === "video" ? <FileVideo size={24}/> : <FileImage size={24}/>}
  </div>;
}

export function ResearcherCapturedAssetsPage() {
  const { mediaId } = useParams();
  return mediaId ? <CapturedAssetDetailPage mediaId={mediaId}/> : <CapturedAssetDirectory/>;
}

function CapturedAssetDirectory() {
  const [assets, setAssets] = useState<CapturedAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    query: "",
    mission: "",
    site: "",
    media: "",
    status: "",
    uploader: "",
    flight: "",
    from: "",
    to: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setAssets(await researcherMediaService.list());
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "Captured media could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const choices = useMemo(() => ({
    missions: [...new Map(assets.map((asset) => [asset.missionId, `${asset.missionCode} · ${asset.missionTitle}`])).entries()],
    sites: [...new Map(assets.map((asset) => [asset.siteId, asset.siteName])).entries()],
    uploaders: [...new Map(assets.map((asset) => [asset.uploaderId ?? asset.uploaderName, asset.uploaderName])).entries()],
    flights: [...new Map(assets.map((asset) => [asset.flightId, asset.flightCode])).entries()],
    statuses: [...new Set(assets.map((asset) => asset.processingStatus))],
  }), [assets]);

  const filtered = useMemo(() => assets.filter((asset) => {
    const search = `${asset.fileName} ${asset.missionCode} ${asset.missionTitle} ${asset.siteName} ${asset.flightCode} ${asset.uploaderName}`.toLowerCase();
    const captured = new Date(asset.capturedAt ?? asset.uploadedAt);
    return (!filters.query || search.includes(filters.query.toLowerCase()))
      && (!filters.mission || asset.missionId === filters.mission)
      && (!filters.site || asset.siteId === filters.site)
      && (!filters.media || mediaKind(asset.mimeType, asset.fileName) === filters.media)
      && (!filters.status || asset.processingStatus === filters.status)
      && (!filters.uploader || (asset.uploaderId ?? asset.uploaderName) === filters.uploader)
      && (!filters.flight || asset.flightId === filters.flight)
      && (!filters.from || captured >= new Date(`${filters.from}T00:00:00`))
      && (!filters.to || captured <= new Date(`${filters.to}T23:59:59.999`));
  }), [assets, filters]);

  const setFilter = (key: keyof typeof filters, value: string) =>
    setFilters((current) => ({ ...current, [key]: value }));

  return <div className="page researcher-media-page">
    <PageHeader
      eyebrow="Researcher · Mobile evidence"
      title="Captured Assets"
      description="Browse private photos and videos synchronized by field operators, then open an asset to run durable, mission-linked AI processing."
      actions={<Button icon={<RefreshCw size={16}/>} onClick={() => void load()} variant="outline">Refresh</Button>}
    />

    {!navigator.onLine && <section className="notice notice--warning"><WifiOff size={19}/><div><strong>You are offline</strong><p>Showing the most recently loaded view. Processing and secure previews require a connection.</p></div></section>}
    {error && <ErrorPanel message={error} retry={() => void load()}/>}

    <section className="panel captured-media-filters" aria-label="Captured asset filters">
      <div className="captured-media-filter-heading"><div><span className="section-kicker">Evidence scope</span><h2>Filter mobile uploads</h2></div><strong>{filtered.length} of {assets.length} assets</strong></div>
      <div className="captured-media-filter-grid">
        <label><span>Search</span><input placeholder="File, mission, flight, uploader" value={filters.query} onChange={(event) => setFilter("query", event.target.value)}/></label>
        <label><span>Mission</span><select value={filters.mission} onChange={(event) => setFilter("mission", event.target.value)}><option value="">All missions</option>{choices.missions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label><span>Site</span><select value={filters.site} onChange={(event) => setFilter("site", event.target.value)}><option value="">All sites</option>{choices.sites.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label><span>Media</span><select value={filters.media} onChange={(event) => setFilter("media", event.target.value)}><option value="">Images and videos</option><option value="image">Images</option><option value="video">Videos</option></select></label>
        <label><span>Status</span><select value={filters.status} onChange={(event) => setFilter("status", event.target.value)}><option value="">All states</option>{choices.statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        <label><span>Uploader</span><select value={filters.uploader} onChange={(event) => setFilter("uploader", event.target.value)}><option value="">All uploaders</option>{choices.uploaders.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label><span>Flight</span><select value={filters.flight} onChange={(event) => setFilter("flight", event.target.value)}><option value="">All flights</option>{choices.flights.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label><span>Captured from</span><input type="date" value={filters.from} onChange={(event) => setFilter("from", event.target.value)}/></label>
        <label><span>Captured to</span><input type="date" value={filters.to} onChange={(event) => setFilter("to", event.target.value)}/></label>
      </div>
    </section>

    {loading ? <section className="analysis-loading" role="status">Loading secure mobile uploads…</section> : null}
    {!loading && !error && !filtered.length ? <section className="panel empty-state">
      <FileImage size={30}/><h2>No captured assets match this view</h2>
      <p>Clear filters, or wait for a field operator to synchronize a completed mobile upload.</p>
    </section> : null}
    {!loading && filtered.length ? <section className="panel table-panel captured-media-table">
      <div className="table-scroll"><table>
        <caption className="sr-only">Mobile-captured assets available for researcher processing</caption>
        <thead><tr><th>Asset</th><th>Mission / site</th><th>Flight / uploader</th><th>Captured</th><th>Size / type</th><th>Processing</th><th>Action</th></tr></thead>
        <tbody>{filtered.map((asset) => <tr key={asset.id}>
          <td><div className="captured-media-name"><MediaThumb asset={asset}/><div><strong>{asset.fileName}</strong><small>{asset.mimeType ?? asset.mediaType}</small></div></div></td>
          <td>{asset.missionCode}<small className="table-subtext">{asset.siteName}</small></td>
          <td>{asset.flightCode}<small className="table-subtext">{asset.uploaderName}</small><small className="table-subtext">{asset.flightReviewStatus.replaceAll("_", " ")}</small></td>
          <td>{dateTime(asset.capturedAt)}<small className="table-subtext">Uploaded {dateTime(asset.uploadedAt)}</small></td>
          <td>{humanFileSize(asset.fileSizeBytes)}<small className="table-subtext">{mediaKind(asset.mimeType, asset.fileName) ?? "unsupported"}</small></td>
          <td><StatusBadge status={asset.processingStatus}/><small className="table-subtext">Upload: {asset.uploadStatus.replaceAll("_", " ")}</small>{asset.readinessBlockMessage ? <small className="table-subtext">{asset.readinessBlockCode}: {asset.readinessBlockMessage}</small> : null}</td>
          <td><Link className="button button--outline button--sm" to={`/research/captured-assets/${asset.id}`}>Open workspace</Link></td>
        </tr>)}</tbody>
      </table></div>
    </section> : null}
  </div>;
}

function ResultSummary({ job, isVideo }: { job: MediaProcessingJob; isVideo: boolean }) {
  const detected = job.results.filter((result) => result.boundingBox || result.detectionConfidence != null);
  const classified = job.results.filter((result) => result.speciesName);
  const lowConfidence = job.results.filter((result) =>
    (result.detectionConfidence != null && result.detectionConfidence < 0.8)
    || (result.speciesConfidence != null && result.speciesConfidence < 0.8)
  );
  const reportedCount = typeof job.outputSummary.tree_count === "number"
    ? job.outputSummary.tree_count
    : typeof job.outputSummary.trees_detected === "number" ? job.outputSummary.trees_detected : detected.length;
  return <div className="captured-result-summary">
    <div className="captured-result-metrics">
      <article><span>{isVideo ? "Detections across processed frames" : "Trees detected"}</span><strong>{reportedCount}</strong></article>
      <article><span>Species predictions</span><strong>{classified.length}</strong></article>
      <article><span>Low confidence</span><strong>{lowConfidence.length}</strong></article>
      <article><span>Persisted rows</span><strong>{job.results.length}</strong></article>
    </div>
    {isVideo && <p className="captured-video-guidance"><AlertTriangle size={16}/>Video detections are per processed frame and are not a unique tracked-tree count.</p>}
    {job.annotatedOutputUrl && (isVideo
      ? <video className="captured-annotated-output" controls preload="metadata" src={job.annotatedOutputUrl}/>
      : <img alt="Annotated inference output" className="captured-annotated-output" src={job.annotatedOutputUrl}/>)}
    {job.results.length ? <div className="table-scroll"><table><thead><tr><th>Frame / record</th><th>Detection</th><th>Species</th><th>Validation</th></tr></thead>
      <tbody>{job.results.slice(0, 100).map((result) => <tr key={result.id}>
        <td>{result.frameNumber == null ? "Asset" : `Frame ${result.frameNumber}`}<small className="table-subtext">Detection {result.detectionIndex ?? "—"}</small></td>
        <td>{confidenceLabel(result.detectionConfidence)}<small className="table-subtext">{result.boundingBox ? JSON.stringify(result.boundingBox) : "No bounding box"}</small></td>
        <td>{result.speciesName ?? "Not classified"}<small className="table-subtext">{confidenceLabel(result.speciesConfidence)}</small></td>
        <td><StatusBadge status={result.validationStatus}/></td>
      </tr>)}</tbody>
    </table></div> : <p className="captured-no-results">No row-level results were returned for this job.</p>}
  </div>;
}

function CapturedAssetDetailPage({ mediaId }: { mediaId: string }) {
  const { profile } = useAuth();
  const canProcess = hasPermission(profile?.permissions ?? [], "media_assets.process");
  const [detail, setDetail] = useState<CapturedAssetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [capability, setCapability] = useState<AiCapability | "">("");
  const [classificationConfirmed, setClassificationConfirmed] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const next = await researcherMediaService.detail(mediaId);
      setDetail(next);
      setServiceId((current) => current || next.services.find((service) => service.enabled)?.id || "");
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "The asset workspace could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [mediaId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => researcherMediaService.subscribe(mediaId, () => { void load(true); }), [load, mediaId]);
  useEffect(() => {
    if (!detail || !activeJob(detail.jobs)) return;
    const timer = window.setInterval(() => { void load(true); }, 4000);
    return () => window.clearInterval(timer);
  }, [detail, load]);

  const service = detail?.services.find((item) => item.id === serviceId) ?? null;
  const choices = useMemo(() => detail ? capabilityChoices(detail.asset, service) : [], [detail, service]);
  useEffect(() => {
    const selected = choices.find((choice) => choice.code === capability && choice.available);
    if (selected) return;
    setCapability((choices.find((choice) => choice.recommended && choice.available) ?? choices.find((choice) => choice.available))?.code ?? "");
  }, [capability, choices]);
  useEffect(() => { setClassificationConfirmed(false); }, [capability]);

  if (loading && !detail) return <div className="page"><section className="analysis-loading" role="status">Opening secure asset workspace…</section></div>;
  if (error && !detail) return <div className="page"><Link className="button button--ghost button--sm" to="/research/captured-assets"><ArrowLeft size={15}/>Captured assets</Link><ErrorPanel message={error} retry={() => void load()}/></div>;
  if (!detail) return null;

  const { asset, jobs } = detail;
  const kind = mediaKind(asset.mimeType, asset.fileName);
  const duration = metadataValue(asset.metadata, ["duration_seconds", "duration", "video_duration_seconds"]);
  const width = metadataValue(asset.metadata, ["width", "width_px", "image_width"]);
  const height = metadataValue(asset.metadata, ["height", "height_px", "image_height"]);
  const selectedChoice = choices.find((choice) => choice.code === capability) ?? null;
  const blockReason = processingBlockReason(asset, jobs, selectedChoice);
  const classificationNeedsConfirmation = selectedChoice?.group === "classification" && !classificationConfirmed;
  const currentJob = activeJob(jobs);
  const hasLowConfidence = asset.processingStatus === "needs_review"
    || jobs.some((job) => job.results.some((result) =>
      (result.detectionConfidence != null && result.detectionConfidence < 0.8)
      || (result.speciesConfidence != null && result.speciesConfidence < 0.8)));

  const submit = async (retry?: MediaProcessingJob) => {
    const chosenCapability = retry?.capability ?? capability;
    const chosenService = retry?.serviceId ?? serviceId;
    if (!chosenCapability || !chosenService) return;
    setProcessing(true);
    setError("");
    setNotice("");
    try {
      const response = await researcherMediaService.process({
        mediaId,
        serviceId: chosenService,
        capability: chosenCapability,
        retryOfJobId: retry?.id,
      });
      setNotice(`Processing completed. Request ${response.request_id} was persisted successfully.`);
      await load(true);
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "The processing request failed.");
      await load(true);
    } finally {
      setProcessing(false);
    }
  };

  return <div className="page researcher-media-page">
    <Link className="captured-back-link" to="/research/captured-assets"><ArrowLeft size={15}/>Captured assets</Link>
    <PageHeader
      eyebrow={`${asset.missionCode} · ${asset.flightCode}`}
      title={asset.fileName}
      description={`${asset.siteName} · Uploaded by ${asset.uploaderName} · ${humanFileSize(asset.fileSizeBytes)}`}
      actions={<><StatusBadge status={asset.processingStatus}/><Button icon={<RefreshCw size={15}/>} onClick={() => void load()} variant="outline">Refresh</Button></>}
    />
    {!navigator.onLine && <section className="notice notice--warning"><WifiOff size={19}/><div><strong>You are offline</strong><p>Processing and secure previews require a connection.</p></div></section>}
    {error && <ErrorPanel message={error} retry={() => void load()}/>}
    {notice && <section className="notice notice--success"><CheckCircle2 size={19}/><div><strong>Processing persisted</strong><p>{notice}</p></div></section>}

    <section className="captured-asset-layout">
      <div className="panel captured-preview-panel">
        <div className="panel__header"><div><span className="eyebrow">Private source media</span><h2>Secure preview</h2></div><StatusBadge status={asset.uploadStatus}/></div>
        <div className="captured-preview-shell">{kind === "video"
          ? <video controls preload="metadata" src={detail.previewUrl}/>
          : <img alt={`Preview of ${asset.fileName}`} src={detail.previewUrl}/>}</div>
      </div>
      <aside className="panel captured-metadata-panel">
        <div><span className="eyebrow">Provenance</span><h2>Capture context</h2></div>
        <dl>
          <div><dt>Mission</dt><dd>{asset.missionCode} · {asset.missionTitle}</dd></div>
          <div><dt>Site / flight</dt><dd>{asset.siteName} · {asset.flightCode}</dd></div>
          <div><dt>Captured</dt><dd>{dateTime(asset.capturedAt)}</dd></div>
          <div><dt>Uploaded</dt><dd>{dateTime(asset.uploadedAt)}</dd></div>
          <div><dt>MIME / size</dt><dd>{asset.mimeType ?? "Unknown"} · {humanFileSize(asset.fileSizeBytes)}</dd></div>
          <div><dt>Quality</dt><dd>{asset.qualityStatus} {asset.qualityScore == null ? "" : `· ${(asset.qualityScore * 100).toFixed(1)}%`}</dd></div>
          <div><dt>Altitude</dt><dd>{asset.altitudeM == null ? "Not recorded" : `${asset.altitudeM} m`}</dd></div>
          <div><dt>Coordinates</dt><dd>{locationLabel(asset.captureLocation)}</dd></div>
          <div><dt>Dimensions / duration</dt><dd>{width && height ? `${width} × ${height} px` : "Dimensions not recorded"}{duration ? ` · ${duration} s` : ""}</dd></div>
          <div><dt>Checksum</dt><dd className="captured-checksum">{asset.checksum ?? "Not recorded"}</dd></div>
        </dl>
      </aside>
    </section>

    <section className="panel captured-processing-panel">
      <div className="captured-processing-heading"><div><span className="eyebrow">Trusted FastAPI orchestration</span><h2>Start media processing</h2><p>The Edge Function reads this private storage object, records the job before inference, and persists all result provenance.</p></div>{currentJob && <StatusBadge status={currentJob.status}/>}</div>
      {!canProcess && <section className="notice"><div><strong>Read-only evidence access</strong><p>Your role can inspect source media and persisted results but cannot start or retry AI processing.</p></div></section>}
      {asset.readinessBlockMessage ? <section className="enterprise-error"><div><strong>Processing blocked · {asset.readinessBlockCode}</strong><p>{asset.readinessBlockMessage}</p></div></section> : null}
      {canProcess && <><label className="captured-service-select"><span>AI service</span><select value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
        <option value="">Select service</option>
        {detail.services.map((item) => <option key={item.id} disabled={!item.enabled || item.healthStatus === "offline"} value={item.id}>{item.name} · {item.healthStatus}{item.enabled ? "" : " · disabled"}</option>)}
      </select></label>
      <div className="captured-capability-grid">{choices.map((choice) => <label className={`captured-capability-card ${capability === choice.code ? "selected" : ""} ${!choice.available ? "disabled" : ""}`} key={choice.code}>
        <input checked={capability === choice.code} disabled={!choice.available} name="capability" onChange={() => setCapability(choice.code)} type="radio"/>
        <BrainCircuit size={21}/><span><strong>{choice.title}{choice.recommended ? " · Recommended" : ""}</strong><small>{choice.description}</small><code>{choice.endpoint ?? "Unavailable"}</code></span>
      </label>)}</div>
      {selectedChoice?.group === "classification" && <label className="captured-classification-confirm">
        <input checked={classificationConfirmed} onChange={(event) => setClassificationConfirmed(event.target.checked)} type="checkbox"/>
        <span><strong>This media is focused on an isolated tree.</strong><small>Species-only classification is not intended for wide scenes containing multiple trees.</small></span>
      </label>}
      {(blockReason || classificationNeedsConfirmation) && <p className="captured-block-reason"><AlertTriangle size={16}/>{blockReason ?? "Confirm that this media shows an isolated tree."}</p>}
      <div className="section-actions">
        <Button
          disabled={Boolean(blockReason) || classificationNeedsConfirmation || !navigator.onLine}
          icon={<BrainCircuit size={17}/>}
          loading={processing}
          onClick={() => void submit()}
        >Start processing</Button>
        {hasLowConfidence && <Link className="button button--outline button--md" to={`/research/confidence-review?mission=${asset.missionId}&flight=${asset.flightId}`}>Open confidence review</Link>}
      </div></>}
    </section>

    <section className="panel captured-history-panel">
      <div className="panel__header"><div><span className="eyebrow">Durable history</span><h2>Jobs, runs, and results</h2></div><strong>{jobs.length} attempt{jobs.length === 1 ? "" : "s"}</strong></div>
      {!jobs.length ? <div className="empty-state"><BrainCircuit size={27}/><h3>No processing jobs yet</h3><p>Choose an available capability above to create the first persisted job.</p></div> : <div className="captured-job-list">
        {jobs.map((job) => <details key={job.id} open={job.id === jobs[0]?.id}>
          <summary><span><strong>Attempt {job.attemptNumber} · {job.capability?.replaceAll(".", " ") ?? "Unknown capability"}</strong><small>{dateTime(job.createdAt)} · Request {job.requestId ?? "not recorded"}</small></span><StatusBadge status={job.status}/></summary>
          <div className="captured-job-body">
            <div className="captured-job-provenance">
              <span>Persistence <StatusBadge status={job.resultPersistenceStatus}/></span>
              <span>Processing time <strong>{job.processingTimeMs == null ? "Not recorded" : `${job.processingTimeMs.toLocaleString()} ms`}</strong></span>
              <span>Model runs <strong>{job.modelRuns.length}</strong></span>
              <span>Model versions <strong>{job.modelRuns.map((run) => run.versionLabel).join(", ") || "Not recorded"}</strong></span>
            </div>
            {job.errorMessage && <section className="notice notice--warning"><AlertTriangle size={17}/><div><strong>{job.errorCode ?? "Processing failed"}</strong><p>{job.errorMessage}{job.requestId ? ` Request ID: ${job.requestId}` : ""}</p></div></section>}
            {job.persistenceError && <section className="notice notice--warning"><AlertTriangle size={17}/><div><strong>Result persistence failed</strong><p>{job.persistenceError}</p></div></section>}
            {canProcess && job.status === "failed" && job.capability && job.serviceId && <Button icon={<RotateCcw size={16}/>} onClick={() => void submit(job)} loading={processing} variant="outline">Retry failed job</Button>}
            {job.status === "completed" && <ResultSummary isVideo={kind === "video"} job={job}/>}
          </div>
        </details>)}
      </div>}
    </section>
  </div>;
}
