import { AlertTriangle, Download, Eye, Film, Image as ImageIcon, Layers, Maximize2, Pause, Play, RefreshCw, RotateCcw, Scan } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { aiApi } from "../../api/ai";
import { mediaApi, normalizeStorageUrl, type MediaPreviewUrls } from "../../api/media";
import { useAuth } from "../../context/AuthContext";
import {
  formatBboxCoords,
  formatSecondsClock,
  formatVideoSegmentLabel,
  parseBoundingBoxMeta,
} from "../../utils/detectionEvidence";
import { generateUuid } from "../../utils/uuid";

export interface DetectionVisualInspectorProps {
  treeCode: string;
  confidence?: number | null;
  speciesLabel?: string | null;
  aiCategory?: string | null;
  aiConfidence?: number | null;
  validationStatus?: string | null;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  rejectionReason?: string | null;
  missionId?: string | null;
  flightSessionId?: string | null;
  sourceMediaId?: string | null;
  sourceFileName?: string | null;
  sourceFileType?: string | null;
  boundingBox?: Record<string, unknown> | null;
  crownPolygon?: GeoJSON.Geometry | null;
  compact?: boolean;
  onReprocessed?: () => void;
}

export function DetectionVisualInspector({
  treeCode,
  confidence,
  speciesLabel,
  aiCategory,
  aiConfidence,
  validationStatus,
  verifiedByName,
  verifiedAt,
  rejectionReason,
  missionId,
  flightSessionId,
  sourceMediaId,
  sourceFileName,
  sourceFileType,
  boundingBox,
  crownPolygon,
  compact = false,
  onReprocessed,
}: DetectionVisualInspectorProps) {
  const { profile } = useAuth();
  const canQueueProcessing = profile?.permissions.includes("processing_jobs.create") ?? false;

  const [preview, setPreview] = useState<MediaPreviewUrls | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"source" | "annotated">("source");
  const [showBox, setShowBox] = useState(true);
  const [showMask, setShowMask] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoCodecUnsupported, setVideoCodecUnsupported] = useState(false);
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number } | null>(null);
  const [reprocessing, setReprocessing] = useState(false);
  const [reprocessNotice, setReprocessNotice] = useState("");
  const [reprocessError, setReprocessError] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rerunLockRef = useRef(false);

  const meta = useMemo(() => parseBoundingBoxMeta(boundingBox), [boundingBox]);
  const effectiveFileType = preview?.file_type ?? sourceFileType ?? (meta.timestampSeconds != null || meta.frameNumber != null ? "video" : "image");
  const effectiveFileName = preview?.file_name ?? sourceFileName ?? "Unlinked source media";
  const assetLinkPrefix = profile?.role === "drone_operator" ? "/operator/uploads" : "/research/captured-assets";

  useEffect(() => {
    setVideoCodecUnsupported(false);
    setReprocessNotice("");
    setReprocessError("");
    if (!sourceMediaId) {
      setPreview(null);
      setError("");
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    void mediaApi
      .getPreviewUrls(sourceMediaId)
      .then((res) => {
        if (!active) return;
        setPreview({
          ...res,
          stream_url: res.stream_url ? normalizeStorageUrl(res.stream_url) : null,
          annotated_url: res.annotated_url ? normalizeStorageUrl(res.annotated_url) : null,
        });
        setMode("source");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to load media preview.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sourceMediaId]);

  const activeUrl = mode === "annotated" && preview?.annotated_url
    ? preview.annotated_url
    : preview?.stream_url ?? null;

  const isVideoStream = useMemo(() => {
    if (!activeUrl) return effectiveFileType === "video";
    if (mode === "annotated") return /\.mp4($|\?)/i.test(activeUrl);
    return effectiveFileType === "video" || preview?.mime_type?.startsWith("video/");
  }, [activeUrl, effectiveFileType, mode, preview?.mime_type]);

  const intrinsicWidth = naturalDims?.w ?? meta.frameWidth ?? 1920;
  const intrinsicHeight = naturalDims?.h ?? meta.frameHeight ?? 1080;

  const jumpToDetectionFrame = () => {
    const el = videoRef.current;
    if (!el) return;
    const targetTime = meta.timestampSeconds ?? 0;
    el.pause();
    el.currentTime = targetTime;
    setIsPlaying(false);
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleRerunDetection = async () => {
    if (!missionId || !sourceMediaId || reprocessing || rerunLockRef.current) return;
    rerunLockRef.current = true;
    setReprocessing(true);
    setReprocessError("");
    setReprocessNotice("Queuing detection job to extract bounding box coordinates...");
    try {
      const queued = await aiApi.createJob({
        mission_id: missionId,
        flight_session_id: flightSessionId ?? undefined,
        job_type: "detection",
        media_ids: [sourceMediaId],
        parameters: {},
      }, generateUuid());

      let finalStatus: string = queued.job_status;
      for (let attempt = 0; attempt < 15 && ["pending", "queued", "running"].includes(finalStatus); attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        const polled = await aiApi.getJob(queued.processing_job_id).catch(() => null);
        if (!polled) break;
        finalStatus = polled.job.job_status;
        if (finalStatus === "failed") {
          throw new Error(polled.job.error_message || "Detection job failed while reprocessing.");
        }
      }

      if (finalStatus === "completed") {
        setReprocessNotice("Detection reprocessing finished. Updated coordinates are synced.");
        onReprocessed?.();
      } else {
        setReprocessNotice(`Detection job (${queued.processing_job_id.slice(0, 8)}) queued as ${finalStatus}.`);
      }
    } catch (failure) {
      setReprocessNotice("");
      setReprocessError(failure instanceof Error ? failure.message : "Could not re-run detection processing.");
    } finally {
      rerunLockRef.current = false;
      setReprocessing(false);
    }
  };

  const hasBox = meta.x1 != null && meta.y1 != null && meta.width != null && meta.height != null;
  const hasPolygon = meta.segmentationPolygon.length >= 3;
  const polygonPoints = meta.segmentationPolygon.map(([x, y]) => `${x},${y}`).join(" ");
  const confText = confidence != null ? `${(confidence * 100).toFixed(1)}%` : null;

  return (
    <div
      className="overflow-hidden rounded-2xl border shadow-sm"
      data-testid="detection-visual-inspector"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
        color: "var(--text)",
      }}
    >
      <header
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
        style={{
          backgroundColor: "var(--surface-muted)",
          borderColor: "var(--border)",
        }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{
              backgroundColor: "var(--primary-soft)",
              color: "var(--primary)",
            }}
          >
            {isVideoStream ? <Film size={16} /> : <ImageIcon size={16} />}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold" style={{ color: "var(--text)", margin: 0 }}>
              Detection Visual &amp; Segmentation · {treeCode}
            </h3>
            <p className="truncate text-xs" style={{ color: "var(--text-muted)", margin: 0 }}>
              {effectiveFileName}
              {speciesLabel ? ` · ${speciesLabel}` : ""}
              {confText ? ` · ${confText}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {preview?.annotated_url && (
            <button
              className="rounded-lg border px-2.5 py-1 text-xs font-medium transition"
              onClick={() => setMode(mode === "annotated" ? "source" : "annotated")}
              style={
                mode === "annotated"
                  ? { backgroundColor: "var(--primary)", borderColor: "var(--primary)", color: "#ffffff" }
                  : { backgroundColor: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }
              }
              type="button"
            >
              <Layers className="mr-1 inline-block" size={12} />
              {mode === "annotated" ? "Viewing AI Annotated" : "View AI Annotated Output"}
            </button>
          )}
          <button
            className="rounded-lg border px-2.5 py-1 text-xs font-medium transition"
            onClick={() => setShowBox((prev) => !prev)}
            style={
              showBox
                ? { backgroundColor: "var(--primary)", borderColor: "var(--primary)", color: "#ffffff" }
                : { backgroundColor: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }
            }
            type="button"
          >
            <Scan className="mr-1 inline-block" size={12} />
            Box
          </button>
          <button
            className="rounded-lg border px-2.5 py-1 text-xs font-medium transition"
            onClick={() => setShowMask((prev) => !prev)}
            style={
              showMask
                ? { backgroundColor: "var(--green)", borderColor: "var(--green)", color: "#ffffff" }
                : { backgroundColor: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }
            }
            type="button"
          >
            <Eye className="mr-1 inline-block" size={12} />
            Segmentation
          </button>
        </div>
      </header>

      <div className="space-y-3 p-3 sm:p-4">
        {!hasBox && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
            role="status"
            style={{
              backgroundColor: "var(--warning-soft)",
              borderColor: "var(--warning-border)",
              color: "var(--warning-text)",
            }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle className="shrink-0" size={15} />
              <span className="font-medium">
                Bounding box coordinates were not recorded for this detection.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canQueueProcessing && missionId && sourceMediaId ? (
                <button
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold transition disabled:opacity-60"
                  disabled={reprocessing}
                  onClick={() => void handleRerunDetection()}
                  style={{
                    backgroundColor: "var(--primary)",
                    borderColor: "var(--primary)",
                    color: "#ffffff",
                  }}
                  type="button"
                >
                  <RefreshCw className={reprocessing ? "animate-spin" : ""} size={12} />
                  {reprocessing ? "Re-running detection..." : "Re-run detection"}
                </button>
              ) : sourceMediaId ? (
                <Link
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--text)",
                  }}
                  to={`${assetLinkPrefix}/${sourceMediaId}`}
                >
                  Open source asset
                </Link>
              ) : null}
            </div>
          </div>
        )}

        {reprocessNotice && (
          <div
            className="rounded-xl border px-3.5 py-2 text-xs font-medium"
            role="status"
            style={{
              backgroundColor: "var(--success-soft)",
              borderColor: "var(--success-border)",
              color: "var(--success-text)",
            }}
          >
            {reprocessNotice}
          </div>
        )}

        {reprocessError && (
          <div
            className="rounded-xl border px-3.5 py-2 text-xs font-medium"
            role="alert"
            style={{
              backgroundColor: "var(--error-soft)",
              borderColor: "var(--error-border)",
              color: "var(--error-text)",
            }}
          >
            {reprocessError}
          </div>
        )}

        {!sourceMediaId && (
          <div
            className="flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center"
            style={{
              backgroundColor: "var(--surface-muted)",
              borderColor: "var(--border-strong)",
            }}
          >
            <ImageIcon className="mb-2" size={26} style={{ color: "var(--text-subtle)" }} />
            <p className="text-sm font-medium" style={{ color: "var(--text)", margin: 0 }}>
              No source drone photo or video linked
            </p>
            <p className="mt-1 text-xs" style={{ color: "var(--text-muted)", margin: 0 }}>
              Coordinates: {formatBboxCoords(meta)}
            </p>
          </div>
        )}

        {sourceMediaId && loading && (
          <div
            className="flex items-center justify-center rounded-xl py-12 text-xs font-medium"
            style={{
              backgroundColor: "var(--surface-muted)",
              color: "var(--text-muted)",
            }}
          >
            Loading drone frame &amp; segmentation overlay...
          </div>
        )}

        {sourceMediaId && !loading && error && (
          <div
            className="rounded-xl border px-4 py-3 text-xs"
            style={{
              backgroundColor: "var(--error-soft)",
              borderColor: "var(--error-border)",
              color: "var(--error-text)",
            }}
          >
            {error}
          </div>
        )}

        {sourceMediaId && !loading && !error && !activeUrl && (
          <div
            className="flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center"
            style={{
              backgroundColor: "var(--surface-muted)",
              borderColor: "var(--border-strong)",
            }}
          >
            <ImageIcon className="mb-2" size={24} style={{ color: "var(--text-subtle)" }} />
            <p className="text-sm font-medium" style={{ color: "var(--text)", margin: 0 }}>
              Source media file not available on disk
            </p>
            <p className="mt-1 text-xs" style={{ color: "var(--text-muted)", margin: 0 }}>
              {effectiveFileName}
            </p>
          </div>
        )}

        {activeUrl && !loading && (
          <div className="space-y-2.5">
            <div
              className="relative mx-auto overflow-hidden rounded-xl border"
              style={{
                backgroundColor: "#0c1412",
                borderColor: "var(--border-strong)",
                maxHeight: compact ? "290px" : "440px",
                aspectRatio: `${intrinsicWidth} / ${intrinsicHeight}`,
              }}
            >
              {isVideoStream ? (
                videoCodecUnsupported ? (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_center,_#163029_0%,_#090f0d_100%)] p-4 text-center text-slate-300">
                    <Film className="mb-2" size={26} style={{ color: "var(--lime, #8AE45E)" }} />
                    <p className="text-xs font-semibold text-white">
                      Video frame geometry preview ({intrinsicWidth}×{intrinsicHeight})
                    </p>
                    <p className="mt-1 max-w-md text-[11px] text-slate-300">
                      This browser cannot decode raw drone HEVC/MPEG-4 video inline. Bounding box and segmentation mask are overlaid at exact frame coordinates.
                    </p>
                  </div>
                ) : (
                  <video
                    ref={videoRef}
                    className="block h-full w-full object-contain"
                    controls
                    crossOrigin="anonymous"
                    muted
                    playsInline
                    preload="metadata"
                    src={activeUrl}
                    onError={() => setVideoCodecUnsupported(true)}
                    onLoadedMetadata={(event) => {
                      setVideoCodecUnsupported(false);
                      const el = event.currentTarget;
                      if (el.videoWidth && el.videoHeight) {
                        setNaturalDims({ w: el.videoWidth, h: el.videoHeight });
                      }
                      if (meta.timestampSeconds != null && Number.isFinite(meta.timestampSeconds)) {
                        el.currentTime = meta.timestampSeconds;
                      }
                    }}
                    onPause={() => setIsPlaying(false)}
                    onPlay={() => setIsPlaying(true)}
                  />
                )
              ) : (
                <img
                  alt={`Detected mangrove ${treeCode}`}
                  className="block h-full w-full object-contain"
                  crossOrigin="anonymous"
                  src={activeUrl}
                  onLoad={(event) => {
                    const el = event.currentTarget;
                    if (el.naturalWidth && el.naturalHeight) {
                      setNaturalDims({ w: el.naturalWidth, h: el.naturalHeight });
                    }
                  }}
                />
              )}

              {(showBox || showMask) && (hasBox || hasPolygon) && (
                <svg
                  aria-label={`Detection overlay for ${treeCode}`}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  preserveAspectRatio="xMidYMid meet"
                  viewBox={`0 0 ${intrinsicWidth} ${intrinsicHeight}`}
                >
                  {showMask && hasPolygon && (
                    <polygon
                      fill="rgba(99, 184, 76, 0.22)"
                      points={polygonPoints}
                      stroke="var(--green-medium, #63b84c)"
                      strokeDasharray="10 6"
                      strokeWidth={Math.max(3, intrinsicWidth * 0.0025)}
                    />
                  )}
                  {showBox && hasBox && meta.x1 != null && meta.y1 != null && meta.width != null && meta.height != null && (
                    <g>
                      {/* Outer contrast halo so box aligns with MangroScan palette and stays crisp over canopy foliage */}
                      <rect
                        fill="none"
                        height={meta.height}
                        rx={6}
                        stroke="rgba(18, 61, 54, 0.72)"
                        strokeWidth={Math.max(5, intrinsicWidth * 0.0042)}
                        width={meta.width}
                        x={meta.x1}
                        y={meta.y1}
                      />
                      <rect
                        fill={hasPolygon ? "none" : "rgba(138, 228, 94, 0.14)"}
                        height={meta.height}
                        rx={6}
                        stroke="var(--lime, #8AE45E)"
                        strokeWidth={Math.max(2.5, intrinsicWidth * 0.0024)}
                        width={meta.width}
                        x={meta.x1}
                        y={meta.y1}
                      />
                      <rect
                        fill="var(--primary, #123D36)"
                        fillOpacity="0.92"
                        height={Math.max(28, intrinsicHeight * 0.036)}
                        rx={4}
                        stroke="var(--green-medium, #63b84c)"
                        strokeWidth={Math.max(1.5, intrinsicWidth * 0.0012)}
                        width={Math.min(intrinsicWidth - meta.x1, Math.max(195, intrinsicWidth * 0.2))}
                        x={meta.x1}
                        y={Math.max(0, meta.y1 - Math.max(32, intrinsicHeight * 0.04))}
                      />
                      <text
                        fill="#ffffff"
                        fontFamily="var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)"
                        fontSize={Math.max(14, intrinsicHeight * 0.02)}
                        fontWeight="700"
                        x={meta.x1 + 8}
                        y={Math.max(20, meta.y1 - Math.max(10, intrinsicHeight * 0.014))}
                      >
                        {treeCode}{confText ? ` · ${confText}` : ""}
                      </text>
                    </g>
                  )}
                </svg>
              )}
            </div>

            {isVideoStream && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                style={{
                  backgroundColor: "var(--surface-muted)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {!videoCodecUnsupported && (
                    <>
                      <button
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium text-white"
                        onClick={togglePlay}
                        style={{ backgroundColor: "var(--primary)", color: "#ffffff" }}
                        type="button"
                      >
                        {isPlaying ? <Pause size={12} /> : <Play size={12} />}
                        {isPlaying ? "Pause video" : "Play video"}
                      </button>
                      <button
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium"
                        onClick={jumpToDetectionFrame}
                        style={{
                          backgroundColor: "var(--surface)",
                          borderColor: "var(--border)",
                          color: "var(--text)",
                        }}
                        type="button"
                      >
                        <RotateCcw size={12} />
                        Jump to detected frame
                        {meta.timestampSeconds != null ? ` (${formatSecondsClock(meta.timestampSeconds)})` : ""}
                      </button>
                    </>
                  )}
                  <a
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium"
                    download={effectiveFileName}
                    href={activeUrl}
                    rel="noreferrer"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                    target="_blank"
                  >
                    <Download size={12} />
                    Download {mode === "annotated" ? "annotated clip" : "source video"}
                  </a>
                </div>
                <span className="font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {formatVideoSegmentLabel(meta, effectiveFileType)}
                </span>
              </div>
            )}
          </div>
        )}

        <dl className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div
            className="rounded-xl border px-3 py-2"
            style={{ backgroundColor: "var(--surface-muted)", borderColor: "var(--border)" }}
          >
            <dt className="font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              Video part / Frame
            </dt>
            <dd className="mt-0.5 font-semibold" data-testid="inspector-video-segment" style={{ color: "var(--text)" }}>
              {formatVideoSegmentLabel(meta, effectiveFileType)}
            </dd>
          </div>
          <div
            className="rounded-xl border px-3 py-2"
            style={{ backgroundColor: "var(--surface-muted)", borderColor: "var(--border)" }}
          >
            <dt className="font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              Bounding box (px)
            </dt>
            <dd className="mt-0.5 font-mono font-semibold" data-testid="inspector-bbox-coords" style={{ color: "var(--text)" }}>
              {formatBboxCoords(meta)}
            </dd>
          </div>
          <div
            className="rounded-xl border px-3 py-2"
            style={{ backgroundColor: "var(--surface-muted)", borderColor: "var(--border)" }}
          >
            <dt className="font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              Instance segmentation
            </dt>
            <dd className="mt-0.5 font-semibold" data-testid="inspector-segmentation" style={{ color: "var(--text)" }}>
              {hasPolygon
                ? `Mask (${meta.segmentationPolygon.length} vertices)`
                : crownPolygon
                ? "GIS crown polygon preserved"
                : "Box region only"}
            </dd>
          </div>
          <div
            className="rounded-xl border px-3 py-2"
            style={{ backgroundColor: "var(--surface-muted)", borderColor: "var(--border)" }}
          >
            <dt className="font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
              Resolution &amp; Source
            </dt>
            <dd className="mt-0.5 truncate font-semibold" style={{ color: "var(--text)" }} title={effectiveFileName}>
              <Maximize2 className="mr-1 inline-block" size={11} style={{ color: "var(--text-subtle)" }} />
              {intrinsicWidth}×{intrinsicHeight} · {effectiveFileName}
            </dd>
          </div>
        </dl>

        {(aiCategory || verifiedByName || rejectionReason || validationStatus) && (
          <dl className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div
              className="rounded-xl border px-3 py-2"
              style={{ backgroundColor: "var(--surface-muted)", borderColor: "var(--border)" }}
            >
              <dt className="font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                Original AI Output
              </dt>
              <dd className="mt-0.5 font-semibold" style={{ color: "var(--text)" }}>
                {aiCategory ?? speciesLabel ?? "Unclassified"}
                {aiConfidence != null || confidence != null
                  ? ` · ${(((aiConfidence ?? confidence) ?? 0) * 100).toFixed(1)}%`
                  : ""}
              </dd>
            </div>
            <div
              className="rounded-xl border px-3 py-2"
              style={{ backgroundColor: "var(--surface-muted)", borderColor: "var(--border)" }}
            >
              <dt className="font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                Verified Category
              </dt>
              <dd className="mt-0.5 font-semibold" style={{ color: "var(--text)" }}>
                {validationStatus && validationStatus !== "unvalidated"
                  ? speciesLabel ?? aiCategory ?? "Verified"
                  : "Pending manual review"}
              </dd>
            </div>
            <div
              className="rounded-xl border px-3 py-2"
              style={{ backgroundColor: "var(--surface-muted)", borderColor: "var(--border)" }}
            >
              <dt className="font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                Reviewer &amp; Date
              </dt>
              <dd className="mt-0.5 font-semibold" style={{ color: "var(--text)" }}>
                {verifiedByName ?? "Not manually reviewed"}
                {verifiedAt ? ` · ${new Date(verifiedAt).toLocaleDateString()}` : ""}
              </dd>
            </div>
            <div
              className="rounded-xl border px-3 py-2"
              style={{ backgroundColor: "var(--surface-muted)", borderColor: "var(--border)" }}
            >
              <dt className="font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                Rejection Reason
              </dt>
              <dd className="mt-0.5 font-semibold" style={{ color: rejectionReason ? "#dc2626" : "var(--text-muted)" }}>
                {rejectionReason ?? "—"}
              </dd>
            </div>
          </dl>
        )}
      </div>
    </div>
  );
}
