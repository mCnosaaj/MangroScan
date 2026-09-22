import { Trash2 } from "lucide-react";
import { useMemo, type ChangeEvent, type PointerEvent } from "react";
import {
  Button,
  Empty,
  PageHeader,
  Plus,
  StatusBadge,
  Toolbar,
  Upload,
  canAnnotateAnnotations,
  canReviewAnnotations,
  canValidateGroundTruth,
  label,
  useApp,
  useAuth,
  useEffect,
  useState,
} from "./shared";
import { capturedAssetsService } from "../../services/capturedAssetsService";
import { RichTextEditor } from "../../components/common/RichTextEditor";
import {
  AI_DATASET_REQUIREMENTS,
  NON_MANGROVE_LABEL,
  TARGET_SPECIES,
  TARGET_SPECIES_LABELS,
  TRAINING_CLASS_NAMES,
  targetSpeciesFromLabel,
} from "../../data/speciesTrainingData";
import type {
  AnnotationBoundingBox,
  AnnotationExportFormat,
  AnnotationItem,
  AnnotationObject,
  CapturedAsset,
  GroundTruthDecision,
} from "../../types";
import {
  exportAnnotationCsv,
  exportAnnotationGeoJson,
  exportCocoAnnotations,
  exportYoloAnnotations,
} from "../../utils/annotationExports";

const DEFAULT_LABELS = [...TARGET_SPECIES_LABELS, NON_MANGROVE_LABEL];
const splitOptions: AnnotationItem["split"][] = ["train", "valid", "test"];
const uploadSources: Array<{ value: NonNullable<AnnotationItem["uploadSource"]>; text: string }> = [
  { value: "manual", text: "Manual upload" },
  { value: "drone", text: "Drone capture" },
  { value: "orthomosaic_tile", text: "Orthomosaic tile" },
];
const imageTypes = [
  "whole_tree",
  "drone_canopy",
  "orthomosaic_tile",
  "leaf_closeup",
  "root_closeup",
  "flower_closeup",
  "fruit_propagule_closeup",
  "bark_closeup",
  "habitat_view",
];

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function parseResolution(resolution?: string): { width: number; height: number } {
  const match = resolution?.match(/(\d{3,5})\D+(\d{3,5})/);
  if (!match) return { width: 1600, height: 900 };
  return { width: Number(match[1]), height: Number(match[2]) };
}

function imageSize(item?: AnnotationItem): { width: number; height: number } {
  return {
    width: item?.imageWidth && item.imageWidth > 0 ? item.imageWidth : 1600,
    height: item?.imageHeight && item.imageHeight > 0 ? item.imageHeight : 900,
  };
}

function pointerToImagePoint(event: PointerEvent<HTMLElement>, width: number, height: number) {
  const rect = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.min(width, Math.max(0, ((event.clientX - rect.left) / rect.width) * width)),
    y: Math.min(height, Math.max(0, ((event.clientY - rect.top) / rect.height) * height)),
  };
}

function normalizeBox(box: AnnotationBoundingBox, size: { width: number; height: number }): AnnotationBoundingBox {
  return {
    x: Math.max(0, Math.min(1, box.x / size.width)),
    y: Math.max(0, Math.min(1, box.y / size.height)),
    width: Math.max(0, Math.min(1, box.width / size.width)),
    height: Math.max(0, Math.min(1, box.height / size.height)),
  };
}

function pixelBox(object: AnnotationObject, item?: AnnotationItem): AnnotationBoundingBox | undefined {
  if (!object.bbox) return undefined;
  const size = imageSize(item);
  if (object.bboxFormat === "normalized" || (object.bbox.width <= 1 && object.bbox.height <= 1)) {
    return {
      x: object.bbox.x * size.width,
      y: object.bbox.y * size.height,
      width: object.bbox.width * size.width,
      height: object.bbox.height * size.height,
    };
  }
  return object.bbox;
}

function objectFlags(occluded: boolean, truncated: boolean): string[] {
  return [occluded ? "occluded" : "", truncated ? "truncated" : ""].filter(Boolean);
}

function approvedReviewIds(reviews: Array<{ objectId: string; decision: string }>) {
  return new Set(reviews.filter((review) => review.decision === "approved").map((review) => review.objectId));
}

function commonNameForLabel(labelName: string, speciesReferences: ReturnType<typeof useApp>["speciesReferences"]) {
  const target = targetSpeciesFromLabel(labelName);
  const reference = speciesReferences.find((species) => species.scientificName === labelName || species.labelClass === labelName);
  return target?.commonName ?? reference?.commonName ?? "";
}

function getImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth || 1600, height: image.naturalHeight || 900 });
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      resolve({ width: 1600, height: 900 });
      URL.revokeObjectURL(url);
    };
    image.src = url;
  });
}

