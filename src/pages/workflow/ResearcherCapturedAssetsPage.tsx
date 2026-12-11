import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Cpu,
  Download,
  Eye,
  FileCode,
  FileImage,
  FileText,
  HardDrive,
  Hash,
  Layers,
  MapPin,
  MapPinned,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  TreePine,
  Upload,
  User,
  Video,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { aiApi, type ProcessingJobDetail } from "../../api/ai";
import { mediaApi, type SensorDatasetDetailResource } from "../../api/media";
import { spatialApi } from "../../api/spatial";
import { StartUploadModal } from "../../components/captured/StartUploadModal";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ViewToggle, useCollectionView } from "../../components/common/ViewToggle";
import { useAuth } from "../../context/AuthContext";
import { researcherMediaService } from "../../services/researcherMediaService";
import type { CapturedAsset, CapturedAssetDetail } from "../../services/researcherMediaTypes";
import { parseLatLng } from "../../utils/geo";
import { generateUuid } from "../../utils/uuid";
import "../../styles/captured-assets.css";

function dateTime(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function humanFileSize(value: number | null): string {
  if (!value) return "—";
  if (value < 1024) return `${value} B`;
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 ** 3) return `${(value / 1024 ** 2).toFixed(1)} MB`;
  return `${(value / 1024 ** 3).toFixed(2)} GB`;
}

function truncateString(str: string | null, front = 8, back = 6): string {
  if (!str) return "—";
  if (str.length <= front + back + 3) return str;
  return `${str.slice(0, front)}...${str.slice(-back)}`;
}

function formatAltitude(alt: unknown): string | null {
  if (alt === null || alt === undefined || alt === "") return null;
  const num = typeof alt === "number" ? alt : parseFloat(String(alt));
  if (Number.isNaN(num)) return String(alt);
  return `${num.toFixed(1)} m AGL`;
}

function captureCoordinates(captureLocation: unknown): [number, number] | null {
  if (!captureLocation || typeof captureLocation !== "object") {
    return null;
  }
  const coords = (captureLocation as { coordinates?: unknown }).coordinates;
  if (!Array.isArray(coords) || coords.length < 2) {
    return null;
  }
  const [lng, lat] = coords;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  return [lat, lng];
}

function formatCaptureLocation(captureLocation: unknown): { label: string; available: boolean } {
  const coordinates = captureCoordinates(captureLocation);
  return coordinates
    ? { label: coordinates.map((value) => value.toFixed(4)).join(", "), available: true }
    : { label: "Unavailable", available: false };
}

function isUuid(val: string | null | undefined): boolean {
  if (!val) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => undefined);
  };

  return (
    <button
      type="button"
      className={`ca-copy-btn ${copied ? "ca-copy-btn--success" : ""}`}
      onClick={handleCopy}
      title={copied ? "Copied to clipboard!" : label}
      aria-label={label}
    >
      {copied ? <Check size={13} className="ca-copy-btn--success" /> : <Copy size={13} />}
    </button>
  );
}

export function ResearcherCapturedAssetsPage() {
  const { mediaId } = useParams();
  return mediaId ? <CapturedAssetDetailPage mediaId={mediaId} /> : <CapturedAssetDirectory />;
}

