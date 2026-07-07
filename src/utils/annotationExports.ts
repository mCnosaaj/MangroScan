import type { AnnotationExportFormat, AnnotationItem, AnnotationObject, AnnotationProject } from "../types";
import { TRAINING_CLASS_NAMES } from "../data/speciesTrainingData";
import { downloadBlob, downloadCsv, downloadGeoJson } from "./download";

interface AnnotationExportInput {
  project: AnnotationProject;
  items: AnnotationItem[];
  objects: AnnotationObject[];
}

interface ExportResult {
  format: AnnotationExportFormat;
  itemCount: number;
  objectCount: number;
  manifest: Record<string, unknown>;
}

const approvedStatuses = new Set(["approved", "corrected", "ground_truth"]);

function objectsForItem(objects: AnnotationObject[], itemId: string): AnnotationObject[] {
  return objects.filter((object) => object.itemId === itemId && object.bbox && approvedStatuses.has(object.reviewStatus));
}

function categories(_project: AnnotationProject, _objects: AnnotationObject[]): string[] {
  return TRAINING_CLASS_NAMES;
}

function normalizedBox(object: AnnotationObject, item: AnnotationItem) {
  if (!object.bbox || item.imageWidth <= 0 || item.imageHeight <= 0) return null;
  if (object.bboxFormat === "normalized" || (object.bbox.width <= 1 && object.bbox.height <= 1)) {
    return object.bbox;
  }
  return {
    x: object.bbox.x / item.imageWidth,
    y: object.bbox.y / item.imageHeight,
    width: object.bbox.width / item.imageWidth,
    height: object.bbox.height / item.imageHeight,
  };
}

function pixelBox(object: AnnotationObject, item: AnnotationItem) {
  const box = normalizedBox(object, item);
  if (!box) return null;
  return {
    x: box.x * item.imageWidth,
    y: box.y * item.imageHeight,
    width: box.width * item.imageWidth,
    height: box.height * item.imageHeight,
  };
}

function yoloLine(object: AnnotationObject, item: AnnotationItem, labels: string[]): string | null {
  const box = normalizedBox(object, item);
  if (!box) return null;
  const classIndex = labels.indexOf(object.label);
  if (classIndex < 0) return null;
  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  const width = box.width;
  const height = box.height;
  return [classIndex, centerX, centerY, width, height].map((value) => (typeof value === "number" ? value.toFixed(6) : value)).join(" ");
}

