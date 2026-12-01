export interface ParsedBoundingBoxMeta {
  x1: number | null;
  y1: number | null;
  x2: number | null;
  y2: number | null;
  x: number | null;
  y: number | null;
  width: number | null;
  height: number | null;
  frameWidth: number | null;
  frameHeight: number | null;
  frameNumber: number | null;
  timestampSeconds: number | null;
  sourceFrames: number | null;
  videoSegment: string | null;
  segmentationPolygon: Array<[number, number]>;
}

const finiteOrNull = (val: unknown): number | null => {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

export function formatSecondsClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return tenths > 0 ? `${mm}:${ss}.${tenths}` : `${mm}:${ss}`;
}

export function parseBoundingBoxMeta(raw: Record<string, unknown> | null | undefined): ParsedBoundingBoxMeta {
  if (!raw || typeof raw !== "object") {
    return {
      x1: null,
      y1: null,
      x2: null,
      y2: null,
      x: null,
      y: null,
      width: null,
      height: null,
      frameWidth: null,
      frameHeight: null,
      frameNumber: null,
      timestampSeconds: null,
      sourceFrames: null,
      videoSegment: null,
      segmentationPolygon: [],
    };
  }

  const x1 = finiteOrNull(raw.x1 ?? raw.x);
  const y1 = finiteOrNull(raw.y1 ?? raw.y);
  const widthRaw = finiteOrNull(raw.width);
  const heightRaw = finiteOrNull(raw.height);
  const x2 = finiteOrNull(raw.x2) ?? (x1 != null && widthRaw != null ? Math.round((x1 + widthRaw) * 100) / 100 : null);
  const y2 = finiteOrNull(raw.y2) ?? (y1 != null && heightRaw != null ? Math.round((y1 + heightRaw) * 100) / 100 : null);
  const width = widthRaw ?? (x1 != null && x2 != null ? Math.round((x2 - x1) * 100) / 100 : null);
  const height = heightRaw ?? (y1 != null && y2 != null ? Math.round((y2 - y1) * 100) / 100 : null);

  const rawPoly = Array.isArray(raw.segmentation_polygon) ? raw.segmentation_polygon : [];
  const segmentationPolygon: Array<[number, number]> = [];
  for (const pt of rawPoly) {
    if (Array.isArray(pt) && pt.length >= 2) {
      const px = finiteOrNull(pt[0]);
      const py = finiteOrNull(pt[1]);
      if (px != null && py != null) segmentationPolygon.push([px, py]);
    }
  }

  return {
    x1,
    y1,
    x2,
    y2,
    x: x1,
    y: y1,
    width,
    height,
    frameWidth: finiteOrNull(raw.frame_width),
    frameHeight: finiteOrNull(raw.frame_height),
    frameNumber: finiteOrNull(raw.frame_number),
    timestampSeconds: finiteOrNull(raw.timestamp_seconds),
    sourceFrames: finiteOrNull(raw.source_frames),
    videoSegment: typeof raw.video_segment === "string" && raw.video_segment.trim() ? raw.video_segment.trim() : null,
    segmentationPolygon,
  };
}

export function formatBboxCoords(meta: ParsedBoundingBoxMeta): string {
  if (meta.x1 == null || meta.y1 == null || meta.x2 == null || meta.y2 == null) {
    return "Bounding box not recorded";
  }
  const sizePart = meta.width != null && meta.height != null
    ? ` (${Math.round(meta.width)}×${Math.round(meta.height)} px)`
    : "";
  return `[${Math.round(meta.x1)}, ${Math.round(meta.y1)}, ${Math.round(meta.x2)}, ${Math.round(meta.y2)}]${sizePart}`;
}

export function formatVideoSegmentLabel(
  meta: ParsedBoundingBoxMeta,
  sourceFileType?: string | null,
): string {
  if (meta.videoSegment) return meta.videoSegment;
  if (meta.timestampSeconds != null || meta.frameNumber != null) {
    const parts: string[] = [];
    if (meta.timestampSeconds != null) {
      const start = formatSecondsClock(Math.max(0, meta.timestampSeconds - 1));
      const end = formatSecondsClock(meta.timestampSeconds + 1);
      parts.push(`${start}–${end} (@ ${formatSecondsClock(meta.timestampSeconds)})`);
    }
    if (meta.frameNumber != null) {
      parts.push(
        meta.sourceFrames != null
          ? `Frame ${meta.frameNumber} / ${meta.sourceFrames}`
          : `Frame #${meta.frameNumber}`,
      );
    }
    return parts.join(" · ");
  }
  if (sourceFileType === "video") {
    return "Full drone video sequence";
  }
  if (sourceFileType === "image") {
    return meta.frameWidth && meta.frameHeight
      ? `Still frame (${meta.frameWidth}×${meta.frameHeight} px)`
      : "Still drone photo";
  }
  return "Source segment unavailable";
}
