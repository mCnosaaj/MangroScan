import { ArrowLeft, FileImage, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { aiApi, type ProcessingJobDetail } from "../../api/ai";
import { StartUploadModal } from "../../components/captured/StartUploadModal";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ViewToggle, useCollectionView } from "../../components/common/ViewToggle";
import { useAuth } from "../../context/AuthContext";
import { researcherMediaService } from "../../services/researcherMediaService";
import type { CapturedAsset, CapturedAssetDetail } from "../../services/researcherMediaTypes";

function dateTime(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

function humanFileSize(value: number | null): string {
  if (!value) return "—";
  if (value < 1024) return `${value} B`;
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 ** 3) return `${(value / 1024 ** 2).toFixed(1)} MB`;
  return `${(value / 1024 ** 3).toFixed(1)} GB`;
}

export function ResearcherCapturedAssetsPage() {
  const { mediaId } = useParams();
  return mediaId ? <CapturedAssetDetailPage mediaId={mediaId} /> : <CapturedAssetDirectory />;
}

function CapturedAssetDirectory() {
  const { profile } = useAuth();
  const [assets, setAssets] = useState<CapturedAsset[]>([]);
  const [query, setQuery] = useState("");
  const [quality, setQuality] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [view, setView] = useCollectionView("captured-media");

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    return researcherMediaService.list()
      .then(setAssets)
      .catch((failure) => setError(failure instanceof Error ? failure.message : "Captured media could not be loaded."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => assets.filter((asset) => {
    const search = `${asset.fileName} ${asset.missionCode} ${asset.siteName} ${asset.flightCode}`.toLowerCase();
    return search.includes(query.toLowerCase()) && (!quality || asset.qualityStatus === quality);
  }), [assets, quality, query]);

  return <div className="page researcher-media-page">
    <PageHeader
      eyebrow="Mission evidence"
      title="Captured media"
      description="Browse mission-linked image metadata and upload private evidence through Laravel-issued storage sessions."
      actions={profile?.permissions.includes("media.upload") ? <Button icon={<Upload size={16} />} onClick={() => setUploading(true)}>Upload media or sensor data</Button> : undefined}
    />
    <section className="panel captured-media-filters" aria-label="Captured media filters">
      <label><span>Search</span><input placeholder="File, mission, flight, or site" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label><span>Quality</span><select value={quality} onChange={(event) => setQuality(event.target.value)}><option value="">All quality states</option><option value="pending">Pending</option><option value="acceptable">Acceptable</option><option value="rejected">Rejected</option><option value="needs_recapture">Needs recapture</option></select></label>
      <ViewToggle onChange={setView} value={view}/>
    </section>
    {error ? <section className="enterprise-error"><div><strong>Captured media could not be loaded</strong><p>{error}</p><Button size="sm" onClick={() => void load()}>Retry</Button></div></section> : null}
    {loading ? <LoadingState label="Loading media metadata" rows={4}/> : null}
    {!loading && !filtered.length ? <EmptyState description="Complete a flight upload or clear the active filters." icon={FileImage} title="No captured media matches this view"/> : null}
    {!loading && filtered.length && view === "list" ? <section className="panel table-panel"><div className="table-scroll"><table>
      <thead><tr><th>Asset</th><th>Mission / site</th><th>Flight</th><th>Captured</th><th>Size / type</th><th>Processing</th><th>Quality</th><th>Action</th></tr></thead>
      <tbody>{filtered.map((asset) => <tr key={asset.id}>
        <td><strong>{asset.fileName}</strong><small className="table-subtext">{asset.mimeType ?? asset.mediaType}</small></td>
        <td>{asset.missionCode}<small className="table-subtext">{asset.siteName}</small></td>
        <td>{asset.flightCode}</td>
        <td>{dateTime(asset.capturedAt)}<small className="table-subtext">Uploaded {dateTime(asset.uploadedAt)}</small></td>
        <td>{humanFileSize(asset.fileSizeBytes)}</td>
        <td><StatusBadge status={asset.processingStatus} /></td>
        <td><StatusBadge status={asset.qualityStatus} /></td>
        <td><Link className="button button--outline button--sm" to={`/research/captured-assets/${asset.id}`}>Open metadata</Link></td>
      </tr>)}</tbody>
    </table></div></section> : null}
    {!loading && filtered.length && view === "grid" ? <section className="collection-grid collection-grid--media" aria-label="Captured media grid">
      {filtered.map((asset) => <article className="collection-card collection-card--media" key={asset.id}>
        <div className={`collection-card__media${asset.previewUrl ? " collection-card__media--image" : ""}`}>
          {asset.previewUrl ? <img alt="" src={asset.previewUrl}/> : <FileImage aria-hidden="true" size={34}/>}
          <span>{asset.mediaType.replaceAll("_", " ")}</span>
        </div>
        <div className="collection-card__header"><div><span className="collection-card__code">{asset.missionCode} · {asset.flightCode}</span><h2>{asset.fileName}</h2></div><StatusBadge status={asset.qualityStatus}/></div>
        <p className="collection-card__summary">{asset.siteName}</p>
        <dl className="collection-card__facts"><div><dt>Captured</dt><dd>{dateTime(asset.capturedAt)}</dd></div><div><dt>Size</dt><dd>{humanFileSize(asset.fileSizeBytes)}</dd></div><div><dt>Processing</dt><dd><StatusBadge status={asset.processingStatus}/></dd></div></dl>
        <div className="collection-card__footer"><Link className="button button--outline button--sm" to={`/research/captured-assets/${asset.id}`}>Open metadata</Link></div>
      </article>)}
    </section> : null}
    <StartUploadModal open={uploading} onClose={() => { setUploading(false); void load(); }} />
  </div>;
}

function CapturedAssetDetailPage({ mediaId }: { mediaId: string }) {
  const { profile } = useAuth();
  const [detail, setDetail] = useState<CapturedAssetDetail>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [jobType, setJobType] = useState<"detection" | "classification" | "full_pipeline">("full_pipeline");
  const [job, setJob] = useState<ProcessingJobDetail>();
  const load = useCallback(() => researcherMediaService.detail(mediaId)
    .then(setDetail)
    .catch((failure) => setError(failure instanceof Error ? failure.message : "Media metadata could not be loaded.")), [mediaId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!job || !["pending", "queued", "running"].includes(job.job.job_status)) return;
    const timer = window.setInterval(() => {
      void aiApi.getJob(job.job.processing_job_id).then(setJob).catch(() => undefined);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [job]);

  const review = async (qualityStatus: "acceptable" | "rejected" | "needs_recapture") => {
    setBusy(qualityStatus);
    setError("");
    try {
      await researcherMediaService.updateQuality(mediaId, qualityStatus, window.prompt("Quality review notes") || undefined);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Quality review failed.");
    } finally { setBusy(""); }
  };
  const queue = async () => {
    if (!detail) return;
    setBusy("queue");
    setError("");
    try {
      const queued = await aiApi.createJob({ mission_id: detail.asset.missionId, flight_session_id: detail.asset.flightId, job_type: jobType, media_ids: [detail.asset.id], parameters: {} }, crypto.randomUUID());
      setJob(await aiApi.getJob(queued.processing_job_id));
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Processing job could not be queued."); } finally { setBusy(""); }
  };

  if (!detail) return <div className="page"><Link className="button button--ghost button--sm" to="/research/captured-assets"><ArrowLeft size={15} />Captured media</Link>{error ? <section className="enterprise-error"><p>{error}</p></section> : <LoadingState label="Loading media metadata" rows={4}/>}</div>;
  const asset = detail.asset;
  return <div className="page researcher-media-page">
    <Link className="captured-back-link" to="/research/captured-assets"><ArrowLeft size={15} />Captured media</Link>
    <PageHeader eyebrow="MEDIA-04 · MEDIA-06" title={asset.fileName} description={`${asset.missionCode} · ${asset.flightCode} · ${asset.siteName}`} actions={profile?.permissions.includes("media.quality_review") ? <><Button loading={busy === "acceptable"} onClick={() => void review("acceptable")}>Accept</Button><Button loading={busy === "needs_recapture"} variant="outline" onClick={() => void review("needs_recapture")}>Request recapture</Button><Button loading={busy === "rejected"} variant="danger" onClick={() => void review("rejected")}>Reject</Button></> : undefined} />
    {error ? <section className="enterprise-error"><p>{error}</p></section> : null}
    <section className="mission-relationship-grid">
      <article className="panel"><div className="panel__header"><h2>Private media preview</h2></div><div className="contextual-empty"><FileImage size={32} /><strong>Under Construction</strong><p>MEDIA-04 returns metadata only. MEDIA-05 is unavailable, so this frontend does not create a Supabase signed URL or expose a storage path.</p></div></article>
      <article className="panel"><div className="panel__header"><h2>Verified metadata</h2><StatusBadge status={asset.qualityStatus} /></div><dl className="resource-summary-list">
        <div><dt>Media ID</dt><dd>{asset.id}</dd></div><div><dt>MIME type</dt><dd>{asset.mimeType ?? "—"}</dd></div><div><dt>Size</dt><dd>{humanFileSize(asset.fileSizeBytes)}</dd></div><div><dt>Captured</dt><dd>{dateTime(asset.capturedAt)}</dd></div><div><dt>Uploaded</dt><dd>{dateTime(asset.uploadedAt)}</dd></div><div><dt>Uploader ID</dt><dd>{asset.uploaderId ?? "—"}</dd></div><div><dt>Processing</dt><dd>{asset.processingStatus.replaceAll("_", " ")}</dd></div><div><dt>Checksum</dt><dd>{asset.checksum ?? "Not recorded"}</dd></div>
      </dl></article>
    </section>
    <section className="panel"><div className="panel__header"><div><span className="section-kicker">JOB-02 / JOB-03</span><h2>Asynchronous processing</h2></div>{job ? <StatusBadge status={job.job.job_status} /> : null}</div>
      {profile?.permissions.includes("processing_jobs.create") ? <div className="section-actions"><select aria-label="Processing job type" value={jobType} onChange={(event) => setJobType(event.target.value as typeof jobType)}><option value="detection">Tree detection</option><option value="classification">Species classification</option><option value="full_pipeline">Full pipeline</option></select><Button disabled={["rejected", "needs_recapture"].includes(asset.qualityStatus)} loading={busy === "queue"} onClick={() => void queue()}>Queue processing job</Button>{job?.job.job_status === "failed" ? <Button onClick={() => void queue()} variant="outline">Retry failed job</Button> : null}</div> : <p>Your effective permissions allow metadata access but not job creation.</p>}
      {job ? <dl className="resource-summary-list"><div><dt>Job ID</dt><dd>{job.job.processing_job_id}</dd></div><div><dt>Status</dt><dd>{job.job.job_status}</dd></div><div><dt>Model runs</dt><dd>{job.model_runs.length}</dd></div><div><dt>Error</dt><dd>{job.job.error_message ?? "—"}</dd></div></dl> : <p>Laravel returns a queued job immediately; this view polls its durable status instead of waiting for inference results in the request.</p>}
    </section>
  </div>;
}