export function exportCocoAnnotations({ project, items, objects }: AnnotationExportInput): ExportResult {
  const projectObjects = objects.filter((object) => items.some((item) => item.id === object.itemId));
  const labels = categories(project, projectObjects);
  const imageRows = items.map((item, index) => ({
    id: index + 1,
    file_name: item.sourceImage || `${item.id}.jpg`,
    width: item.imageWidth,
    height: item.imageHeight,
    split: item.split,
  }));
  const imageIdByItem = new Map(items.map((item, index) => [item.id, index + 1]));
  const annotations = projectObjects
    .filter((object) => object.bbox && approvedStatuses.has(object.reviewStatus) && labels.includes(object.label))
    .flatMap((object, index) => {
      const item = items.find((candidate) => candidate.id === object.itemId);
      const box = item ? pixelBox(object, item) : null;
      if (!box) return [];
      return [{
        id: index + 1,
        image_id: imageIdByItem.get(object.itemId) ?? 0,
        category_id: labels.indexOf(object.label) + 1,
        bbox: [box.x, box.y, box.width, box.height],
        area: box.width * box.height,
        segmentation: object.polygon.length ? [object.polygon.flatMap((point) => [point.x, point.y])] : [],
        iscrowd: 0,
        confidence: object.confidence,
        review_status: object.reviewStatus,
      }];
    });
  const payload = {
    info: { description: project.name, version: project.code },
    images: imageRows,
    annotations,
    categories: labels.map((label, index) => ({ id: index + 1, name: label })),
  };
  downloadBlob(`${project.code.toLowerCase()}-coco.json`, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
  return {
    format: "coco",
    itemCount: items.length,
    objectCount: annotations.length,
    manifest: { labels, images: imageRows.length, annotations: annotations.length },
  };
}

export function exportYoloAnnotations({ project, items, objects }: AnnotationExportInput): ExportResult {
  const projectObjects = objects.filter((object) => items.some((item) => item.id === object.itemId));
  const labels = categories(project, projectObjects);
  const dataYaml = [
    "path: .",
    "train: images/train",
    "val: images/valid",
    "test: images/test",
    `nc: ${labels.length}`,
    "names:",
    ...labels.map((name, index) => `  ${index}: ${name}`),
  ].join("\n");
  const sections = items.map((item) => {
    const lines = objectsForItem(projectObjects, item.id)
      .map((object) => yoloLine(object, item, labels))
      .filter((line): line is string => Boolean(line));
    const baseName = (item.sourceImage || item.id).replace(/\.[^.]+$/, "");
    return [`# labels/${item.split}/${baseName}.txt`, ...lines].join("\n");
  });
  const content = [
    "# MangroScan YOLO export package manifest",
    "# Folder layout expected by Roboflow: images/{train,valid,test}, labels/{train,valid,test}, data.yaml",
    "",
    "# data.yaml",
    dataYaml,
    "",
    ...sections,
  ].join("\n");
  downloadBlob(`${project.code.toLowerCase()}-yolo-package.txt`, content, "text/plain;charset=utf-8");
  return {
    format: "yolo",
    itemCount: items.length,
    objectCount: projectObjects.filter((object) => object.bbox && approvedStatuses.has(object.reviewStatus)).length,
    manifest: { labels, files: items.map((item) => item.sourceImage || item.id), dataYaml },
  };
}

export function exportAnnotationGeoJson({ project, items, objects }: AnnotationExportInput): ExportResult {
  const itemById = new Map(items.map((item) => [item.id, item]));
  const features = objects
    .filter((object) => itemById.has(object.itemId) && object.polygon.length)
    .map((object) => ({
      type: "Feature",
      properties: {
        id: object.id,
        label: object.label,
        confidence: object.confidence,
        reviewStatus: object.reviewStatus,
        sourceImage: itemById.get(object.itemId)?.sourceImage,
      },
      geometry: {
        type: "Polygon",
        coordinates: [[...object.polygon.map((point) => [point.x, point.y]), [object.polygon[0].x, object.polygon[0].y]]],
      },
    }));
  downloadGeoJson(`${project.code.toLowerCase()}-annotations.geojson`, { type: "FeatureCollection", features });
  return {
    format: "geojson",
    itemCount: items.length,
    objectCount: features.length,
    manifest: { coordinateSpace: "image_pixels", polygons: features.length },
  };
}

export function exportAnnotationCsv({ project, items, objects }: AnnotationExportInput): ExportResult {
  const itemById = new Map(items.map((item) => [item.id, item]));
  const rows = objects
    .filter((object) => itemById.has(object.itemId))
    .map((object) => [
      itemById.get(object.itemId)?.sourceImage ?? object.itemId,
      object.label,
      object.reviewStatus,
      object.confidence,
      object.bbox?.x ?? "",
      object.bbox?.y ?? "",
      object.bbox?.width ?? "",
      object.bbox?.height ?? "",
      object.bboxFormat ?? "normalized",
      object.qualityFlags.join(";"),
      object.notes,
    ]);
  downloadCsv(
    `${project.code.toLowerCase()}-annotation-objects.csv`,
    ["source_image", "label", "review_status", "confidence", "x", "y", "width", "height", "bbox_format", "quality_flags", "notes"],
    rows,
  );
  return {
    format: "csv",
    itemCount: items.length,
    objectCount: rows.length,
    manifest: { rows: rows.length },
  };
}