function CapturedAssetDirectory() {
  const { profile } = useAuth();
  const assetsBasePath = profile?.role === "drone_operator" ? "/operator/uploads" : "/research/captured-assets";
  const spatialBasePath = profile?.role === "drone_operator" ? "/operator/spatial-datasets" : profile?.role === "environmental_specialist" ? "/environment/spatial-datasets" : "/research/spatial-datasets";
  const [assets, setAssets] = useState<CapturedAsset[]>([]);
  const [sensorDatasets, setSensorDatasets] = useState<SensorDatasetDetailResource[]>([]);
  const [retryingSensorId, setRetryingSensorId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [quality, setQuality] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadDefaultEntity, setUploadDefaultEntity] = useState<"media_assets" | "sensor_datasets" | undefined>(undefined);
  const [view, setView] = useCollectionView("captured-media");

  const loadSensorDatasets = useCallback(() => {
    return mediaApi.listSensorDatasets().then(setSensorDatasets).catch(() => undefined);
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    return Promise.all([
      researcherMediaService.list().then(setAssets),
      loadSensorDatasets(),
    ])
      .catch((failure) => setError(failure instanceof Error ? failure.message : "Captured media could not be loaded."))
      .finally(() => setLoading(false));
  }, [loadSensorDatasets]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const hasActive = sensorDatasets.some((ds) => {
      const status = ds.processing_status ?? "uploaded";
      return status !== "ready" && status !== "completed" && status !== "failed";
    });
    if (!hasActive) return;
    const timer = globalThis.setInterval(() => {
      void loadSensorDatasets();
    }, 3000);
    return () => globalThis.clearInterval(timer);
  }, [sensorDatasets, loadSensorDatasets]);

  const filtered = useMemo(() => assets.filter((asset) => {
    const search = `${asset.fileName} ${asset.missionCode} ${asset.siteName} ${asset.flightCode}`.toLowerCase();
    return search.includes(query.toLowerCase()) && (!quality || asset.qualityStatus === quality);
  }), [assets, quality, query]);

  // Summary stats
  const totalSize = useMemo(() => {
    const bytes = assets.reduce((acc, a) => acc + (a.fileSizeBytes || 0), 0);
    return humanFileSize(bytes);
  }, [assets]);

  const videoCount = useMemo(() => assets.filter((a) => a.mediaType === "video").length, [assets]);
  const completedAiCount = useMemo(() => assets.filter((a) => a.processingStatus === "completed").length, [assets]);

  return (
    <div className="ca-page researcher-media-page">
      {/* Header with Title & Action */}
      <div className="ca-header-wrapper">
        <div className="ca-header-top">
          <div className="ca-header-main">
            <span className="ca-eyebrow-badge">
              <Sparkles size={12} /> Mission Evidence Vault
            </span>
            <div className="ca-title-row">
              <h1 className="ca-title">Captured Media Assets</h1>
              <span className="ca-type-chip">
                {loading ? "Loading assets..." : `${assets.length} ${assets.length === 1 ? "asset" : "assets"} registered`}
              </span>
            </div>
            <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.875rem" }}>
              Explore mission-linked aerial imagery, drone video streams, synchronized telemetry, and automated AI analysis models.
            </p>
          </div>
          {profile?.permissions.includes("media.upload") && (
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <Button
                icon={<Upload size={16} />}
                onClick={() => {
                  setUploadDefaultEntity(undefined);
                  setUploading(true);
                }}
                className="ca-upload-btn"
              >
                Upload Media &amp; Telemetry
              </Button>
              <Button
                variant="outline"
                icon={<Compass size={16} />}
                onClick={() => {
                  setUploadDefaultEntity("sensor_datasets");
                  setUploading(true);
                }}
              >
                Upload E57 / LiDAR
              </Button>
            </div>
          )}
        </div>

        {/* Top Summary Stats Bar */}
        <div className="ca-stats-strip">
          <div className="ca-stat-item">
            <div className="ca-stat-icon">
              <HardDrive size={18} />
            </div>
            <div className="ca-stat-content">
              <span className="ca-stat-val">{loading ? "—" : assets.length}</span>
              <span className="ca-stat-label">Total Media Files</span>
            </div>
          </div>
          <div className="ca-stat-item">
            <div className="ca-stat-icon ca-stat-icon--cyan">
              <Video size={18} />
            </div>
            <div className="ca-stat-content">
              <span className="ca-stat-val">{loading ? "—" : videoCount}</span>
              <span className="ca-stat-label">Drone Videos with Telemetry</span>
            </div>
          </div>
          <div className="ca-stat-item">
            <div className="ca-stat-icon ca-stat-icon--amber">
              <Layers size={18} />
            </div>
            <div className="ca-stat-content">
              <span className="ca-stat-val">{loading ? "—" : totalSize}</span>
              <span className="ca-stat-label">Survey Storage Used</span>
            </div>
          </div>
          <div className="ca-stat-item">
            <div className="ca-stat-icon ca-stat-icon--purple">
              <TreePine size={18} />
            </div>
            <div className="ca-stat-content">
              <span className="ca-stat-val">{loading ? "—" : completedAiCount}</span>
              <span className="ca-stat-label">AI Detections Finished</span>
            </div>
          </div>
        </div>
      </div>

      {/* Modern Filter Toolbar */}
      <section className="ca-toolbar captured-media-filters" aria-label="Captured media filters">
        <div className="ca-toolbar-left">
          <div className="ca-search-box">
            <Search size={15} className="ca-search-icon" />
            <input
              type="text"
              className="ca-search-input"
              placeholder="Search file name, mission code, site, or flight..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search media files"
            />
            {query && (
              <button
                type="button"
                className="ca-search-clear"
                onClick={() => setQuery("")}
                title="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="ca-filter-group">
            <select
              className="ca-filter-select"
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              aria-label="Filter by quality status"
            >
              <option value="">All Quality States</option>
              <option value="pending">Pending Review</option>
              <option value="acceptable">Acceptable Quality</option>
              <option value="needs_recapture">Needs Recapture</option>
              <option value="rejected">Rejected Quality</option>
            </select>
          </div>
        </div>

        <ViewToggle onChange={setView} value={view} />
      </section>

      {error ? (
        <section className="enterprise-error">
          <div>
            <strong>Captured media could not be loaded</strong>
            <p>{error}</p>
            <Button size="sm" onClick={() => void load()}>Retry</Button>
          </div>
        </section>
      ) : null}

      {loading ? <LoadingState label="Loading media vault records..." rows={4} /> : null}

      {!loading && sensorDatasets.length > 0 && (
        <section className="ca-table-card" aria-label="LiDAR and E57 spatial datasets" style={{ marginBottom: "1.25rem" }}>
          <div style={{ padding: "0.9rem 1.25rem", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
            <div>
              <strong style={{ display: "block" }}>LiDAR &amp; E57 Spatial Intelligence Datasets</strong>
              <small style={{ color: "var(--text-muted)" }}>Terrestrial and aerial E57 scans queued for point-cloud, panorama, and biometric analysis.</small>
            </div>
            <span className="ca-type-chip">{sensorDatasets.length} registered</span>
          </div>
          <div className="ca-table-scroll">
            <table className="ca-table">
              <thead>
                <tr>
                  <th>Dataset File</th>
                  <th>Mission &amp; Flight</th>
                  <th>Size &amp; Checksum</th>
                  <th>Spatial Processing</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {sensorDatasets.map((ds) => {
                  const status = ds.processing_status ?? "uploaded";
                  const progress = Number(ds.progress_percent ?? 0);
                  return (
                    <tr key={ds.sensor_dataset_id}>
                      <td>
                        <div className="ca-asset-meta">
                          <Link className="ca-asset-name" to={`${spatialBasePath}/${ds.sensor_dataset_id}`} style={{ textDecoration: "none" }}>
                            {ds.file_name}
                          </Link>
                          <small className="table-subtext">{ds.file_format} · {ds.processing_profile ?? "Pending profile"}</small>
                        </div>
                      </td>
                      <td>
                        <span>{ds.mission_code ?? "—"}</span>
                        <small className="table-subtext" style={{ display: "block" }}>{ds.flight_code ?? "—"}</small>
                      </td>
                      <td>
                        <span>{humanFileSize(ds.file_size_bytes ?? null)}</span>
                        <small className="table-subtext" style={{ display: "block" }}>{ds.checksum_sha256 ? truncateString(ds.checksum_sha256) : "—"}</small>
                      </td>
                      <td>
                        <StatusBadge status={status} />
                        <small className="table-subtext" style={{ display: "block" }}>
                          {status === "failed" ? (ds.processing_error || "Failed") : `${(ds.processing_stage || status).replaceAll("_", " ")} (${progress}%)`}
                        </small>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: "0.45rem" }}>
                          {profile?.permissions.includes("media.upload") && status === "failed" && (
                            <Button
                              size="sm"
                              variant="outline"
                              loading={retryingSensorId === ds.sensor_dataset_id}
                              onClick={() => {
                                setRetryingSensorId(ds.sensor_dataset_id);
                                void spatialApi.processDataset(ds.sensor_dataset_id)
                                  .then(() => loadSensorDatasets())
                                  .finally(() => setRetryingSensorId(null));
                              }}
                            >
                              Retry
                            </Button>
                          )}
                          <Link className="button button--primary button--sm" to={`${spatialBasePath}/${ds.sensor_dataset_id}`}>
                            Open Spatial Viewer
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!loading && !filtered.length ? (
        <EmptyState
          description="Try modifying your search query or clear quality filters to see all assets."
          icon={FileImage}
          title="No captured assets match your filter"
        />
      ) : null}

      {/* Modern List / Table View */}
      {!loading && filtered.length && view === "list" ? (
        <section className="ca-table-card">
          <div className="ca-table-scroll">
            <table className="ca-table captured-media-table">
              <thead>
                <tr>
                  <th>Asset &amp; Telemetry</th>
                  <th>Mission &amp; Site</th>
                  <th>Flight Session</th>
                  <th>Captured Date</th>
                  <th>Storage Size</th>
                  <th>AI Inference</th>
                  <th>Quality Review</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((asset) => (
                  <tr key={asset.id}>
                    <td>
                      <div className="ca-asset-cell">
                        <div className="ca-asset-thumb">
                          {asset.previewUrl ? (
                            <img alt="" src={asset.previewUrl} />
                          ) : asset.mediaType === "video" ? (
                            <Video size={20} />
                          ) : (
                            <FileImage size={20} />
                          )}
                        </div>
                        <div className="ca-asset-meta">
                          <Link
                            to={`${assetsBasePath}/${asset.id}`}
                            className="ca-asset-name"
                            title={asset.fileName}
                            style={{ textDecoration: "none" }}
                          >
                            {asset.fileName}
                          </Link>
                          <div className="ca-badge-row">
                            <span className="ca-format-badge">
                              {asset.mediaType === "video" ? "MP4 Video" : (asset.mimeType?.replace("image/", "") ?? "Asset")}
                            </span>
                            {asset.metadata?.has_srt_telemetry ? (
                              <span className="ca-telemetry-badge" title="Drone telemetry synchronized">
                                <Compass size={11} /> .SRT Attached
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                        <span style={{ fontWeight: 600, color: "var(--text)" }}>{asset.missionCode}</span>
                        <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "3px" }}>
                          <MapPin size={11} /> {asset.siteName}
                        </span>
                        <span style={{ fontSize: "0.72rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                          {formatCaptureLocation(asset.captureLocation).available
                            ? "GPS: " + formatCaptureLocation(asset.captureLocation).label
                            : "Location unavailable"}
                          {asset.metadata?.location_source === "manual" ? " · Manually entered" : ""}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.8125rem", color: "var(--text-muted)", fontWeight: 500 }}>
                        {asset.flightCode}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                        <span style={{ color: "var(--text)", fontWeight: 500 }}>{dateTime(asset.capturedAt)}</span>
                        <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                          <StatusBadge status={asset.uploadStatus} /> {dateTime(asset.uploadedAt)}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600, color: "var(--text)" }}>
                        {humanFileSize(asset.fileSizeBytes)}
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={asset.processingStatus} />
                    </td>
                    <td>
                      <StatusBadge status={asset.qualityStatus} />
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Link
                        className="button button--outline button--sm"
                        to={`${assetsBasePath}/${asset.id}`}
                        aria-label="Open metadata"
                        style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
                      >
                        <span>Open metadata</span>
                        <ChevronRight size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Modern Grid View */}
      {!loading && filtered.length && view === "grid" ? (
        <section className="collection-grid collection-grid--media" aria-label="Captured media grid">
          {filtered.map((asset) => (
            <article className="collection-card collection-card--media" key={asset.id}>
              <div className={`collection-card__media${asset.previewUrl ? " collection-card__media--image" : ""}`}>
                {asset.previewUrl ? (
                  <img alt="" src={asset.previewUrl} />
                ) : asset.mediaType === "video" ? (
                  <Video aria-hidden="true" size={36} />
                ) : (
                  <FileImage aria-hidden="true" size={36} />
                )}
                <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  {Boolean(asset.metadata?.has_srt_telemetry) && <Compass size={11} />}
                  {asset.mediaType.replaceAll("_", " ")}
                </span>
              </div>
              <div className="collection-card__header">
                <div>
                  <span className="collection-card__code">{asset.missionCode} · {asset.flightCode}</span>
                  <h2 title={asset.fileName}>{asset.fileName}</h2>
                </div>
                <StatusBadge status={asset.qualityStatus} />
              </div>
              <p className="collection-card__summary">
                <MapPin size={12} style={{ display: "inline", marginRight: 4 }} />
                {asset.siteName}
              </p>
              <dl className="collection-card__facts">
                <div>
                  <dt>Captured</dt>
                  <dd>{dateTime(asset.capturedAt)}</dd>
                </div>
                <div>
                  <dt>GPS Coordinates</dt>
                  <dd>
                    {formatCaptureLocation(asset.captureLocation).label}
                    {asset.metadata?.location_source === "manual" ? " (Manually entered)" : ""}
                  </dd>
                </div>
                <div>
                  <dt>Size</dt>
                  <dd>{humanFileSize(asset.fileSizeBytes)}</dd>
                </div>
                <div>
                  <dt>AI Inference</dt>
                  <dd><StatusBadge status={asset.processingStatus} /></dd>
                </div>
              </dl>
              <div className="collection-card__footer">
                <Link
                  className="button button--primary button--sm"
                  to={`${assetsBasePath}/${asset.id}`}
                  style={{ width: "100%", justifyContent: "center", display: "inline-flex", alignItems: "center", gap: "4px" }}
                >
                  <span>Open metadata</span>
                  <ChevronRight size={14} />
                </Link>
              </div>
            </article>
          ))}
        </section>
      ) : null}

      <StartUploadModal
        open={uploading}
        defaultEntity={uploadDefaultEntity}
        onUploaded={() => {
          void loadSensorDatasets();
        }}
        onClose={() => {
          setUploading(false);
          setUploadDefaultEntity(undefined);
          void researcherMediaService.invalidate().then(() => load());
        }}
      />
    </div>
  );
}

function CapturedAssetDetailPage({ mediaId }: { mediaId: string }) {
  const { profile } = useAuth();
  const assetsBasePath = profile?.role === "drone_operator" ? "/operator/uploads" : "/research/captured-assets";
  const missionBasePath = profile?.role === "drone_operator" ? "/operator/missions" : profile?.role === "environmental_specialist" ? "/environment/missions" : "/research/missions";
  const canReadJobs = profile?.permissions.includes("processing_jobs.manage") ?? false;
  const canReadResults = profile?.permissions.includes("results.read") ?? false;
  const [detail, setDetail] = useState<CapturedAssetDetail>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [jobType, setJobType] = useState<"detection" | "classification" | "full_pipeline">("detection");
  const [job, setJob] = useState<ProcessingJobDetail>();
  const [loadingJob, setLoadingJob] = useState(canReadJobs);
  const [refreshingJob, setRefreshingJob] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const [previewMode, setPreviewMode] = useState<"original" | "annotated">("original");
  const [downloadingAnnotated, setDownloadingAnnotated] = useState(false);
  const [editingLocation, setEditingLocation] = useState(false);
  const [locationInput, setLocationInput] = useState("");
  const [locationError, setLocationError] = useState("");
  const processingSubmitLockRef = useRef(false);

  const storageOrigin = useMemo(() => {
    try {
      const apiBase = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api/v1";
      return new URL(apiBase).origin;
    } catch {
      return "http://127.0.0.1:8000";
    }
  }, []);

  const fetchJob = useCallback(async (jobIdToFetch: string, silent = false) => {
    if (!silent) setRefreshingJob(true);
    try {
      const jobData = await aiApi.getJob(jobIdToFetch);
      setJob(jobData);
      setLastCheckedAt(new Date());
      return jobData;
    } catch (err) {
      console.error("Failed to fetch processing job", err);
      return undefined;
    } finally {
      if (!silent) setRefreshingJob(false);
    }
  }, []);

  const load = useCallback(() => {
    setError("");
    setJob(undefined);
    setLoadingJob(canReadJobs);
    return researcherMediaService.detail(mediaId)
      .then((assetDetail) => {
        setDetail(assetDetail);
        if (!canReadJobs) {
          setLoadingJob(false);
          return;
        }
        // Defer AI jobs loading so screen and facts render instantly while Automated AI Processing displays a loader
        void (async () => {
          try {
            const jobs = await aiApi.listJobs({ mission_id: assetDetail.asset.missionId, per_page: 50 });
            const matchedJobs = jobs.filter((j) => {
              const input = j.input_summary as { media_ids?: string[] } | null;
              return Array.isArray(input?.media_ids) && input.media_ids.includes(mediaId);
            });
            const activeJob = matchedJobs.find((j) => ["pending", "queued", "running"].includes(j.job_status));
            const matched = activeJob || matchedJobs[0];
            if (matched) {
              await fetchJob(matched.processing_job_id, true);
            }
          } catch {
            // List jobs failure is non-blocking for asset metadata display
          } finally {
            setLoadingJob(false);
          }
        })();
      })
      .catch((failure) => {
        setLoadingJob(false);
        setError(failure instanceof Error ? failure.message : "Media metadata could not be loaded.");
      });
  }, [canReadJobs, mediaId, fetchJob]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!job || !["pending", "queued", "running"].includes(job.job.job_status)) return;
    const currentJobId = job.job.processing_job_id;
    const timer = window.setInterval(async () => {
      const updated = await fetchJob(currentJobId, true);
      if (updated && ["completed", "failed"].includes(updated.job.job_status)) {
        void researcherMediaService.detail(mediaId).then(setDetail).catch(() => undefined);
      }
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [job, fetchJob, mediaId]);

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

  const openLocationEditor = () => {
    setLocationInput(captureCoordinates(detail?.asset.captureLocation)?.join(", ") ?? "");
    setLocationError("");
    setEditingLocation(true);
  };

  const saveLocation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detail) return;
    const parsed = parseLatLng(locationInput);
    if (!parsed) {
      setLocationError("Invalid GPS coordinates.");
      return;
    }
    setBusy("location");
    setLocationError("");
    try {
      const updated = await researcherMediaService.updateLocation(mediaId, {
        type: "Point",
        coordinates: [parsed[1], parsed[0]],
      });
      setDetail((prev) => prev ? {
        ...prev,
        asset: {
          ...prev.asset,
          captureLocation: updated.capture_location ?? null,
          metadata: updated.metadata ?? prev.asset.metadata,
        },
      } : prev);
      setEditingLocation(false);
    } catch (failure) {
      setLocationError(failure instanceof Error ? failure.message : "Invalid GPS coordinates.");
    } finally {
      setBusy("");
    }
  };

  const queue = async () => {
    if (!detail || processingSubmitLockRef.current) return;
    processingSubmitLockRef.current = true;
    setBusy("queue");
    setError("");
    try {
      const queued = await aiApi.createJob({
        mission_id: detail.asset.missionId,
        flight_session_id: detail.asset.flightId,
        job_type: jobType,
        media_ids: [detail.asset.id],
        parameters: {},
      }, generateUuid());
      const jobData = await fetchJob(queued.processing_job_id);
      if (jobData) {
        setJob(jobData);
      }
      setDetail((prev) => prev ? {
        ...prev,
        asset: {
          ...prev.asset,
          processingStatus: "queued",
        },
      } : prev);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Processing job could not be queued.");
    } finally {
      processingSubmitLockRef.current = false;
      setBusy("");
    }
  };

  const retryFailedJob = async () => {
    if (!job || !detail || processingSubmitLockRef.current) return;
    processingSubmitLockRef.current = true;
    setBusy("retry");
    setError("");
    try {
      const retried = await aiApi.retryJob(
        job.job.processing_job_id,
        "Manual retry triggered after failure",
        generateUuid(),
      );
      const jobData = await fetchJob(retried.processing_job_id);
      if (jobData) {
        setJob(jobData);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Processing job could not be retried.");
    } finally {
      processingSubmitLockRef.current = false;
      setBusy("");
    }
  };

  if (!detail) {
    return (
      <div className="ca-page">
        <Link className="ca-back-link" to={assetsBasePath}>
          <ArrowLeft size={14} /> Back to Captured Media
        </Link>
        {error ? (
          <section className="enterprise-error"><p>{error}</p></section>
        ) : (
          <LoadingState label="Loading verified media metadata..." rows={4} />
        )}
      </div>
    );
  }

  const asset = detail.asset;

  // Pipeline stepper states
  const jobStatus = job?.job.job_status;
  const isQueued = jobStatus === "queued";
  const isRunning = jobStatus === "running";
  const isCompleted = jobStatus === "completed";
  const isFailed = jobStatus === "failed";

  const outputSummary = (job?.output_summary ?? job?.job.output_summary) as Record<string, unknown> | null;
  const treesDetected = typeof outputSummary?.trees_detected === "number" ? outputSummary.trees_detected : null;
  const countSemantics = outputSummary?.tree_count_semantics;
  const videos: unknown[] = Array.isArray(outputSummary?.video_tracking) ? outputSummary.video_tracking : [];
  const tracking = videos.find((entry): entry is Record<string, unknown> =>
    typeof entry === "object" && entry !== null && "media_asset_id" in entry && entry.media_asset_id === asset.id,
  );
  const videoEstimate = typeof tracking?.unique_tree_count === "number" ? tracking.unique_tree_count : null;
  const countLabel = videoEstimate !== null || countSemantics === "estimated_unique_video_local_trees"
    ? "Estimated Unique Trees"
    : countSemantics === "mixed_image_detections_and_video_tracks" ? "Image Detections and Video Tracks"
      : asset.mediaType === "video" ? "Frame Detections (Historical)" : "Trees Detected";
  const countDetail = videoEstimate !== null
    ? `${typeof tracking?.post_nms_detection_count === "number" ? `${tracking.post_nms_detection_count.toLocaleString()} frame detections · ` : ""}IDs scoped to this video`
    : countSemantics === "estimated_unique_video_local_trees" ? "Sum of per-video estimates"
      : countSemantics === "mixed_image_detections_and_video_tracks" ? "Sum across input media"
        : asset.mediaType === "video" ? "Repeated appearances included" : "Image inference count";
  const displayedSummary = tracking ?? outputSummary;
  const framesProcessed = typeof displayedSummary?.frames_processed === "number" ? displayedSummary.frames_processed : null;
  const processingTimeMs = typeof displayedSummary?.processing_time_ms === "number" ? displayedSummary.processing_time_ms : null;
  const annotatedArtifact = typeof displayedSummary?.annotated_artifact === "string" ? displayedSummary.annotated_artifact : null;

  const annotatedMediaUrl = annotatedArtifact
    ? (annotatedArtifact.startsWith("http")
      ? annotatedArtifact
      : `${storageOrigin}${annotatedArtifact.startsWith("/") ? "" : "/"}${annotatedArtifact}`)
    : null;

  const jobDownloadUrl = !tracking && job?.job.processing_job_id
    ? `${storageOrigin}/api/v1/processing-jobs/${job.job.processing_job_id}/download-annotated`
    : null;
  const annotatedStreamUrl = jobDownloadUrl ? `${jobDownloadUrl}?stream=1` : annotatedMediaUrl;

  const handleDownloadAnnotated = async () => {
    const downloadEndpoint = jobDownloadUrl ?? annotatedMediaUrl;
    if (!downloadEndpoint) return;
    setDownloadingAnnotated(true);
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("auth_token") || "";
      const headers: Record<string, string> = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const response = await fetch(downloadEndpoint, { headers });
      if (!response.ok) throw new Error("Could not fetch annotated media");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      const ext = asset.mediaType === "video" ? ".mp4" : ".jpg";
      const base = asset.fileName.replace(/\.[^/.]+$/, "");
      link.download = `annotated-${base}${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
    } catch {
      if (jobDownloadUrl) {
        const token = localStorage.getItem("token") || localStorage.getItem("auth_token") || "";
        const directUrl = `${jobDownloadUrl}${token ? `?token=${encodeURIComponent(token)}` : ""}`;
        window.location.assign(directUrl);
      } else if (annotatedMediaUrl) {
        window.open(annotatedMediaUrl, "_blank");
      }
    } finally {
      setDownloadingAnnotated(false);
    }
  };

  const formattedAlt = formatAltitude(asset.metadata?.altitude_meters ?? asset.altitudeM);

  return (
    <div className="ca-page researcher-media-page">
      {/* Navigation Breadcrumb */}
      <div>
        <Link className="ca-back-link" to={assetsBasePath}>
          <ArrowLeft size={14} /> Back to Captured Media
        </Link>
      </div>

      {/* Modern Header Section */}
      <div className="ca-header-wrapper">
        <div className="ca-header-top">
          <div className="ca-header-main">
            <span className="ca-eyebrow-badge">
              <Sparkles size={12} /> Drone Aerial Asset &bull; Mission Evidence
            </span>
            <div className="ca-title-row">
              <h1 className="ca-title" title={asset.fileName}>
                {asset.fileName}
              </h1>
              <CopyButton text={asset.fileName} label="Copy file name" />
              <span className="ca-type-chip">
                {asset.mediaType === "video" ? <Video size={13} /> : <FileImage size={13} />}
                {asset.mediaType === "video" ? "4K Drone Video" : "RGB Aerial Orthomosaic"}
              </span>
            </div>
            {/* Context Pills */}
            <div className="ca-context-pills">
              <Link to={`${missionBasePath}/${asset.missionId}`} className="ca-context-pill">
                <strong>Mission:</strong> {asset.missionCode}
              </Link>
              <span className="ca-context-pill ca-context-pill--muted">
                <strong>Flight:</strong> {asset.flightCode}
              </span>
              <span className="ca-context-pill ca-context-pill--muted">
                <MapPin size={12} /> {asset.siteName}
              </span>
              {asset.capturedAt && (
                <span className="ca-context-pill ca-context-pill--muted">
                  <Calendar size={12} /> {dateTime(asset.capturedAt)}
                </span>
              )}
            </div>
          </div>

          {/* Quality Review Action Cluster */}
          {profile?.permissions.includes("media.quality_review") && (
            <div className="ca-review-hub" aria-label="Quality review actions">
              <StatusBadge status={asset.qualityStatus} />
              <div style={{ width: "1px", height: "20px", background: "var(--border)", margin: "0 4px" }} />
              <button
                type="button"
                className="ca-review-btn ca-review-btn--accept"
                disabled={busy !== ""}
                onClick={() => void review("acceptable")}
                title="Mark this aerial asset as acceptable quality for scientific analysis"
              >
                {busy === "acceptable" ? <RefreshCw size={13} className="ca-spin" /> : <CheckCircle2 size={14} />}
                <span>Accept</span>
              </button>
              <button
                type="button"
                className="ca-review-btn ca-review-btn--recapture"
                disabled={busy !== ""}
                onClick={() => void review("needs_recapture")}
                title="Flag asset as requiring drone recapture due to occlusions or lighting"
              >
                {busy === "needs_recapture" ? <RefreshCw size={13} className="ca-spin" /> : <RotateCcw size={14} />}
                <span>Recapture</span>
              </button>
              <button
                type="button"
                className="ca-review-btn ca-review-btn--reject"
                disabled={busy !== ""}
                onClick={() => void review("rejected")}
                title="Reject this asset from the research dataset"
              >
                {busy === "rejected" ? <RefreshCw size={13} className="ca-spin" /> : <XCircle size={14} />}
                <span>Reject</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {error ? (
        <section className="enterprise-error"><p>{error}</p></section>
      ) : null}

      {/* Main Two-Column Studio Layout */}
      <div className="ca-detail-grid">
        {/* Left Column: Studio Media Player & Telemetry */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          <article className="ca-card">
            <div className="ca-card-header">
              <div className="ca-card-title-group">
                <h2 className="ca-card-title">
                  {asset.mediaType === "video" ? <Video size={18} /> : <FileImage size={18} />}
                  Media Preview &amp; Vision Studio
                </h2>
              </div>

              {/* Mode Toggle & Download Button */}
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                {annotatedMediaUrl ? (
                  <div className="ca-mode-switcher" role="tablist" aria-label="Media preview switcher">
                    <button
                      type="button"
                      className={`ca-mode-btn ${previewMode === "original" ? "ca-mode-btn--active" : ""}`}
                      onClick={() => setPreviewMode("original")}
                      role="tab"
                      aria-selected={previewMode === "original"}
                    >
                      Original Raw
                    </button>
                    <button
                      type="button"
                      className={`ca-mode-btn ${previewMode === "annotated" ? "ca-mode-btn--active" : ""}`}
                      onClick={() => setPreviewMode("annotated")}
                      role="tab"
                      aria-selected={previewMode === "annotated"}
                    >
                      <Eye size={12} /> AI Annotated (YOLO26-Seg)
                    </button>
                  </div>
                ) : null}

                {previewMode === "annotated" && annotatedMediaUrl ? (
                  <Button
                    variant="outline"
                    size="sm"
                    loading={downloadingAnnotated}
                    onClick={() => void handleDownloadAnnotated()}
                    title="Download annotated media with detections"
                  >
                    <Download size={13} style={{ marginRight: 4 }} /> Annotated
                  </Button>
                ) : detail.previewUrl ? (
                  <a
                    href={detail.previewUrl}
                    download={asset.fileName}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="button button--outline button--sm"
                    title="Download original file"
                  >
                    <Download size={13} style={{ marginRight: 4 }} /> Original
                  </a>
                ) : null}
              </div>
            </div>

            <div className="ca-card-body">
              {detail.previewUrl || (previewMode === "annotated" && (annotatedStreamUrl || annotatedMediaUrl)) ? (
                <>
                  <div className="ca-player-canvas">
                    {asset.mediaType === "video" ? (
                      <video
                        key={previewMode === "annotated" ? (annotatedStreamUrl || "annotated") : (detail.previewUrl || "original")}
                        controls
                        playsInline
                        preload="metadata"
                        src={previewMode === "annotated" ? (annotatedStreamUrl || annotatedMediaUrl || undefined) : (detail.previewUrl ?? undefined)}
                      >
                        Your browser does not support HTML5 video preview.
                      </video>
                    ) : (
                      <img
                        src={previewMode === "annotated" ? (annotatedMediaUrl || detail.previewUrl || "") : (detail.previewUrl || "")}
                        alt={asset.fileName}
                      />
                    )}
                  </div>

                  <div className="ca-player-footer">
                    <span className="ca-stream-status">
                      <span className={`ca-status-dot ${previewMode === "annotated" ? "ca-status-dot--annotated" : ""}`} />
                      {previewMode === "annotated"
                        ? "AI annotated stream active with tree crown bounding boxes"
                        : asset.mediaType === "video"
                          ? "Secure original high-definition video stream active"
                          : "Secure original aerial orthomosaic active"}
                    </span>
                    <span style={{ fontWeight: 600 }}>{humanFileSize(asset.fileSizeBytes)}</span>
                  </div>
                </>
              ) : (
                <div className="contextual-empty" style={{ padding: "2.5rem 1rem", textAlign: "center" }}>
                  {asset.mediaType === "video" ? (
                    <>
                      <Video size={40} style={{ color: "var(--primary)", margin: "0 auto 0.75rem auto" }} />
                      <strong>Drone Video Asset ({humanFileSize(asset.fileSizeBytes)})</strong>
                      <p style={{ margin: "0.25rem 0 1rem 0", color: "var(--text-muted)" }}>Private video stream could not be loaded or expired.</p>
                      <Button variant="outline" size="sm" onClick={() => void load()}>
                        <RefreshCw size={13} style={{ marginRight: 6 }} /> Refresh Stream URL
                      </Button>
                    </>
                  ) : (
                    <>
                      <FileImage size={40} style={{ color: "var(--primary)", margin: "0 auto 0.75rem auto" }} />
                      <strong>Private Image Asset ({humanFileSize(asset.fileSizeBytes)})</strong>
                      <p style={{ margin: "0.25rem 0 1rem 0", color: "var(--text-muted)" }}>Private image stream could not be loaded or expired.</p>
                      <Button variant="outline" size="sm" onClick={() => void load()}>
                        <RefreshCw size={13} style={{ marginRight: 6 }} /> Refresh Stream URL
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          </article>

          {/* Synchronized Telemetry Card */}
          {asset.metadata?.has_srt_telemetry || asset.metadata?.telemetry_summary || formattedAlt ? (
            <article className="ca-telemetry-hub">
              <div className="ca-telemetry-hub__header">
                <span className="ca-telemetry-hub__title">
                  <Compass size={16} style={{ color: "var(--primary)" }} /> Synchronized Drone Flight Telemetry
                </span>
                <span className="ca-telemetry-badge">
                  <Check size={11} /> Verified In-Sync
                </span>
              </div>

              <div className="ca-telemetry-grid">
                {asset.metadata?.telemetry_summary ? (
                  <div className="ca-telemetry-chip">
                    <span className="ca-telemetry-chip__label">GPS Telemetry</span>
                    <span className="ca-telemetry-chip__val" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span>{String(asset.metadata.telemetry_summary)}</span>
                      <CopyButton text={String(asset.metadata.telemetry_summary)} label="Copy coordinates" />
                    </span>
                  </div>
                ) : null}

                {asset.metadata?.telemetry_points_count ? (
                  <div className="ca-telemetry-chip">
                    <span className="ca-telemetry-chip__label">Waypoints</span>
                    <span className="ca-telemetry-chip__val">{String(asset.metadata.telemetry_points_count)} pts</span>
                  </div>
                ) : null}

                {formattedAlt ? (
                  <div className="ca-telemetry-chip">
                    <span className="ca-telemetry-chip__label">Flight Altitude</span>
                    <span className="ca-telemetry-chip__val">{formattedAlt}</span>
                  </div>
                ) : null}

                {asset.metadata?.srt_file_name ? (
                  <div className="ca-telemetry-chip">
                    <span className="ca-telemetry-chip__label">Companion File</span>
                    <span className="ca-telemetry-chip__val" style={{ fontSize: "0.75rem" }} title={String(asset.metadata.srt_file_name)}>
                      {truncateString(String(asset.metadata.srt_file_name), 12, 6)}
                    </span>
                  </div>
                ) : null}
              </div>
            </article>
          ) : null}
        </div>

        {/* Right Column: Clean Grouped Verified Metadata */}
        <div className="ca-metadata-hub">
          <article className="ca-card">
            <div className="ca-card-header">
              <h2 className="ca-card-title">
                <ShieldCheck size={18} style={{ color: "var(--primary)" }} /> Verified Metadata &amp; Provenance
              </h2>
              <StatusBadge status={asset.qualityStatus} />
            </div>

            <div className="ca-card-body" style={{ gap: "1rem" }}>
              {/* Group 1: Asset Identity & Media Specs */}
              <div className="ca-meta-group">
                <div className="ca-meta-group__header">
                  <FileText size={13} /> Asset Identity &amp; Format
                </div>
                <div className="ca-meta-list">
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><Hash size={13} /> Media ID</span>
                    <span className="ca-meta-val">
                      <span className="ca-mono-pill" title={asset.id}>
                        {truncateString(asset.id, 8, 6)}
                        <CopyButton text={asset.id} label="Copy Media ID" />
                      </span>
                    </span>
                  </div>
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><Video size={13} /> Asset Type</span>
                    <span className="ca-meta-val">
                      {asset.mediaType === "video" ? "Drone Aerial Video" : "RGB Orthomosaic"}
                    </span>
                  </div>
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><FileCode size={13} /> MIME Format</span>
                    <span className="ca-meta-val">{asset.mimeType ?? "video/mp4"}</span>
                  </div>
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><HardDrive size={13} /> Storage Size</span>
                    <span className="ca-meta-val">{humanFileSize(asset.fileSizeBytes)}</span>
                  </div>
                </div>
              </div>

              {/* Group 2: Survey & Spatial Coordinates */}
              <div className="ca-meta-group">
                <div className="ca-meta-group__header">
                  <Compass size={13} /> Survey &amp; Spatial Provenance
                </div>
                <div className="ca-meta-list">
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><MapPinned size={13} /> Mission</span>
                    <span className="ca-meta-val">
                      <Link to={`${missionBasePath}/${asset.missionId}`} style={{ color: "var(--primary)", textDecoration: "none", fontWeight: 700 }}>
                        {asset.missionCode}
                      </Link>
                    </span>
                  </div>
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><MapPin size={13} /> Survey Site</span>
                    <span className="ca-meta-val">{asset.siteName}</span>
                  </div>
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><Compass size={13} /> Flight Code</span>
                    <span className="ca-meta-val">{asset.flightCode}</span>
                  </div>
                  {formattedAlt ? (
                    <div className="ca-meta-row">
                      <span className="ca-meta-key"><Layers size={13} /> Flight Altitude</span>
                      <span className="ca-meta-val">{formattedAlt}</span>
                    </div>
                  ) : null}
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><Calendar size={13} /> Captured</span>
                    <span className="ca-meta-val">{dateTime(asset.capturedAt)}</span>
                  </div>
                  <div className="ca-meta-row" style={{ alignItems: "flex-start" }}>
                    <span className="ca-meta-key"><MapPinned size={13} /> GPS Coordinates</span>
                    <div className="ca-meta-val" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.35rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
                        <span data-testid="asset-gps-coordinates">
                          {formatCaptureLocation(asset.captureLocation).label}
                        </span>
                        {asset.metadata?.location_source === "manual" && (
                          <span className="ca-type-chip" style={{ fontSize: "0.6875rem", padding: "1px 6px" }}>
                            Manually entered
                          </span>
                        )}
                        {profile?.permissions.includes("media.upload") && !editingLocation && (
                          <button
                            type="button"
                            className="button button--outline button--sm"
                            style={{ padding: "2px 8px", fontSize: "0.75rem" }}
                            onClick={openLocationEditor}
                          >
                            {formatCaptureLocation(asset.captureLocation).available ? "Edit GPS" : "Set GPS"}
                          </button>
                        )}
                      </div>
                      {editingLocation && (
                        <form onSubmit={(e) => void saveLocation(e)} style={{ display: "flex", flexDirection: "column", gap: "0.35rem", width: "100%", maxWidth: "240px" }}>
                          <input
                            aria-label="Manual GPS coordinates"
                            placeholder="9.1000, 123.2000"
                            value={locationInput}
                            onChange={(e) => {
                              setLocationInput(e.target.value);
                              setLocationError("");
                            }}
                            style={{ fontSize: "0.8125rem", padding: "4px 8px" }}
                          />
                          {locationError && (
                            <span className="auth-error" style={{ fontSize: "0.75rem", padding: "4px 6px", margin: 0 }}>
                              {locationError}
                            </span>
                          )}
                          <div style={{ display: "flex", gap: "0.35rem", justifyContent: "flex-end" }}>
                            <Button
                              size="sm"
                              type="button"
                              variant="ghost"
                              disabled={busy === "location"}
                              onClick={() => {
                                setEditingLocation(false);
                                setLocationError("");
                              }}
                            >
                              Cancel
                            </Button>
                            <Button size="sm" type="submit" loading={busy === "location"}>
                              Save GPS
                            </Button>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Group 3: Cryptographic Integrity & Ingestion */}
              <div className="ca-meta-group">
                <div className="ca-meta-group__header">
                  <ShieldCheck size={13} /> Ingestion &amp; Integrity Verification
                </div>
                <div className="ca-meta-list">
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><Clock size={13} /> Ingested</span>
                    <span className="ca-meta-val">{dateTime(asset.uploadedAt)}</span>
                  </div>
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><User size={13} /> Ingested By</span>
                    <span className="ca-meta-val">
                      {asset.uploaderName && !isUuid(asset.uploaderName) ? (
                        <span>{asset.uploaderName}</span>
                      ) : (asset.uploaderId || asset.uploaderName) ? (
                        <span className="ca-mono-pill" title={asset.uploaderName || asset.uploaderId || ""}>
                          {truncateString(asset.uploaderName || asset.uploaderId, 8, 6)}
                          <CopyButton text={asset.uploaderName || asset.uploaderId || ""} label="Copy Uploader ID" />
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>System Ingest</span>
                      )}
                    </span>
                  </div>
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><Cpu size={13} /> Ingestion State</span>
                    <span className="ca-meta-val">
                      <StatusBadge status={asset.processingStatus} />
                    </span>
                  </div>
                  <div className="ca-meta-row">
                    <span className="ca-meta-key"><ShieldCheck size={13} /> SHA-256 Checksum</span>
                    <span className="ca-meta-val">
                      {asset.checksum ? (
                        <span className="ca-mono-pill" title={asset.checksum}>
                          {truncateString(asset.checksum, 7, 7)}
                          <CopyButton text={asset.checksum} label="Copy SHA-256 Checksum" />
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>Verified at ingest</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>

      {/* Modern Automated AI Processing Section */}
      <section className="ca-card ca-ai-section">
        <div className="ca-card-header">
          <div className="ca-card-title-group">
            <h2 className="ca-card-title">
              <Sparkles size={18} style={{ color: "#10b981" }} /> Automated AI Canopy Processing
            </h2>
            <span className="ca-type-chip" style={{ background: "rgba(16, 185, 129, 0.1)", color: "#10b981", borderColor: "rgba(16, 185, 129, 0.25)" }}>
              YOLO26 Instance Segmentation Pipeline
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            {job ? <StatusBadge status={job.job.job_status} /> : null}
            {job && ["pending", "queued", "running"].includes(job.job.job_status) ? (
              <span className="ca-live-badge">
                <span className="ca-live-pulse" /> Live polling (5s)
              </span>
            ) : null}
            {job ? (
              <Button
                size="sm"
                variant="outline"
                disabled={refreshingJob}
                onClick={() => void fetchJob(job.job.processing_job_id)}
                title="Poll latest job status from AI cluster"
              >
                <RefreshCw size={13} className={refreshingJob ? "ca-spin" : ""} style={{ marginRight: 4 }} />
                Refresh Status
              </Button>
            ) : null}
          </div>
        </div>

        <div className="ca-card-body">
          {/* Visual Pipeline Progress Stepper */}
          <div className="ca-stepper" aria-label="Processing pipeline progress">
            {/* Step 1: Media Verified */}
            <div className="ca-step">
              <div className="ca-step-icon ca-step-icon--completed">
                <CheckCircle2 size={16} />
              </div>
              <div className="ca-step-info">
                <span className="ca-step-title">1. Media Verified</span>
                <span className="ca-step-desc">Storage, format &amp; checksum valid</span>
              </div>
            </div>

            {/* Step 2: Queue */}
            <div className="ca-step">
              <div
                className={`ca-step-icon ${isCompleted || isRunning
                    ? "ca-step-icon--completed"
                    : isQueued
                      ? "ca-step-icon--active"
                      : isFailed
                        ? "ca-step-icon--failed"
                        : "ca-step-icon--pending"
                  }`}
              >
                {isCompleted || isRunning ? (
                  <CheckCircle2 size={16} />
                ) : isQueued ? (
                  <Clock size={16} />
                ) : isFailed ? (
                  <AlertCircle size={16} />
                ) : (
                  <Clock size={16} />
                )}
              </div>
              <div className="ca-step-info">
                <span className="ca-step-title">2. Processing Queue</span>
                <span className="ca-step-desc">
                  {isQueued
                    ? "Waiting for inference slot"
                    : isRunning || isCompleted
                      ? "Dispatched to worker"
                      : isFailed
                        ? "Queue failed"
                        : "Ready for execution"}
                </span>
              </div>
            </div>

            {/* Step 3: Deep Learning Inference */}
            <div className="ca-step">
              <div
                className={`ca-step-icon ${isCompleted
                    ? "ca-step-icon--completed"
                    : isRunning
                      ? "ca-step-icon--active"
                      : isFailed
                        ? "ca-step-icon--failed"
                        : "ca-step-icon--pending"
                  }`}
              >
                {isCompleted ? (
                  <CheckCircle2 size={16} />
                ) : isRunning ? (
                  <RefreshCw size={16} className="ca-spin" />
                ) : isFailed ? (
                  <AlertCircle size={16} />
                ) : (
                  <Cpu size={16} />
                )}
              </div>
              <div className="ca-step-info">
                <span className="ca-step-title">3. Model Inference</span>
                <span className="ca-step-desc">
                  {isRunning
                    ? "Analyzing frames & crowns"
                    : isCompleted
                      ? "Inference completed"
                      : isFailed
                        ? "Model execution failed"
                        : "YOLO26 Instance Segmentation"}
                </span>
              </div>
            </div>

            {/* Step 4: Canopy Synthesis */}
            <div className="ca-step">
              <div
                className={`ca-step-icon ${isCompleted ? "ca-step-icon--completed" : "ca-step-icon--pending"
                  }`}
              >
                {isCompleted ? <CheckCircle2 size={16} /> : <Layers size={16} />}
              </div>
              <div className="ca-step-info">
                <span className="ca-step-title">4. Canopy Synthesis</span>
                <span className="ca-step-desc">
                  {isCompleted ? "Spatial observations recorded" : "Tree crown observations"}
                </span>
              </div>
            </div>
          </div>

          {/* AI Execution Results / Banners */}
          {loadingJob && !job ? (
            <div role="status" aria-label="Loading Automated AI Processing status">
              <LoadingState label="Loading automated AI processing status & model runs..." rows={3} />
            </div>
          ) : job ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              {isQueued && (
                <div style={{ padding: "1.25rem", borderRadius: "var(--radius-md)", background: "rgba(245, 158, 11, 0.08)", border: "1px solid rgba(245, 158, 11, 0.25)", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Clock size={18} style={{ color: "#d97706" }} />
                    <strong style={{ fontSize: "0.9375rem", color: "var(--text)" }}>Queued in AI Processing Pipeline</strong>
                  </div>
                  <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--text-muted)", lineHeight: 1.5 }}>
                    This asset is waiting in queue. The system will dispatch it to the computer vision worker pool. Polling updates every 5 seconds.
                  </p>
                  <div style={{ display: "flex", gap: "1.5rem", fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px", flexWrap: "wrap" }}>
                    <span><strong>Queued at:</strong> {dateTime(job.job.created_at ?? null)}</span>
                    <span><strong>Mode:</strong> {job.job.job_type.replaceAll("_", " ")}</span>
                    <span><strong>Last polled:</strong> {lastCheckedAt ? lastCheckedAt.toLocaleTimeString() : "Just now"}</span>
                  </div>
                </div>
              )}

              {isRunning && (
                <div style={{ padding: "1.25rem", borderRadius: "var(--radius-md)", background: "rgba(14, 165, 233, 0.08)", border: "1px solid rgba(14, 165, 233, 0.25)", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <RefreshCw size={18} className="ca-spin" style={{ color: "var(--primary)" }} />
                    <strong style={{ fontSize: "0.9375rem", color: "var(--text)" }}>Model Inference in Progress</strong>
                  </div>
                  <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--text-muted)", lineHeight: 1.5 }}>
                    The vision inference worker is analyzing frames for mangrove canopy coverage, tree crown boundaries, and vegetation density.
                  </p>
                  <div style={{ display: "flex", gap: "1.5rem", fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px" }}>
                    <span><strong>Started at:</strong> {dateTime(job.job.started_at ?? null)}</span>
                    <span><strong>Last checked:</strong> {lastCheckedAt ? lastCheckedAt.toLocaleTimeString() : "Just now"}</span>
                  </div>
                </div>
              )}

              {isCompleted && (
                <div className="ca-results-hero">
                  <div className="ca-results-hero__header">
                    <div className="ca-results-hero__title">
                      <CheckCircle2 size={20} style={{ color: "#10b981" }} />
                      <span>AI Model Inference Completed Successfully</span>
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                      Completed {dateTime(job.job.completed_at ?? null)}
                      {job.job.started_at && job.job.completed_at ? (
                        <span> &bull; Execution time: {Math.max(1, Math.round((new Date(job.job.completed_at).getTime() - new Date(job.job.started_at).getTime()) / 1000))}s</span>
                      ) : null}
                    </div>
                  </div>

                  {/* 4 Hero KPI Cards */}
                  <div className="ca-kpi-grid">
                    <div className="ca-kpi-card">
                      <span className="ca-kpi-label">{countLabel}</span>
                      <span className="ca-kpi-val ca-kpi-val--highlight">
                        {(videoEstimate ?? treesDetected)?.toLocaleString() ?? "—"}
                      </span>
                      <span className="ca-kpi-sub">{countDetail}</span>
                    </div>

                    <div className="ca-kpi-card">
                      <span className="ca-kpi-label">Frames Analyzed</span>
                      <span className="ca-kpi-val">
                        {framesProcessed !== null ? framesProcessed.toLocaleString() : "—"}
                      </span>
                      <span className="ca-kpi-sub">{asset.mediaType === "video" ? "Sampled for inference" : "Job inputs analyzed"}</span>
                    </div>

                    <div className="ca-kpi-card">
                      <span className="ca-kpi-label">Inference Time</span>
                      <span className="ca-kpi-val">
                        {processingTimeMs !== null ? `${(processingTimeMs / 1000).toFixed(1)}s` : "—"}
                      </span>
                      <span className="ca-kpi-sub">
                        {framesProcessed && processingTimeMs ? `~${(framesProcessed / (processingTimeMs / 1000)).toFixed(1)} FPS speed` : "High throughput"}
                      </span>
                    </div>

                    <div className="ca-kpi-card">
                      <span className="ca-kpi-label">Model Pipeline</span>
                      <span className="ca-kpi-val" style={{ fontSize: "1.125rem", paddingTop: "4px" }}>
                        {typeof outputSummary?.model_architecture === "string" ? outputSummary.model_architecture : "YOLO26-Seg"}
                      </span>
                      <span className="ca-kpi-sub">Instance segmentation &amp; taxa</span>
                    </div>
                  </div>
                  {tracking?.observation_persistence === "reviewed_set_retained" && (
                    <p className="ca-kpi-sub">The new estimate differs from the saved observation set. The existing reviews were retained.</p>
                  )}
                  {tracking?.observation_persistence === "duplicate_source" && (
                    <p className="ca-kpi-sub">This video matches another upload in the mission. Its observations are already recorded.</p>
                  )}

                  {/* Unified Clean Action Dock */}
                  <div className="ca-action-dock">
                    {canReadResults && (
                      <>
                        <Link
                          to={`/research/analysis/tree-detection?mission=${asset.missionId}`}
                          className="button button--primary button--sm"
                        >
                          <Eye size={14} style={{ marginRight: 5 }} /> View Tree Observations
                        </Link>

                        <Link
                          to={`/research/missions/${asset.missionId}/results`}
                          className="button button--outline button--sm"
                          title="View spatial tree crowns on the mission map"
                        >
                          <MapPinned size={14} style={{ marginRight: 5 }} /> Explore Spatial Map
                        </Link>
                      </>
                    )}

                    {annotatedMediaUrl ? (
                      <>
                        <button
                          type="button"
                          className="button button--ghost button--sm"
                          onClick={() => {
                            setPreviewMode("annotated");
                            window.scrollTo({ top: 180, behavior: "smooth" });
                          }}
                          title="Watch annotated footage in video studio player above"
                        >
                          <Play size={14} style={{ marginRight: 5 }} /> Watch in Player
                        </button>

                        <Button
                          size="sm"
                          variant="outline"
                          loading={downloadingAnnotated}
                          onClick={() => void handleDownloadAnnotated()}
                          title="Download annotated media file with detections"
                        >
                          <Download size={14} style={{ marginRight: 5 }} /> Download Annotated Media
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              )}

              {isFailed && (
                <div style={{ padding: "1.25rem", borderRadius: "var(--radius-md)", background: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(239, 68, 68, 0.25)", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <AlertCircle size={18} style={{ color: "#ef4444" }} />
                      <strong style={{ fontSize: "0.9375rem", color: "var(--text)" }}>
                        Analysis failed. Please retry.
                      </strong>
                      {job.job.attempt_number ? (
                        <span className="ca-mono-pill">Attempt #{job.job.attempt_number}</span>
                      ) : null}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy === "retry" || busy === "queue"}
                      loading={busy === "retry"}
                      onClick={() => void retryFailedJob()}
                    >
                      <RefreshCw size={13} style={{ marginRight: 4 }} /> Retry Job
                    </Button>
                  </div>
                  <p style={{ margin: 0, fontSize: "0.8125rem", color: "#ef4444", lineHeight: 1.5 }}>
                    {typeof outputSummary?.failure_reason === "string"
                      ? outputSummary.failure_reason
                      : job.job.error_message || "Analysis failed. Please retry."}
                  </p>
                  {job.job.failed_at ? (
                    <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                      Failed at: {new Date(job.job.failed_at).toLocaleString()}
                    </span>
                  ) : null}
                </div>
              )}

              {/* Job Execution Provenance & Model Runs */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                  <span style={{ fontSize: "0.8125rem", fontWeight: 700, color: "var(--text)" }}>
                    Job Provenance &amp; Assigned Model Runs ({job.model_runs.length})
                  </span>
                  <span className="ca-mono-pill" title={job.job.processing_job_id}>
                    Job: {truncateString(job.job.processing_job_id, 8, 6)}
                    <CopyButton text={job.job.processing_job_id} label="Copy Processing Job ID" />
                  </span>
                </div>

                <div className="ca-model-runs-grid">
                  {job.model_runs.map((run) => (
                    <div className="ca-model-run-pill" key={run.model_run_id}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "0.8125rem", color: "var(--text)" }}>
                          {run.run_type === "tree_detection"
                            ? "Mangrove Tree Detector (YOLO26-Seg)"
                            : run.run_type === "species_classification"
                              ? "Species Classifier"
                              : run.run_type.replaceAll("_", " ")}
                        </strong>
                        <StatusBadge status={run.run_status} />
                      </div>
                      <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                        Version: {run.model_version_id}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="contextual-empty" style={{ padding: "2.5rem 1.5rem", textAlign: "center" }}>
              <Cpu size={36} style={{ color: "var(--primary)", margin: "0 auto 0.75rem auto" }} />
              <strong style={{ fontSize: "1rem", color: "var(--text)" }}>Ready for Automated AI Analysis</strong>
              <p style={{ maxWidth: "520px", margin: "0.5rem auto 1.25rem auto", color: "var(--text-muted)", fontSize: "0.875rem", lineHeight: 1.5 }}>
                No automated analysis job has been run on this asset yet. Select a pipeline configuration below and click
                &quot;Start AI processing&quot; to queue tree crown detection and canopy synthesis.
              </p>
            </div>
          )}

          {/* Re-run / Dispatch Controls */}
          {profile?.permissions.includes("processing_jobs.create") && (
            <div className="ca-dispatch-box">
              <div className="ca-dispatch-options">
                <span style={{ fontSize: "0.8125rem", fontWeight: 700, color: "var(--text)" }}>
                  Pipeline Configuration:
                </span>
                <select
                  aria-label="Processing job type"
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value as typeof jobType)}
                  className="ca-dispatch-select"
                >
                  <option value="detection">Tree Segmentation (Active YOLO26-Seg Model)</option>
                  <option value="classification">Species Classification</option>
                  <option value="full_pipeline">Full Pipeline (YOLO26-Seg Detection + Species)</option>
                </select>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <Button
                  disabled={["rejected", "needs_recapture"].includes(asset.qualityStatus) || busy === "queue" || busy === "retry" || isQueued || isRunning}
                  loading={busy === "queue"}
                  onClick={() => void queue()}
                >
                  {isQueued || isRunning ? "Processing Active..." : job ? "Re-run AI Processing" : "Start AI Processing"}
                </Button>
                {job?.job.job_status === "failed" && (
                  <Button
                    disabled={busy === "retry" || busy === "queue"}
                    loading={busy === "retry"}
                    onClick={() => void retryFailedJob()}
                    variant="outline"
                  >
                    <RefreshCw size={14} style={{ marginRight: 4 }} /> Retry Failed Job
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
