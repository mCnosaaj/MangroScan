import { Download, Eye, Film, Image as ImageIcon, Layers, Maximize2, Pause, Play, RotateCcw, Scan } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { mediaApi, normalizeStorageUrl, type MediaPreviewUrls } from "../../api/media";
import {
  formatBboxCoords,
  formatSecondsClock,
  formatVideoSegmentLabel,
  parseBoundingBoxMeta,
} from "../../utils/detectionEvidence";

export interface DetectionVisualInspectorProps {
  treeCode: string;
  confidence?: number | null;
  speciesLabel?: string | null;
  sourceMediaId?: string | null;
  sourceFileName?: string | null;
  sourceFileType?: string | null;
  boundingBox?: Record<string, unknown> | null;
  crownPolygon?: GeoJSON.Geometry | null;
  compact?: boolean;
}

export function DetectionVisualInspector({
  treeCode,
  confidence,
  speciesLabel,
  sourceMediaId,
  sourceFileName,
  sourceFileType,
  boundingBox,
  crownPolygon,
  compact = false,
}: DetectionVisualInspectorProps) {
  const [preview, setPreview] = useState<MediaPreviewUrls | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"source" | "annotated">("source");
  const [showBox, setShowBox] = useState(true);
  const [showMask, setShowMask] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoCodecUnsupported, setVideoCodecUnsupported] = useState(false);
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const meta = useMemo(() => parseBoundingBoxMeta(boundingBox), [boundingBox]);
  const effectiveFileType = preview?.file_type ?? sourceFileType ?? (meta.timestampSeconds != null || meta.frameNumber != null ? "video" : "image");
  const effectiveFileName = preview?.file_name ?? sourceFileName ?? "Unlinked source media";

  useEffect(() => {
    setVideoCodecUnsupported(false);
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

  const hasBox = meta.x1 != null && meta.y1 != null && meta.width != null && meta.height != null;
  const hasPolygon = meta.segmentationPolygon.length >= 3;
  const polygonPoints = meta.segmentationPolygon.map(([x, y]) => `${x},${y}`).join(" ");
  const confText = confidence != null ? `${(confidence * 100).toFixed(1)}%` : null;

  return (
    <div
      className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm"
      data-testid="detection-visual-inspector"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            {isVideoStream ? <Film size={16} /> : <ImageIcon size={16} />}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900">
              Detection Visual &amp; Segmentation · {treeCode}
            </h3>
            <p className="truncate text-xs text-slate-500">
              {effectiveFileName}
              {speciesLabel ? ` · ${speciesLabel}` : ""}
              {confText ? ` · ${confText}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {preview?.annotated_url && (
            <button
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                mode === "annotated"
                  ? "bg-emerald-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
              onClick={() => setMode(mode === "annotated" ? "source" : "annotated")}
              type="button"
            >
              <Layers className="mr-1 inline-block" size={12} />
              {mode === "annotated" ? "Viewing AI Annotated" : "View AI Annotated Output"}
            </button>
          )}
          <button
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              showBox
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            onClick={() => setShowBox((prev) => !prev)}
            type="button"
          >
            <Scan className="mr-1 inline-block" size={12} />
            Box
          </button>
          <button
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              showMask
                ? "bg-emerald-700 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            onClick={() => setShowMask((prev) => !prev)}
            type="button"
          >
            <Eye className="mr-1 inline-block" size={12} />
            Segmentation
          </button>
        </div>
      </header>

      <div className="p-3 sm:p-4">
        {!sourceMediaId && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
            <ImageIcon className="mb-2 text-slate-400" size={26} />
            <p className="text-sm font-medium text-slate-700">No source drone photo or video linked</p>
            <p className="mt-1 text-xs text-slate-500">
              Coordinates: {formatBboxCoords(meta)}
            </p>
          </div>
        )}

        {sourceMediaId && loading && (
          <div className="flex items-center justify-center rounded-xl bg-slate-100 py-12 text-xs font-medium text-slate-500">
            Loading drone frame &amp; segmentation overlay...
          </div>
        )}

        {sourceMediaId && !loading && error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        {sourceMediaId && !loading && !error && !activeUrl && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
            <ImageIcon className="mb-2 text-slate-400" size={24} />
            <p className="text-sm font-medium text-slate-700">Source media file not available on disk</p>
            <p className="mt-1 text-xs text-slate-500">{effectiveFileName}</p>
          </div>
        )}

        {activeUrl && !loading && (
          <div className="space-y-2.5">
            <div
              className="relative mx-auto overflow-hidden rounded-xl border border-slate-800 bg-slate-950"
              style={{
                maxHeight: compact ? "290px" : "440px",
                aspectRatio: `${intrinsicWidth} / ${intrinsicHeight}`,
              }}
            >
              {isVideoStream ? (
                videoCodecUnsupported ? (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_center,_#1e293b_0%,_#090d16_100%)] p-4 text-center text-slate-300">
                    <Film className="mb-2 text-emerald-400" size={26} />
                    <p className="text-xs font-semibold text-white">
                      Video frame geometry preview ({intrinsicWidth}×{intrinsicHeight})
                    </p>
                    <p className="mt-1 max-w-md text-[11px] text-slate-400">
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
                      fill="rgba(16, 185, 129, 0.24)"
                      points={polygonPoints}
                      stroke="#34d399"
                      strokeDasharray="10 6"
                      strokeWidth={Math.max(3, intrinsicWidth * 0.0025)}
                    />
                  )}
                  {showBox && hasBox && meta.x1 != null && meta.y1 != null && meta.width != null && meta.height != null && (
                    <g>
                      <rect
                        fill={hasPolygon ? "none" : "rgba(16, 185, 129, 0.12)"}
                        height={meta.height}
                        rx={6}
                        stroke="#fbbf24"
                        strokeWidth={Math.max(3, intrinsicWidth * 0.0028)}
                        width={meta.width}
                        x={meta.x1}
                        y={meta.y1}
                      />
                      <rect
                        fill="#0f172a"
                        fillOpacity="0.88"
                        height={Math.max(28, intrinsicHeight * 0.036)}
                        rx={4}
                        width={Math.min(intrinsicWidth - meta.x1, Math.max(190, intrinsicWidth * 0.19))}
                        x={meta.x1}
                        y={Math.max(0, meta.y1 - Math.max(32, intrinsicHeight * 0.04))}
                      />
                      <text
                        fill="#fef3c7"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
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
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {!videoCodecUnsupported && (
                    <>
                      <button
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 font-medium text-white hover:bg-slate-800"
                        onClick={togglePlay}
                        type="button"
                      >
                        {isPlaying ? <Pause size={12} /> : <Play size={12} />}
                        {isPlaying ? "Pause video" : "Play video"}
                      </button>
                      <button
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                        onClick={jumpToDetectionFrame}
                        type="button"
                      >
                        <RotateCcw size={12} />
                        Jump to detected frame
                        {meta.timestampSeconds != null ? ` (${formatSecondsClock(meta.timestampSeconds)})` : ""}
                      </button>
                    </>
                  )}
                  <a
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                    download={effectiveFileName}
                    href={activeUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <Download size={12} />
                    Download {mode === "annotated" ? "annotated clip" : "source video"}
                  </a>
                </div>
                <span className="font-mono text-[11px] text-slate-600">
                  {formatVideoSegmentLabel(meta, effectiveFileType)}
                </span>
              </div>
            )}
          </div>
        )}

        <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
            <dt className="font-medium uppercase tracking-wide text-slate-500">Video part / Frame</dt>
            <dd className="mt-0.5 font-semibold text-slate-900" data-testid="inspector-video-segment">
              {formatVideoSegmentLabel(meta, effectiveFileType)}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
            <dt className="font-medium uppercase tracking-wide text-slate-500">Bounding box (px)</dt>
            <dd className="mt-0.5 font-mono font-semibold text-slate-900" data-testid="inspector-bbox-coords">
              {formatBboxCoords(meta)}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
            <dt className="font-medium uppercase tracking-wide text-slate-500">Instance segmentation</dt>
            <dd className="mt-0.5 font-semibold text-slate-900" data-testid="inspector-segmentation">
              {hasPolygon
                ? `Mask (${meta.segmentationPolygon.length} vertices)`
                : crownPolygon
                ? "GIS crown polygon preserved"
                : "Box region only"}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
            <dt className="font-medium uppercase tracking-wide text-slate-500">Resolution &amp; Source</dt>
            <dd className="mt-0.5 truncate font-semibold text-slate-900" title={effectiveFileName}>
              <Maximize2 className="mr-1 inline-block text-slate-400" size={11} />
              {intrinsicWidth}×{intrinsicHeight} · {effectiveFileName}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