export function DataAnnotationPage() {
  const {
    annotationProjects,
    annotationItems,
    annotationObjects,
    annotationReviews,
    annotationExports,
    groundTruthRecords,
    capturedAssets,
    speciesReferences,
    treeObservations,
    uploadAnnotationImage,
    createAnnotationProject,
    createAnnotationItem,
    createAnnotationObject,
    updateAnnotationObject,
    deleteAnnotationObject,
    reviewAnnotationObject,
    createGroundTruthRecord,
    recordAnnotationExport,
    showToast,
  } = useApp();
  const { user, profile } = useAuth();
  const canAnnotate = canAnnotateAnnotations(profile?.role);
  const canReview = canReviewAnnotations(profile?.role);
  const canValidate = canValidateGroundTruth(profile?.role);
  const canWork = canAnnotate || canReview || canValidate;

  const [query, setQuery] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedItemId, setSelectedItemId] = useState("");
  const [selectedObjectId, setSelectedObjectId] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
  const [draftBox, setDraftBox] = useState<AnnotationBoundingBox | null>(null);
  const [itemFile, setItemFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [projectForm, setProjectForm] = useState({
    code: "",
    name: "",
    missionCode: "",
    labels: DEFAULT_LABELS.join(", "),
  });
  const [itemForm, setItemForm] = useState({
    split: "train" as AnnotationItem["split"],
    sourceImage: "",
    uploadSource: "manual" as NonNullable<AnnotationItem["uploadSource"]>,
    imageType: "drone_canopy",
    gpsLatitude: "",
    gpsLongitude: "",
  });
  const [objectForm, setObjectForm] = useState({
    label: TARGET_SPECIES_LABELS[0],
    commonName: TARGET_SPECIES[0]?.commonName ?? "",
    confidence: 100,
    occluded: false,
    truncated: false,
    notes: "",
  });
  const [truthForm, setTruthForm] = useState({
    fieldCode: "",
    species: TARGET_SPECIES_LABELS[0],
    decision: "matched" as GroundTruthDecision,
    validatorName: profile?.name || "",
    notes: "",
    gpsLatitude: "",
    gpsLongitude: "",
    validationDate: todayIsoDate(),
    evidenceImageUrl: "",
  });

  useEffect(() => {
    if (!selectedProjectId && annotationProjects[0]) setSelectedProjectId(annotationProjects[0].id);
  }, [annotationProjects, selectedProjectId]);

  const selectedProject = annotationProjects.find((project) => project.id === selectedProjectId);
  const projectItems = useMemo(
    () => annotationItems.filter((item) => item.projectId === selectedProjectId),
    [annotationItems, selectedProjectId],
  );
  const projectItemIds = useMemo(() => new Set(projectItems.map((item) => item.id)), [projectItems]);
  const projectObjects = useMemo(
    () => annotationObjects.filter((object) => projectItemIds.has(object.itemId)),
    [annotationObjects, projectItemIds],
  );
  const projectObjectIds = useMemo(() => new Set(projectObjects.map((object) => object.id)), [projectObjects]);
  const projectGroundTruth = groundTruthRecords.filter((record) => record.annotationObjectId && projectObjectIds.has(record.annotationObjectId));
  const projectReviews = annotationReviews.filter((review) => projectObjectIds.has(review.objectId));
  const approvedIds = approvedReviewIds(projectReviews);

  const filteredItems = projectItems.filter((item) => {
    const itemObjects = annotationObjects.filter((object) => object.itemId === item.id);
    const haystack = [
      item.sourceImage,
      item.split,
      item.status,
      selectedProject?.name,
      ...itemObjects.flatMap((object) => [object.label, object.commonName, object.reviewStatus]),
    ].join(" ").toLowerCase();
    return haystack.includes(query.toLowerCase());
  });
  const selectedItem = projectItems.find((item) => item.id === selectedItemId) ?? filteredItems[0];
  const currentSize = imageSize(selectedItem);
  const itemObjects = annotationObjects.filter((object) => object.itemId === selectedItem?.id);
  const selectedObject = itemObjects.find((object) => object.id === selectedObjectId);
  const selectedObjectPixelBox = selectedObject ? pixelBox(selectedObject, selectedItem) : undefined;
  const selectedAsset = selectedItem?.assetId ? capturedAssets.find((asset) => asset.id === selectedItem.assetId) : undefined;
  const labels = selectedProject?.targetLabels.length ? selectedProject.targetLabels : DEFAULT_LABELS;

  const classStats = TRAINING_CLASS_NAMES.map((className) => {
    const classObjects = projectObjects.filter((object) => object.label === className);
    const truth = projectGroundTruth.filter((record) => record.species === className).length;
    const approved = classObjects.filter((object) => approvedIds.has(object.id)).length;
    return {
      label: className,
      labels: classObjects.length,
      approved,
      truth,
      target: speciesReferences.find((species) => species.scientificName === className)?.targetCount ?? AI_DATASET_REQUIREMENTS.minimumLabelsPerSpecies,
    };
  });

  const speciesCoverage = TARGET_SPECIES.map((species) => {
    const stats = classStats.find((item) => item.label === species.scientificName);
    return {
      ...species,
      labels: stats?.labels ?? 0,
      approved: stats?.approved ?? 0,
      truth: stats?.truth ?? 0,
      target: stats?.target ?? species.minimumObjects,
      guideStatus: (stats?.truth ?? 0) > 0 ? "Field confirmed" : (stats?.approved ?? 0) > 0 ? "Reviewed" : "Guide only",
    };
  });

  const evidenceReadiness = (() => {
    const reasons: string[] = [];
    classStats.filter((stats) => stats.label !== NON_MANGROVE_LABEL).forEach((stats) => {
      if (!stats.labels) reasons.push(`Add at least one labeled example for ${stats.label}`);
      if (!stats.approved) reasons.push(`Review at least one label for ${stats.label}`);
      if (!stats.truth) reasons.push(`Add field truth for ${stats.label}`);
    });
    if (!projectItems.some((item) => item.split === "valid")) reasons.push("Add validation images for second review");
    if (!projectItems.some((item) => item.split === "test")) reasons.push("Add holdout/test images for reporting");
    if (!projectObjects.length) reasons.push("Draw at least one annotation box before export");
    if (projectObjects.length && projectReviews.filter((review) => review.decision === "approved").length < projectObjects.length * 0.5) {
      reasons.push("Have reviewers approve most labels before using the dataset");
    }
    if (!projectGroundTruth.length) reasons.push("Add ground-truth validation records");
    const labelCounts = classStats.map((stats) => stats.labels);
    const minLabels = Math.min(...labelCounts);
    const maxLabels = Math.max(...labelCounts);
    if (minLabels > 0 && maxLabels > minLabels * 2) reasons.push("Dataset is imbalanced across species");
    const score = Math.round(
      classStats.reduce((sum, stats) => {
        const labelScore = Math.min(1, stats.labels / AI_DATASET_REQUIREMENTS.minimumLabelsPerSpecies) * 42;
        const approvedScore = Math.min(1, stats.approved / AI_DATASET_REQUIREMENTS.minimumApprovedPerSpecies) * 34;
        const truthScore = Math.min(1, stats.truth / AI_DATASET_REQUIREMENTS.minimumGroundTruthPerSpecies) * 24;
        return sum + labelScore + approvedScore + truthScore;
      }, 0) / Math.max(1, classStats.length),
    );
    return { ready: reasons.length === 0, reasons, score };
  })();

  const dashboardStats = {
    totalImages: projectItems.length,
    totalAnnotations: projectObjects.length,
    pending: projectObjects.filter((object) => ["seed", "draft", "pending_review", "review", "corrected"].includes(object.reviewStatus)).length,
    approved: projectObjects.filter((object) => approvedIds.has(object.id)).length,
    rejected: projectObjects.filter((object) => object.reviewStatus === "rejected").length,
    truth: projectGroundTruth.length,
  };

  useEffect(() => {
    if (!selectedItemId && selectedItem) setSelectedItemId(selectedItem.id);
  }, [selectedItem, selectedItemId]);

  useEffect(() => {
    if (!selectedObject) return;
    setObjectForm({
      label: selectedObject.label,
      commonName: selectedObject.commonName || commonNameForLabel(selectedObject.label, speciesReferences),
      confidence: selectedObject.confidence,
      occluded: selectedObject.isOccluded,
      truncated: selectedObject.isTruncated,
      notes: selectedObject.notes,
    });
    setTruthForm((current) => ({
      ...current,
      species: selectedObject.label,
      validatorName: current.validatorName || profile?.name || "",
      fieldCode: current.fieldCode || selectedObject.treeObservationId || selectedObject.id.slice(0, 8),
    }));
  }, [profile?.name, selectedObject, speciesReferences]);

  useEffect(() => {
    let cancelled = false;
    setPreviewUrl(null);
    if (!selectedItem?.assetId) return undefined;
    const asset = capturedAssets.find((candidate) => candidate.id === selectedItem.assetId);
    if (!asset?.storagePath) return undefined;
    capturedAssetsService.getSignedUrl(asset.storagePath).then((url) => {
      if (!cancelled) setPreviewUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [capturedAssets, selectedItem]);

  const createProject = async () => {
    if (!projectForm.code.trim() || !projectForm.name.trim()) {
      showToast("Project code and project name are required.", "error");
      return;
    }
    const created = await createAnnotationProject({
      code: projectForm.code.trim(),
      name: projectForm.name.trim(),
      description: "Human-reviewed mangrove species identification dataset.",
      missionCode: projectForm.missionCode.trim(),
      targetLabels: projectForm.labels.split(",").map((item) => item.trim()).filter(Boolean),
      annotationType: "mixed",
      status: "active",
      trainSplit: AI_DATASET_REQUIREMENTS.trainSplit,
      validSplit: AI_DATASET_REQUIREMENTS.validSplit,
      testSplit: AI_DATASET_REQUIREMENTS.testSplit,
      updatedAt: new Date().toISOString(),
    });
    if (created) {
      setSelectedProjectId(created.id);
      setSelectedItemId("");
      setSelectedObjectId("");
      setProjectForm({ code: "", name: "", missionCode: "", labels: DEFAULT_LABELS.join(", ") });
    }
  };

  const addItem = async () => {
    if (!selectedProject) return;
    if (!itemFile && !itemForm.sourceImage.trim()) {
      showToast("Choose an image file or enter a placeholder source image.", "error");
      return;
    }

    let asset: CapturedAsset | undefined;
    let size = itemFile ? await getImageDimensions(itemFile) : parseResolution(undefined);
    const gpsLatitude = itemForm.gpsLatitude ? Number(itemForm.gpsLatitude) : undefined;
    const gpsLongitude = itemForm.gpsLongitude ? Number(itemForm.gpsLongitude) : undefined;
    const location = gpsLatitude !== undefined && gpsLongitude !== undefined ? `${gpsLatitude}, ${gpsLongitude}` : "";

    if (itemFile) {
      asset = await uploadAnnotationImage({
        file: itemFile,
        flightCode: selectedProject.missionCode || "annotation",
        fileType: itemForm.imageType,
        location,
        resolution: `${size.width} x ${size.height}`,
      });
      size = parseResolution(asset.resolution) ?? size;
    }

    const created = await createAnnotationItem({
      projectId: selectedProject.id,
      assetId: asset?.id,
      sourceImage: asset?.fileName || itemForm.sourceImage.trim(),
      imageWidth: size.width,
      imageHeight: size.height,
      split: itemForm.split,
      status: "pending_review",
      priority: itemForm.split === "test" ? 4 : itemForm.split === "valid" ? 3 : 2,
      notes: `Image type: ${label(itemForm.imageType)}. Upload source: ${label(itemForm.uploadSource)}.`,
      uploadSource: itemForm.uploadSource,
      gpsLatitude,
      gpsLongitude,
    });
    if (created) {
      setSelectedItemId(created.id);
      setItemFile(null);
      setFileInputKey((key) => key + 1);
      setItemForm({
        split: "train",
        sourceImage: "",
        uploadSource: "manual",
        imageType: "drone_canopy",
        gpsLatitude: "",
        gpsLongitude: "",
      });
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!canAnnotate || !drawing || !selectedItem) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointerToImagePoint(event, currentSize.width, currentSize.height);
    setDrawStart(point);
    setDraftBox({ x: point.x, y: point.y, width: 1, height: 1 });
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!drawStart || !drawing) return;
    const point = pointerToImagePoint(event, currentSize.width, currentSize.height);
    setDraftBox({
      x: Math.min(drawStart.x, point.x),
      y: Math.min(drawStart.y, point.y),
      width: Math.abs(point.x - drawStart.x),
      height: Math.abs(point.y - drawStart.y),
    });
  };

  const onPointerUp = () => setDrawStart(null);

  const saveDraftBox = async () => {
    if (!selectedItem || !draftBox || draftBox.width < 6 || draftBox.height < 6) {
      showToast("Draw a larger bounding box before saving.", "error");
      return;
    }
    if (!objectForm.label || !labels.includes(objectForm.label)) {
      showToast("Select a species label before saving the box.", "error");
      return;
    }
    const created = await createAnnotationObject({
      itemId: selectedItem.id,
      label: objectForm.label,
      commonName: objectForm.commonName || commonNameForLabel(objectForm.label, speciesReferences),
      annotationKind: "bbox",
      bbox: normalizeBox(draftBox, currentSize),
      bboxFormat: "normalized",
      polygon: [],
      confidence: objectForm.confidence,
      source: "human",
      reviewStatus: "pending_review",
      isOccluded: objectForm.occluded,
      isTruncated: objectForm.truncated,
      qualityFlags: objectFlags(objectForm.occluded, objectForm.truncated),
      notes: objectForm.notes,
    });
    if (created) setSelectedObjectId(created.id);
    setDraftBox(null);
    setDrawing(false);
  };

  const updateSelectedObject = async () => {
    if (!selectedObject) return;
    await updateAnnotationObject(selectedObject.id, {
      label: objectForm.label,
      commonName: objectForm.commonName || commonNameForLabel(objectForm.label, speciesReferences),
      confidence: objectForm.confidence,
      isOccluded: objectForm.occluded,
      isTruncated: objectForm.truncated,
      qualityFlags: objectFlags(objectForm.occluded, objectForm.truncated),
      notes: objectForm.notes,
    });
  };

  const recordReview = async (decision: "approved" | "rejected" | "corrected") => {
    if (!selectedObject) {
      showToast("Select an annotation before recording review.", "error");
      return;
    }
    if (!canReview) {
      showToast("Only reviewers or administrators can review annotations.", "error");
      return;
    }
    if (decision === "rejected" && !objectForm.notes.trim()) {
      showToast("A rejection note is required.", "error");
      return;
    }
    if (decision === "corrected" && !objectForm.notes.trim()) {
      showToast("Add a correction note before marking this object corrected.", "error");
      return;
    }
    await reviewAnnotationObject(
      selectedObject.id,
      decision,
      objectForm.notes || `Reviewer decision: ${label(decision)}`,
      decision === "corrected" ? objectForm.label : undefined,
    );
  };

  const deleteSelectedObject = async () => {
    if (!selectedObject) return;
    if (!window.confirm("Delete this annotation object? This removes the box and its species label.")) return;
    await deleteAnnotationObject(selectedObject.id);
    setSelectedObjectId("");
  };

  const recordGroundTruth = async () => {
    if (!selectedObject) return;
    if (!canValidate) {
      showToast("Only an admin or field validator can mark ground truth.", "error");
      return;
    }
    if (selectedObject.reviewStatus !== "approved" && selectedObject.reviewStatus !== "ground_truth") {
      showToast("Ground truth requires an approved annotation first.", "error");
      return;
    }
    if (!truthForm.species || !truthForm.notes.trim()) {
      showToast("Confirmed species and field notes are required for ground truth.", "error");
      return;
    }
    const tree = selectedObject.treeObservationId
      ? treeObservations.find((observation) => observation.id === selectedObject.treeObservationId)
      : undefined;
    const latitude = truthForm.gpsLatitude ? Number(truthForm.gpsLatitude) : tree?.latitude;
    const longitude = truthForm.gpsLongitude ? Number(truthForm.gpsLongitude) : tree?.longitude;
    await createGroundTruthRecord({
      annotationObjectId: selectedObject.id,
      treeObservationId: selectedObject.treeObservationId,
      assetId: selectedItem?.assetId,
      fieldCode: truthForm.fieldCode || selectedObject.id.slice(0, 8),
      species: truthForm.species,
      commonName: commonNameForLabel(truthForm.species, speciesReferences),
      latitude,
      longitude,
      heightM: tree?.finalHeight,
      crownDiameterM: selectedObjectPixelBox ? Math.round(Math.max(selectedObjectPixelBox.width, selectedObjectPixelBox.height) / 10) / 10 : undefined,
      decision: truthForm.decision,
      validatorId: user?.id,
      validatorName: truthForm.validatorName || profile?.name || "Field validator",
      evidenceNotes: truthForm.notes,
      evidenceImageUrl: truthForm.evidenceImageUrl || undefined,
      capturedAt: truthForm.validationDate,
    });
    setTruthForm({
      fieldCode: "",
      species: objectForm.label,
      decision: "matched",
      validatorName: profile?.name || "",
      notes: "",
      gpsLatitude: "",
      gpsLongitude: "",
      validationDate: todayIsoDate(),
      evidenceImageUrl: "",
    });
  };

  const exportProject = async (format: AnnotationExportFormat) => {
    if (!selectedProject) return;
    if (!projectObjects.length) {
      showToast("Export blocked: there are zero annotations.", "error");
      return;
    }
    if ((format === "yolo" || format === "coco") && !projectItems.some((item) => item.split === "valid")) {
      showToast("Export blocked: add at least one validation image.", "error");
      return;
    }
    const input = { project: selectedProject, items: projectItems, objects: projectObjects };
    const result =
      format === "coco"
        ? exportCocoAnnotations(input)
        : format === "yolo"
          ? exportYoloAnnotations(input)
          : format === "geojson"
            ? exportAnnotationGeoJson(input)
            : exportAnnotationCsv(input);
    await recordAnnotationExport({ projectId: selectedProject.id, ...result });
  };

  const selectLabel = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextLabel = event.target.value;
    setObjectForm((current) => ({
      ...current,
      label: nextLabel,
      commonName: commonNameForLabel(nextLabel, speciesReferences),
    }));
  };

  const activeLearningReasons = (object?: AnnotationObject) => {
    if (!object) return [];
    const reasons: string[] = [];
    if (object.confidence < 85) reasons.push("Low-confidence label");
    if (object.reviewStatus === "rejected" || object.reviewStatus === "corrected") reasons.push("Reviewer disagreement");
    if (object.isOccluded) reasons.push("Occluded object");
    if (object.isTruncated) reasons.push("Touches image edge");
    return reasons;
  };

  const selectedReasons = activeLearningReasons(selectedObject);
  const selectedSpeciesGuide = targetSpeciesFromLabel(objectForm.label);

  return (
    <div className="page">
      <PageHeader
        actions={
          <div className="section-actions">
            <Button disabled={!selectedProject || !projectItems.length} onClick={() => exportProject("coco")} variant="outline">COCO</Button>
            <Button disabled={!selectedProject || !projectItems.length} onClick={() => exportProject("yolo")} variant="outline">YOLO</Button>
            <Button disabled={!selectedProject || !projectItems.length} onClick={() => exportProject("csv")} variant="outline">CSV</Button>
          </div>
        }
        description="Manual identification mode is active. Use reviewed annotations, field notes, and species guide marks to classify mangroves without training or pretending an AI model is ready."
        eyebrow="species classifier - annotation workflow - field guide"
        title="Species Classification"
      />

      <section className="annotation-ai-banner panel">
        <div>
          <span className="eyebrow">manual identification mode</span>
          <h2>AI training disabled</h2>
          <p>Classify each box from visible roots, leaves, flowers, fruit, bark, habitat, reviewer decisions, and field-truth evidence.</p>
        </div>
        <dl>
          <div><dt>Evidence score</dt><dd>{evidenceReadiness.score}%</dd></div>
          <div><dt>Mode</dt><dd>Manual</dd></div>
          <div><dt>Guides</dt><dd>{TARGET_SPECIES.length}</dd></div>
        </dl>
      </section>

      <section className="stats-grid">
        <article className="stat-card"><span className="eyebrow">active project</span><strong>{selectedProject?.code || "None"}</strong><p>{selectedProject?.name || "Create or select a dataset project."}</p></article>
        <article className="stat-card stat-card--cyan"><span className="eyebrow">images</span><strong>{dashboardStats.totalImages}</strong><p>Uploaded or placeholder identification images.</p></article>
        <article className="stat-card stat-card--gold"><span className="eyebrow">pending review</span><strong>{dashboardStats.pending}</strong><p>{dashboardStats.totalAnnotations} total annotations.</p></article>
        <article className="stat-card"><span className="eyebrow">ground truth</span><strong>{dashboardStats.truth}</strong><p>{dashboardStats.approved} approved / {dashboardStats.rejected} rejected.</p></article>
      </section>

      <section className="annotation-species-grid">
        {speciesCoverage.map((species) => (
          <article className="panel annotation-species-card" key={species.scientificName}>
            <span className="species-swatch" style={{ background: species.color }} />
            <div>
              <em>{species.scientificName}</em>
              <strong>{species.localName}</strong>
              <small>{species.commonName}</small>
            </div>
            <dl>
              <div><dt>Labels</dt><dd>{species.labels}/{species.target}</dd></div>
              <div><dt>Approved</dt><dd>{species.approved}</dd></div>
              <div><dt>Truth</dt><dd>{species.truth}</dd></div>
            </dl>
            <p>{species.annotationCue}</p>
            <small className={species.guideStatus === "Field confirmed" ? "annotation-ready" : "annotation-not-ready"}>Guide status: {species.guideStatus}</small>
          </article>
        ))}
      </section>

      <section className="annotation-layout">
        <aside className="panel annotation-sidebar">
          <div className="panel__header">
            <div><span className="eyebrow">dataset</span><h2>Projects</h2></div>
          </div>
          <div className="annotation-project-list">
            {annotationProjects.map((project) => (
              <button
                className={project.id === selectedProjectId ? "selected" : ""}
                key={project.id}
                onClick={() => {
                  setSelectedProjectId(project.id);
                  setSelectedItemId("");
                  setSelectedObjectId("");
                }}
              >
                <strong>{project.name}</strong>
                <small>{project.code} - {label(project.status)}</small>
              </button>
            ))}
            <Empty show={!annotationProjects.length} />
          </div>
          {canAnnotate && (
            <div className="annotation-create">
              <span className="eyebrow">new project</span>
              <input aria-label="Annotation project code" placeholder="ANN-NBB-2026-002" value={projectForm.code} onChange={(event) => setProjectForm({ ...projectForm, code: event.target.value })} />
              <input aria-label="Annotation project name" placeholder="Species identification set" value={projectForm.name} onChange={(event) => setProjectForm({ ...projectForm, name: event.target.value })} />
              <input aria-label="Annotation project mission" placeholder="Mission code" value={projectForm.missionCode} onChange={(event) => setProjectForm({ ...projectForm, missionCode: event.target.value })} />
              <textarea aria-label="Target labels" rows={3} value={projectForm.labels} onChange={(event) => setProjectForm({ ...projectForm, labels: event.target.value })} />
              <Button disabled={!projectForm.code.trim() || !projectForm.name.trim()} icon={<Plus size={15} />} onClick={createProject} size="sm">Create Project</Button>
            </div>
          )}
          <div className="annotation-readiness-list">
            <span className="eyebrow">field evidence checklist</span>
            {evidenceReadiness.reasons.slice(0, 6).map((reason) => <p key={reason}>{reason}</p>)}
            <Empty show={!evidenceReadiness.reasons.length} />
          </div>
        </aside>

        <main className="annotation-main">
          <Toolbar query={query} setQuery={setQuery} placeholder="Search annotation images, splits, labels, or review status">
            {selectedProject && <StatusBadge status={selectedProject.status} />}
          </Toolbar>

          {selectedProject && canAnnotate && (
            <section className="panel annotation-add-item">
              <div>
                <span className="eyebrow">annotation_images</span>
                <h3>Add image to project</h3>
              </div>
              <select aria-label="Upload source" value={itemForm.uploadSource} onChange={(event) => setItemForm({ ...itemForm, uploadSource: event.target.value as NonNullable<AnnotationItem["uploadSource"]> })}>
                {uploadSources.map((source) => <option key={source.value} value={source.value}>{source.text}</option>)}
              </select>
              <select aria-label="Image type" value={itemForm.imageType} onChange={(event) => setItemForm({ ...itemForm, imageType: event.target.value })}>
                {imageTypes.map((type) => <option key={type} value={type}>{label(type)}</option>)}
              </select>
              <input key={fileInputKey} aria-label="Species identification image file" accept="image/*" type="file" onChange={(event) => setItemFile(event.target.files?.[0] ?? null)} />
              <input aria-label="Manual placeholder image" placeholder="placeholder_or_tile_001.jpg" value={itemForm.sourceImage} onChange={(event) => setItemForm({ ...itemForm, sourceImage: event.target.value })} />
              <select aria-label="Dataset split" value={itemForm.split} onChange={(event) => setItemForm({ ...itemForm, split: event.target.value as AnnotationItem["split"] })}>
                {splitOptions.map((split) => <option key={split} value={split}>{label(split)}</option>)}
              </select>
              <input aria-label="GPS latitude" placeholder="GPS latitude" value={itemForm.gpsLatitude} onChange={(event) => setItemForm({ ...itemForm, gpsLatitude: event.target.value })} />
              <input aria-label="GPS longitude" placeholder="GPS longitude" value={itemForm.gpsLongitude} onChange={(event) => setItemForm({ ...itemForm, gpsLongitude: event.target.value })} />
              <Button icon={<Upload size={15} />} onClick={addItem} size="sm">Add Item</Button>
            </section>
          )}

          <section className="annotation-workbench">
            <div className="panel annotation-item-list">
              <div className="panel__header">
                <div><span className="eyebrow">image queue</span><h2>{selectedProject?.name || "No project selected"}</h2></div>
              </div>
              <div className="annotation-items">
                {filteredItems.map((item) => (
                  <button
                    className={item.id === selectedItem?.id ? "selected" : ""}
                    key={item.id}
                    onClick={() => {
                      setSelectedItemId(item.id);
                      setSelectedObjectId("");
                      setDraftBox(null);
                    }}
                  >
                    <strong>{item.sourceImage || item.id}</strong>
                    <small>{label(item.split)} - {label(item.status)} - {label(item.uploadSource || "manual")}</small>
                  </button>
                ))}
                <Empty show={!filteredItems.length} />
              </div>
            </div>

            <div className="panel annotation-canvas-panel">
              <div className="panel__header">
                <div>
                  <span className="eyebrow">{selectedItem?.sourceImage || "annotation canvas"}</span>
                  <h2>{selectedAsset ? selectedAsset.fileName : "Image-space annotation"}</h2>
                </div>
                <div className="section-actions">
                  {canAnnotate && (
                    <>
                      <Button disabled={!selectedItem} onClick={() => setDrawing((current) => !current)} size="sm" variant={drawing ? "primary" : "outline"}>
                        {drawing ? "Drawing" : "Draw Box"}
                      </Button>
                      <Button disabled={!draftBox} onClick={saveDraftBox} size="sm">Save Box</Button>
                    </>
                  )}
                </div>
              </div>
              <div
                className={`annotation-frame ${drawing ? "annotation-frame--drawing" : ""}`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
              >
                {previewUrl ? <img alt={selectedItem?.sourceImage || "Annotation source"} src={previewUrl} /> : <div className="annotation-placeholder"><strong>{selectedItem?.sourceImage || "No image selected"}</strong><span>{currentSize.width} x {currentSize.height} image space</span></div>}
                <svg className="annotation-overlay" viewBox={`0 0 ${currentSize.width} ${currentSize.height}`} preserveAspectRatio="none">
                  {itemObjects.map((object) => {
                    const box = pixelBox(object, selectedItem);
                    if (!box) return null;
                    return (
                      <g key={object.id}>
                        <rect
                          className={`annotation-rect annotation-rect--${object.reviewStatus} ${object.id === selectedObjectId ? "selected" : ""}`}
                          height={box.height}
                          onClick={() => setSelectedObjectId(object.id)}
                          width={box.width}
                          x={box.x}
                          y={box.y}
                        />
                        <text x={box.x + 5} y={Math.max(14, box.y + 14)}>{object.label} {object.confidence.toFixed(0)}%</text>
                      </g>
                    );
                  })}
                  {draftBox && <rect className="annotation-rect annotation-rect--draft" height={draftBox.height} width={draftBox.width} x={draftBox.x} y={draftBox.y} />}
                </svg>
              </div>
            </div>
          </section>
        </main>

        <aside className="panel annotation-inspector">
          <div className="panel__header">
            <div><span className="eyebrow">object inspector</span><h2>{selectedObject ? selectedObject.label : "New label"}</h2></div>
            {selectedObject && <StatusBadge status={selectedObject.reviewStatus} />}
          </div>
          <label className="field">
            <span>Label</span>
            <select value={objectForm.label} onChange={selectLabel}>
              {labels.map((item) => <option key={`label-${item}`} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Common name</span>
            <input value={objectForm.commonName} onChange={(event) => setObjectForm({ ...objectForm, commonName: event.target.value })} />
          </label>
          <label className="field">
            <span>Confidence</span>
            <input max={100} min={0} type="number" value={objectForm.confidence} onChange={(event) => setObjectForm({ ...objectForm, confidence: Number(event.target.value) })} />
          </label>
          <label className="toggle-row">
            <span><strong>Occluded</strong><small>Part of crown is hidden</small></span>
            <input checked={objectForm.occluded} type="checkbox" onChange={(event) => setObjectForm({ ...objectForm, occluded: event.target.checked })} />
          </label>
          <label className="toggle-row">
            <span><strong>Truncated</strong><small>Object touches image edge</small></span>
            <input checked={objectForm.truncated} type="checkbox" onChange={(event) => setObjectForm({ ...objectForm, truncated: event.target.checked })} />
          </label>
          <div className="field">
            <span>Annotation notes</span>
            <RichTextEditor
              ariaLabel="Annotation notes"
              compact
              id="annotation-notes"
              maxLength={10_000}
              onChange={(value) => setObjectForm({ ...objectForm, notes: value })}
              placeholder="Visual observations, crown obstruction, boundary ambiguity…"
              value={objectForm.notes}
            />
          </div>
          {canWork && (
            <div className="annotation-inspector__actions">
              <Button disabled={!selectedObject || !canAnnotate} onClick={updateSelectedObject} size="sm" variant="outline">Update Object</Button>
              <Button disabled={!selectedObject || !canReview} onClick={() => recordReview("approved")} size="sm" variant="outline">Approve</Button>
              <Button disabled={!selectedObject || !canReview} onClick={() => recordReview("rejected")} size="sm" variant="danger">Reject</Button>
              <Button disabled={!selectedObject || !canReview} onClick={() => recordReview("corrected")} size="sm" variant="outline">Mark corrected</Button>
              <Button disabled={!selectedObject || !canAnnotate} icon={<Trash2 size={14} />} onClick={deleteSelectedObject} size="sm" variant="ghost">Delete</Button>
            </div>
          )}

          {selectedSpeciesGuide && (
            <div className="annotation-guide">
              <span className="eyebrow">identification guide</span>
              <strong>{selectedSpeciesGuide.scientificName}</strong>
              {selectedSpeciesGuide.identifyingMarks.map((mark) => <p key={mark}>{mark}</p>)}
            </div>
          )}

          {selectedReasons.length > 0 && (
            <div className="annotation-active-learning">
              <span className="eyebrow">review priority</span>
              {selectedReasons.map((reason) => <p key={reason}>{reason}</p>)}
            </div>
          )}

          <div className="annotation-object-list">
            <span className="eyebrow">objects in image</span>
            {itemObjects.map((object) => {
              const box = pixelBox(object, selectedItem);
              return (
                <button className={object.id === selectedObjectId ? "selected" : ""} key={object.id} onClick={() => setSelectedObjectId(object.id)}>
                  <strong>{object.label}</strong>
                  <small>{label(object.reviewStatus)} - {box ? `${Math.round(box.width)} x ${Math.round(box.height)}` : "box"}</small>
                </button>
              );
            })}
            <Empty show={!itemObjects.length} />
          </div>

          {selectedObject && canValidate && (
            <div className="annotation-ground-truth">
              <span className="eyebrow">field truth</span>
              <input aria-label="Field code" placeholder="NBB-P03-T001" value={truthForm.fieldCode} onChange={(event) => setTruthForm({ ...truthForm, fieldCode: event.target.value })} />
              <select aria-label="Ground truth species" value={truthForm.species} onChange={(event) => setTruthForm({ ...truthForm, species: event.target.value })}>
                {DEFAULT_LABELS.map((item) => <option key={`truth-${item}`} value={item}>{item}</option>)}
              </select>
              <input aria-label="Validator name" placeholder="Validator name" value={truthForm.validatorName} onChange={(event) => setTruthForm({ ...truthForm, validatorName: event.target.value })} />
              <input aria-label="Validation date" type="date" value={truthForm.validationDate} onChange={(event) => setTruthForm({ ...truthForm, validationDate: event.target.value })} />
              <input aria-label="Ground truth latitude" placeholder="GPS latitude" value={truthForm.gpsLatitude} onChange={(event) => setTruthForm({ ...truthForm, gpsLatitude: event.target.value })} />
              <input aria-label="Ground truth longitude" placeholder="GPS longitude" value={truthForm.gpsLongitude} onChange={(event) => setTruthForm({ ...truthForm, gpsLongitude: event.target.value })} />
              <input aria-label="Evidence image URL" placeholder="Evidence image URL" value={truthForm.evidenceImageUrl} onChange={(event) => setTruthForm({ ...truthForm, evidenceImageUrl: event.target.value })} />
              <select aria-label="Ground truth decision" value={truthForm.decision} onChange={(event) => setTruthForm({ ...truthForm, decision: event.target.value as GroundTruthDecision })}>
                <option value="matched">Matched</option>
                <option value="false_positive">False positive</option>
                <option value="false_negative">False negative</option>
                <option value="corrected">Corrected</option>
              </select>
              <RichTextEditor
                ariaLabel="Evidence notes"
                compact
                id="truth-notes"
                maxLength={10_000}
                onChange={(value) => setTruthForm({ ...truthForm, notes: value })}
                placeholder="Field validation notes, crown verification remarks…"
                value={truthForm.notes}
              />
              <Button disabled={selectedObject.reviewStatus !== "approved" && selectedObject.reviewStatus !== "ground_truth"} onClick={recordGroundTruth} size="sm" variant="outline">Mark as Ground Truth</Button>
            </div>
          )}
        </aside>
      </section>

      <section className="panel table-panel">
        <div className="panel__header">
          <div><span className="eyebrow">annotation_exports - annotation_reviews</span><h2>Review and export history</h2></div>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Export</th><th>Format</th><th>Items</th><th>Objects</th><th>Generated</th></tr></thead>
            <tbody>
              {annotationExports.filter((item) => !selectedProject || item.projectId === selectedProject.id).map((item) => (
                <tr key={item.id}><td>{item.id}</td><td>{item.format.toUpperCase()}</td><td>{item.itemCount}</td><td>{item.objectCount}</td><td>{item.generatedAt}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <Empty show={!annotationExports.length && !annotationReviews.length} />
      </section>
    </div>
  );
}
