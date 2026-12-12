import {
  AlertTriangle,
  ArrowLeft,
  Box,
  Eye,
  Layers,
  Maximize,
  Minimize,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Ruler,
  ShieldAlert,
  TreePine,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import type { SensorDatasetDetailResource } from "../../api/media";
import { mediaApi } from "../../api/media";
import { spatialApi } from "../../api/spatial";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { StatusBadge } from "../../components/common/StatusBadge";
import { SpatialPanoramaViewer } from "../../components/spatial/SpatialPanoramaViewer";
import { SpatialPointCloudViewer } from "../../components/spatial/SpatialPointCloudViewer";
import type {
  SpatialDatasetAnalysis,
  SpatialPointCloudManifest,
  SpatialScene,
  SpatialTreeInstancePreview,
  SpatialTreeRecord,
} from "../../components/spatial/spatialViewerTypes";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import "../../styles/spatial-viewer.css";

const PIPELINE_STEPS: Array<{ key: string; label: string }> = [
  { key: "uploaded", label: "Uploaded" },
  { key: "validating", label: "Validating" },
  { key: "extracting_scans", label: "Scans" },
  { key: "generating_panoramas", label: "Panoramas" },
  { key: "processing_point_cloud", label: "Point cloud" },
  { key: "applying_segmentation", label: "Segmentation" },
  { key: "calculating_measurements", label: "Measurements" },
  { key: "generating_analysis", label: "Analysis" },
  { key: "ready", label: "Ready" },
];

const TERRESTRIAL_TAXONOMY: Array<[string, string]> = [
  ["", "Unknown"],
  ["Avicennia spp.", "Avicennia spp. (genus)"],
  ["Bruguiera spp.", "Bruguiera spp. (genus)"],
  ["Ceriops spp.", "Ceriops spp. (genus)"],
  ["Nypa fruticans", "Nypa fruticans"],
  ["Rhizophora spp.", "Rhizophora spp. (genus)"],
  ["Sonneratia spp.", "Sonneratia spp. (genus)"],
];

const ACTIVE_PROCESSING_STATUSES = new Set([
  "uploaded",
  "queued",
  "validating",
  "extracting_scans",
  "generating_panoramas",
  "processing_point_cloud",
  "applying_segmentation",
  "calculating_measurements",
  "generating_analysis",
  "processing",
  "retrying",
]);

function isSpatialReady(status?: string | null): boolean {
  return status === "ready" || status === "completed";
}

function formatBytes(bytes?: number | null): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function stageIndexFor(status?: string | null, stage?: string | null): number {
  if (status === "completed" || stage === "ready") return PIPELINE_STEPS.length - 1;
  const idx = PIPELINE_STEPS.findIndex((s) => s.key === stage);
  if (idx >= 0) return idx;
  if (status === "queued" || status === "processing") return 1;
  return 0;
}

export function SpatialDatasetWorkspacePage() {
  const { sensorDatasetId = "" } = useParams();
  return <SpatialDatasetWorkspace key={sensorDatasetId} sensorDatasetId={sensorDatasetId} />;
}

function SpatialDatasetWorkspace({ sensorDatasetId }: { sensorDatasetId: string }) {
  const location = useLocation();
  const requestedTree = new URLSearchParams(location.search).get("tree");
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { showToast } = useApp();

  const canMutate = Boolean(profile?.permissions.includes("media.upload"));
  const prefix = location.pathname.startsWith("/environment")
    ? "environment"
    : location.pathname.startsWith("/operator")
    ? "operator"
    : "research";

  const [dataset, setDataset] = useState<SensorDatasetDetailResource | null>(null);
  const [relatedDatasets, setRelatedDatasets] = useState<SensorDatasetDetailResource[]>([]);
  const [loadingDataset, setLoadingDataset] = useState(true);
  const [datasetError, setDatasetError] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<SpatialDatasetAnalysis | null>(null);
  const [pointCloudManifest, setPointCloudManifest] = useState<SpatialPointCloudManifest | null>(null);
  const [scenes, setScenes] = useState<SpatialScene[]>([]);
  const [trees, setTrees] = useState<SpatialTreeRecord[]>([]);
  const [instances, setInstances] = useState<SpatialTreeInstancePreview[]>([]);
  const [loadingSpatial, setLoadingSpatial] = useState(false);
  const [spatialError, setSpatialError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"panorama" | "point_cloud">("panorama");
  const [sceneIndex, setSceneIndex] = useState(0);
  const [focusRequestKey, setFocusRequestKey] = useState(0);
  const [selectedTreeId, setSelectedTreeId] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<"tree" | "tools" | "dataset">("tree");
  const viewerRef = useRef<HTMLDivElement>(null);

  const [mutating, setMutating] = useState(false);
  const [mutationNotice, setMutationNotice] = useState<string | null>(null);
  const [speciesDraft, setSpeciesDraft] = useState<string>("");
  const [measurementPick, setMeasurementPick] = useState<"base_endpoint_m" | "top_endpoint_m" | "elevation_m" | null>(null);
  const [measurementDraft, setMeasurementDraft] = useState<{
    base_endpoint_m?: [number, number, number];
    top_endpoint_m?: [number, number, number];
    elevation_m?: number;
  }>({});
  const [canopyReviewed, setCanopyReviewed] = useState(false);
  const [sectionElevationInput, setSectionElevationInput] = useState("");
  const [pickedPoint, setPickedPoint] = useState<[number, number, number] | null>(null);

  const loadedDatasetIdRef = useRef<string | null>(null);

  const missionId = dataset?.mission_id;
  useEffect(() => {
    if (!missionId || !profile?.permissions.includes("media.read")) return;
    let active = true;
    void mediaApi.listMissionSensorDatasets(missionId, { dataset_type: "lidar_point_cloud", per_page: 100 })
      .then((records) => {
        if (active) setRelatedDatasets(records.filter((record) => record.file_format?.toLowerCase() === "e57" || /\.e57$/i.test(record.file_name)));
      })
      .catch(() => { if (active) setRelatedDatasets([]); });
    return () => { active = false; };
  }, [missionId, profile?.permissions]);

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === viewerRef.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement === viewerRef.current) await document.exitFullscreen();
      else await viewerRef.current?.requestFullscreen();
    } catch {
      setMutationNotice("Full-screen viewing is unavailable in this browser.");
    }
  };

  const loadDatasetStatus = useCallback(async () => {
    if (!sensorDatasetId) return;
    try {
      const detail = await spatialApi.getStatus(sensorDatasetId);
      setDataset(detail);
      setDatasetError(null);
    } catch (err) {
      setDatasetError(err instanceof Error ? err.message : "Could not load sensor dataset status.");
    } finally {
      setLoadingDataset(false);
    }
  }, [sensorDatasetId]);

  const loadSpatialWorkspaceData = useCallback(async () => {
    if (!sensorDatasetId) return;
    setLoadingSpatial(true);
    setSpatialError(null);
    try {
      const [analysisData, manifestData, scenesData, pcData, treesData, previewData] = await Promise.all([
        spatialApi.getAnalysis(sensorDatasetId),
        spatialApi.getManifest(sensorDatasetId),
        spatialApi.getScenes(sensorDatasetId),
        spatialApi.getPointCloud(sensorDatasetId),
        spatialApi.getTrees(sensorDatasetId),
        spatialApi.getTreeInstancesPreview(sensorDatasetId),
      ]);
      setAnalysis(analysisData);
      setScenes(scenesData);
      setPointCloudManifest(pcData ?? manifestData.point_cloud ?? null);
      setTrees(treesData);
      setInstances(previewData.instances ?? []);
      loadedDatasetIdRef.current = sensorDatasetId;
    } catch (err) {
      setSpatialError(err instanceof Error ? err.message : "Spatial workspace artifacts could not be loaded.");
    } finally {
      setLoadingSpatial(false);
    }
  }, [sensorDatasetId]);

  useEffect(() => {
    loadedDatasetIdRef.current = null;
    setLoadingDataset(true);
    void loadDatasetStatus();
  }, [loadDatasetStatus]);

  // Poll status while dataset is queued / actively processing
  useEffect(() => {
    if (!dataset) return;
    const status = dataset.processing_status ?? "uploaded";
    if (!ACTIVE_PROCESSING_STATUSES.has(status)) return;

    const timer = globalThis.setInterval(() => {
      void loadDatasetStatus();
    }, 2500);
    return () => globalThis.clearInterval(timer);
  }, [dataset, loadDatasetStatus]);

  // Once processing is ready, fetch the spatial analysis & assets
  useEffect(() => {
    if (!dataset) return;
    if (isSpatialReady(dataset.processing_status) && loadedDatasetIdRef.current !== dataset.sensor_dataset_id) {
      void loadSpatialWorkspaceData();
    }
  }, [dataset, loadSpatialWorkspaceData]);

  const activeTrees = useMemo(
    () => trees.filter((t) => (t.lifecycle_status ?? "active") === "active"),
    [trees],
  );

  const selectedTree = useMemo(
    () => activeTrees.find((t) => t.tree_id === selectedTreeId) ?? null,
    [activeTrees, selectedTreeId],
  );

  useEffect(() => {
    if (!selectedTree) {
      setSpeciesDraft("");
      return;
    }
    const currentSpecies = selectedTree.species?.scientific_name || selectedTree.species?.name || "";
    setSpeciesDraft(currentSpecies);
    setCanopyReviewed(false);
  }, [selectedTree]);

  const handleSelectTree = useCallback((treeId: string, openPointCloud = false) => {
    setSelectedTreeId((prev) => {
      if (prev !== treeId) {
        setMeasurementPick(null);
        setMeasurementDraft({});
        setSectionElevationInput("");
      }
      return treeId;
    });
    setInspectorOpen(true);
    setInspectorTab("tree");
    if (openPointCloud) {
      setViewMode("point_cloud");
    }
  }, []);

  useEffect(() => {
    if (requestedTree && loadedDatasetIdRef.current === sensorDatasetId && activeTrees.some((tree) => tree.tree_id === requestedTree)) {
      handleSelectTree(requestedTree, true);
    }
  }, [activeTrees, handleSelectTree, requestedTree, sensorDatasetId]);

  const handlePointPick = useCallback(
    (point: [number, number, number]) => {
      setPickedPoint(point);
      if (!measurementPick) return;
      if (measurementPick === "elevation_m") {
        const verticalAxis = pointCloudManifest?.vertical_axis_index ?? 2;
        const upSign = pointCloudManifest?.vertical_direction_sign ?? 1;
        const elev = point[verticalAxis] * upSign;
        setMeasurementDraft((prev) => ({ ...prev, elevation_m: elev }));
        setSectionElevationInput(elev.toFixed(3));
      } else {
        setMeasurementDraft((prev) => ({ ...prev, [measurementPick]: point }));
      }
      setMeasurementPick(null);
    },
    [measurementPick, pointCloudManifest],
  );

  const handleTriggerProcessing = async (force = false) => {
    if (!sensorDatasetId) return;
    setMutating(true);
    try {
      const response = await spatialApi.processDataset(sensorDatasetId, { force });
      setDataset(response.data);
      loadedDatasetIdRef.current = null;
      showToast(force ? "Reprocessing queued." : "Spatial processing queued.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not queue spatial processing.", "error");
    } finally {
      setMutating(false);
    }
  };

  const refreshAfterTreeMutation = async (updatedTree?: SpatialTreeRecord) => {
    const [freshTrees, freshInstances, freshAnalysis] = await Promise.all([
      spatialApi.getTrees(sensorDatasetId),
      spatialApi.getTreeInstancesPreview(sensorDatasetId),
      spatialApi.getAnalysis(sensorDatasetId),
    ]);
    setTrees(freshTrees);
    setInstances(freshInstances.instances ?? []);
    setAnalysis(freshAnalysis);
    if (updatedTree) {
      setSelectedTreeId(updatedTree.lifecycle_status === "removed" ? null : updatedTree.tree_id);
    }
  };

  const handleMeasureHeight = async (tree: SpatialTreeRecord, customEndpoints = false) => {
    setMutating(true);
    setMutationNotice("Computing tree height from full-resolution E57 cache...");
    try {
      const payload = customEndpoints
        ? {
            base_endpoint_m: measurementDraft.base_endpoint_m ?? tree.measurements?.height?.base_endpoint_m ?? null,
            top_endpoint_m: measurementDraft.top_endpoint_m ?? tree.measurements?.height?.top_endpoint_m ?? null,
            coverage_reviewed: canopyReviewed,
          }
        : {};
      const updated = await spatialApi.measureHeight(sensorDatasetId, tree.tree_id, payload);
      setMeasurementDraft({});
      setMeasurementPick(null);
      await refreshAfterTreeMutation(updated);
      setMutationNotice(`Saved height measurement for ${tree.tree_id}.`);
    } catch (err) {
      setMutationNotice(err instanceof Error ? err.message : "Height measurement failed.");
    } finally {
      setMutating(false);
    }
  };

  const handleMeasureDiameter = async (tree: SpatialTreeRecord, searchSections = false) => {
    setMutating(true);
    setMutationNotice(
      searchSections
        ? "Searching trunk sections across supported scan stations..."
        : "Fitting horizontal trunk circle from full-resolution E57 points...",
    );
    try {
      const payload = searchSections
        ? { search_sections: true }
        : sectionElevationInput.trim() !== ""
        ? { elevation_m: Number(sectionElevationInput) }
        : {};
      const updated = await spatialApi.measureDiameter(sensorDatasetId, tree.tree_id, payload);
      setMeasurementDraft({});
      setMeasurementPick(null);
      await refreshAfterTreeMutation(updated);
      setMutationNotice(`Saved trunk diameter measurement for ${tree.tree_id}.`);
    } catch (err) {
      setMutationNotice(err instanceof Error ? err.message : "Trunk diameter measurement failed.");
    } finally {
      setMutating(false);
    }
  };

  const handleSaveSpecies = async (tree: SpatialTreeRecord) => {
    setMutating(true);
    setMutationNotice("Saving provisional species assignment...");
    const scientificName = speciesDraft.trim() || null;
    const activeScene = scenes[sceneIndex];
    try {
      const updated = await spatialApi.assignSpecies(sensorDatasetId, tree.tree_id, {
        scientific_name: scientificName,
        common_name: null,
        taxonomic_level: scientificName?.endsWith("spp.") ? "genus" : scientificName ? "species" : "unknown",
        identification_method: scientificName ? "manual_visual_assessment" : "unknown",
        identification_status: scientificName ? "provisional" : "unknown",
        qualitative_confidence: scientificName ? "low" : "not_applicable",
        visual_evidence: scientificName ? ["Operator-reviewed terrestrial E57 cubemap imagery"] : [],
        image_references: scientificName && activeScene ? [`${activeScene.scene_id}:f`] : [],
        notes: scientificName ? "Editable manual assignment; field verification is still required." : null,
        verification_status: scientificName ? "unverified" : "unidentified",
        source: scientificName ? "manual" : "unknown",
      });
      await refreshAfterTreeMutation(updated);
      setMutationNotice(`Saved provisional species assignment for ${tree.tree_id}.`);
    } catch (err) {
      setMutationNotice(err instanceof Error ? err.message : "Could not save species assignment.");
    } finally {
      setMutating(false);
    }
  };

  const handleOpenTreeInPanorama = (tree: SpatialTreeRecord) => {
    setViewMode("panorama");
    const targetScan = tree.selection?.image_prompt?.scan_index ?? tree.associated_scan_stations?.[0];
    if (typeof targetScan === "number") {
      const idx = scenes.findIndex((s) => s.scan_index === targetScan);
      if (idx >= 0 && idx !== sceneIndex) {
        setSceneIndex(idx);
      }
    }
    setFocusRequestKey((k) => k + 1);
  };

  if (loadingDataset) {
    return (
      <div className="spatial-workspace-page">
        <LoadingState label="Loading LiDAR / E57 dataset workspace..." rows={6} />
      </div>
    );
  }

  if (datasetError || !dataset) {
    return (
      <div className="spatial-workspace-page">
        <EmptyState
          title="Spatial dataset unavailable"
          description={datasetError ?? "The requested sensor dataset could not be located or you lack access."}
          icon={ShieldAlert}
          action={
            <Link className="button button--outline" to={`/${prefix}/missions`}>
              Back to missions
            </Link>
          }
        />
      </div>
    );
  }

  const processingStatus = dataset.processing_status ?? "uploaded";
  const processingStage = dataset.processing_stage ?? "uploaded";
  const progressPercent = dataset.progress_percent == null ? null : Number(dataset.progress_percent);
  const currentStageIdx = stageIndexFor(processingStatus, processingStage);
  const isCompleted = isSpatialReady(processingStatus);
  const isFailed = processingStatus === "failed";
  const isActive = ACTIVE_PROCESSING_STATUSES.has(processingStatus);

  const summary = analysis?.dataset_analysis;
  const profileInfo = analysis?.profile;
  const stats = summary?.aggregate_statistics;
  const tree = selectedTree;
  const height = tree?.measurements?.height;
  const diameter = tree?.measurements?.trunk_diameter;
  const speciesName = tree?.species?.scientific_name || tree?.species?.name;
  const speciesStatus = tree?.species?.identification_status || tree?.species?.status;
  const section = diameter?.measurement_height_above_local_base_m;
  const correctedAxis = height?.vertical_direction_sign === (pointCloudManifest?.vertical_direction_sign ?? 1);
  const manualBase = measurementDraft.base_endpoint_m
    ?? (correctedAxis && height?.endpoint_methods?.base?.startsWith("operator") ? height.base_endpoint_m : undefined);
  const manualTop = measurementDraft.top_endpoint_m
    ?? (correctedAxis && height?.endpoint_methods?.top?.startsWith("operator") ? height.top_endpoint_m : undefined);
  const selectedIndex = activeTrees.findIndex((candidate) => candidate.tree_id === selectedTreeId);

  const backTarget = dataset.mission_id
    ? `/${prefix}/missions/${dataset.mission_id}`
    : prefix === "operator"
    ? "/operator/uploads"
    : "/research/captured-assets";

  return (
    <div className="spatial-workspace-page">
      <header className="spatial-dataset-header">
        <div className="spatial-header-top">
          <Link className="captured-back-link" to={backTarget}>
            <ArrowLeft size={14} aria-hidden="true" />
            {dataset.mission_code ? `Mission ${dataset.mission_code}` : "Captured assets"}
          </Link>
          <StatusBadge status={processingStatus} />
        </div>

        <div className="spatial-dataset-heading">
          <div className="spatial-dataset-title-wrap">
            <h1>{dataset.file_name}</h1>
            <div className="spatial-meta-chips">
              {dataset.site_name ? <span>Site: <strong>{dataset.site_name}</strong></span> : null}
              {dataset.flight_code ? <span>Flight: <strong>{dataset.flight_code}</strong></span> : null}
              {dataset.file_size_bytes ? <span>Size: <strong>{formatBytes(dataset.file_size_bytes)}</strong></span> : null}
              {summary ? (
                <>
                  <span>Scans: <strong>{summary.scan_count}</strong> ({summary.scene_count} scenes)</span>
                  <span>Trees: <strong>{summary.active_tree_count}</strong></span>
                  <span>Heights: <strong>{summary.measured_height_count}</strong></span>
                </>
              ) : null}
            </div>
          </div>

          <div className="spatial-dataset-actions">
            {relatedDatasets.some((record) => record.sensor_dataset_id !== sensorDatasetId) ? (
              <select
                aria-label="Switch mission dataset"
                value={sensorDatasetId}
                onChange={(event) => navigate(`/${prefix}/spatial-datasets/${event.target.value}`)}
              >
                <option value={sensorDatasetId}>{dataset.file_name}</option>
                {relatedDatasets
                  .filter((record) => record.sensor_dataset_id !== sensorDatasetId)
                  .map((record) => (
                    <option key={record.sensor_dataset_id} value={record.sensor_dataset_id}>
                      {record.file_name}{record.flight_code ? ` · ${record.flight_code}` : ""}
                    </option>
                  ))}
              </select>
            ) : null}
            {canMutate && (isFailed || processingStatus === "uploaded") ? (
              <Button
                size="sm"
                icon={<RefreshCw size={14} />}
                loading={mutating}
                onClick={() => void handleTriggerProcessing()}
              >
                {isFailed ? "Retry processing" : "Start processing"}
              </Button>
            ) : null}
            {isCompleted && analysis && summary ? (
              <Button
                size="sm"
                type="button"
                variant="outline"
                icon={inspectorOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
                onClick={() => setInspectorOpen((prev) => !prev)}
              >
                {inspectorOpen ? "Hide inspector" : "Show inspector"}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {!isCompleted && <section className="spatial-pipeline-card" aria-label="Spatial processing pipeline status">
        <div className="spatial-pipeline-header">
          <strong role="status">{isFailed ? "Spatial processing failed" : (PIPELINE_STEPS[currentStageIdx]?.label ?? processingStage.replaceAll("_", " "))}</strong>
          {progressPercent != null && Number.isFinite(progressPercent) && <span>{progressPercent}%</span>}
        </div>

        {progressPercent != null && Number.isFinite(progressPercent) && <progress className="spatial-progress-track" aria-label="E57 processing progress" value={progressPercent} max={100}/>}

        <div className="spatial-pipeline-stages">
          {PIPELINE_STEPS.map((step, idx) => {
            const stateClass = isFailed && idx === currentStageIdx
              ? "spatial-stage-pill--failed"
              : isCompleted || idx < currentStageIdx
              ? "spatial-stage-pill--done"
              : idx === currentStageIdx && isActive
              ? "spatial-stage-pill--active"
              : "";
            return (
              <div key={step.key} className={`spatial-stage-pill ${stateClass}`}>
                <span>{step.label}</span>
              </div>
            );
          })}
        </div>

        {isFailed && dataset.processing_error && (
          <div className="upload-telemetry-card upload-telemetry-card--warning" style={{ marginTop: "0.25rem" }}>
            <AlertTriangle size={16} className="upload-telemetry-card__icon" />
            <div className="upload-telemetry-card__content">
              <span className="upload-telemetry-card__title">Processing error</span>
              <span className="upload-telemetry-card__subtitle">{dataset.processing_error}</span>
            </div>
          </div>
        )}
      </section>}

      {isCompleted && loadingSpatial && (
        <LoadingState label="Loading spatial manifest, point-cloud preview, and ecological analysis..." rows={5} />
      )}

      {isCompleted && spatialError && (
        <section className="enterprise-error">
          <div>
            <strong>Could not load completed spatial artifacts</strong>
            <p>{spatialError}</p>
            <Button size="sm" onClick={() => void loadSpatialWorkspaceData()}>Reload workspace</Button>
          </div>
        </section>
      )}

      {isCompleted && analysis && summary && (
        <>
          <div className="spatial-provenance-banner">
            <span>
              {profileInfo?.matched
                ? `${profileInfo.profile_name || profileInfo.profile_id} · Predefined simulation segments · Full-resolution E57 measurements`
                : "Generic E57 inspection · No predefined tree segmentation profile for this checksum"}
            </span>
            {stats?.height_m.mean != null ? (
              <span>
                Mean H: <strong>{stats.height_m.mean} m</strong> ({stats.height_m.min}–{stats.height_m.max} m)
                {stats.trunk_diameter_m.mean != null ? ` · Mean DBH: ${stats.trunk_diameter_m.mean} m` : ""}
              </span>
            ) : null}
          </div>

          <section
            className={`spatial-workbench ${inspectorOpen ? "" : "spatial-workbench--expanded"}`}
            aria-label="Interactive spatial intelligence viewer"
          >
            <div className="spatial-stage-panel" ref={viewerRef}>
              <div className="spatial-stage-toolbar">
                <div className="spatial-view-tabs" role="group" aria-label="Viewer mode">
                  <button
                    type="button"
                    className="spatial-view-tab"
                    aria-pressed={viewMode === "panorama"}
                    onClick={() => setViewMode("panorama")}
                  >
                    <Eye size={14} aria-hidden="true" />
                    Panorama <span>{scenes.length}</span>
                  </button>
                  <button
                    type="button"
                    className="spatial-view-tab"
                    aria-pressed={viewMode === "point_cloud"}
                    onClick={() => setViewMode("point_cloud")}
                  >
                    <Box size={14} aria-hidden="true" />
                    Point cloud <span>{summary.renderable_point_count.toLocaleString()} pts</span>
                  </button>
                </div>

                <div className="spatial-toolbar-right">
                  <div className="spatial-viewer-context" role="status">
                    {pickedPoint
                      ? `Picked XYZ: ${pickedPoint.map((n) => n.toFixed(3)).join(", ")} m`
                      : selectedTree
                      ? `Selected: ${selectedTree.tree_id}`
                      : `${summary.recorded_point_count.toLocaleString()} source pts`}
                  </div>
                  {document.fullscreenEnabled && (
                    <Button
                      size="sm"
                      variant="ghost"
                      type="button"
                      icon={fullscreen ? <Minimize aria-hidden="true" size={15} /> : <Maximize aria-hidden="true" size={15} />}
                      onClick={() => void toggleFullscreen()}
                    >
                      {fullscreen ? "Exit" : "Fullscreen"}
                    </Button>
                  )}
                </div>
              </div>

              <div hidden={viewMode !== "panorama"}>
                <SpatialPanoramaViewer
                  sensorDatasetId={sensorDatasetId}
                  scenes={scenes}
                  sceneIndex={sceneIndex}
                  selectedTreeId={selectedTreeId}
                  focusRequestKey={focusRequestKey}
                  visible={viewMode === "panorama"}
                  onSceneIndexChange={setSceneIndex}
                  onSelectTree={handleSelectTree}
                />
              </div>

              <div hidden={viewMode !== "point_cloud"}>
                <SpatialPointCloudViewer
                  sensorDatasetId={sensorDatasetId}
                  manifest={pointCloudManifest}
                  instances={instances}
                  selectedTree={selectedTree}
                  visible={viewMode === "point_cloud"}
                  onTreeSelect={(id) => handleSelectTree(id, true)}
                  onPickPoint={handlePointPick}
                />
              </div>
            </div>

            {inspectorOpen && (
              <aside className="spatial-sidebar" aria-label="Spatial analysis inspector">
                <div className="spatial-inspector-tabs" role="tablist">
                  <button
                    aria-selected={inspectorTab === "tree"}
                    className="spatial-inspector-tab"
                    role="tab"
                    type="button"
                    onClick={() => setInspectorTab("tree")}
                  >
                    Tree ({activeTrees.length})
                  </button>
                  <button
                    aria-selected={inspectorTab === "tools"}
                    className="spatial-inspector-tab"
                    role="tab"
                    type="button"
                    onClick={() => setInspectorTab("tools")}
                  >
                    Tools
                  </button>
                  <button
                    aria-selected={inspectorTab === "dataset"}
                    className="spatial-inspector-tab"
                    role="tab"
                    type="button"
                    onClick={() => setInspectorTab("dataset")}
                  >
                    Dataset ({scenes.length})
                  </button>
                </div>

                <div className="spatial-inspector-body">
                  {mutationNotice && (
                    <div className="success-message" role="status" style={{ padding: "0.45rem 0.65rem", fontSize: "0.78rem" }}>
                      {mutationNotice}
                    </div>
                  )}

                  {inspectorTab !== "dataset" && (
                    activeTrees.length ? (
                      <div className="spatial-tree-controls">
                        <label className="field">
                          <span>Active segmented tree</span>
                          <select
                            aria-label="Inspect tree"
                            value={selectedTreeId ?? ""}
                            onChange={(event) => {
                              if (event.target.value) handleSelectTree(event.target.value, viewMode === "point_cloud");
                              else setSelectedTreeId(null);
                            }}
                          >
                            <option value="">Choose from {activeTrees.length} trees</option>
                            {activeTrees.map((candidate) => (
                              <option key={candidate.tree_id} value={candidate.tree_id}>
                                {candidate.tree_id}{candidate.species?.scientific_name ? ` · ${candidate.species.scientific_name}` : ""}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="spatial-tree-nav">
                          <Button size="sm" variant="outline" disabled={selectedIndex <= 0} onClick={() => handleSelectTree(activeTrees[selectedIndex - 1].tree_id, viewMode === "point_cloud")}>
                            Previous
                          </Button>
                          <span>{selectedIndex >= 0 ? `${selectedIndex + 1} / ${activeTrees.length}` : `${activeTrees.length} segments`}</span>
                          <Button size="sm" variant="outline" disabled={selectedIndex >= activeTrees.length - 1} onClick={() => handleSelectTree(activeTrees[selectedIndex + 1].tree_id, viewMode === "point_cloud")}>
                            Next
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.82rem" }}>No tree segments are available for this dataset.</p>
                    )
                  )}

                  {inspectorTab === "tree" && (
                    !tree ? (
                      <div style={{ display: "grid", gap: "0.5rem", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                        <p style={{ margin: 0 }}>Click a tree marker in the panorama or point cloud, or choose one from the selector above to inspect measurements and species provenance.</p>
                      </div>
                    ) : (
                      <article className="spatial-tree-inspection" aria-label={`Measurements for ${tree.tree_id}`}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                          <h3>
                            {tree.display_color && <span className="spatial-swatch" aria-hidden="true" style={{ background: tree.display_color }} />}
                            {tree.tree_id}
                          </h3>
                          <StatusBadge status={(tree.validation_status || "unverified").replaceAll("_", " ")} />
                        </div>

                        <div className="spatial-metric-grid">
                          <div className="spatial-metric-tile">
                            <span>Height</span>
                            <strong>
                              {height?.value_m == null || !correctedAxis
                                ? "Unavailable"
                                : `${height.value_m} m`}
                            </strong>
                            <small>
                              {height?.value_m == null || !correctedAxis
                                ? (height?.observed_segment_vertical_span_m ? `${height.observed_segment_vertical_span_m} m span` : "Missing endpoints")
                                : (height.status || "measured").replaceAll("_", " ")}
                            </small>
                          </div>

                          <div className="spatial-metric-tile">
                            <span>Trunk diameter</span>
                            <strong>{diameter?.value_m == null ? "Unavailable" : `${diameter.value_m} m`}</strong>
                            <small>{diameter?.value_m == null ? "Insufficient arc/RMS" : (section == null ? diameter.status : `at ${section} m above base`)}</small>
                          </div>

                          <div className="spatial-metric-tile">
                            <span>Species</span>
                            <strong>{speciesName ?? "Unknown"}</strong>
                            <small>{speciesName ? (speciesStatus || "provisional").replaceAll("_", " ") : "Unidentified"}</small>
                          </div>

                          <div className="spatial-metric-tile">
                            <span>Age approximation</span>
                            <strong>Unavailable</strong>
                            <small>{tree.age?.reason || "An applicable growth model and uncertainty interval are required."}</small>
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                          {tree.membership && (
                            <Button size="sm" variant="secondary" onClick={() => handleOpenTreeInPanorama(tree)}>
                              Show in panorama
                            </Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => handleSelectTree(tree.tree_id, true)}>
                            Focus 3D point cloud
                          </Button>
                        </div>

                        {canMutate && (
                          <div className="spatial-assignment-form">
                            <select
                              aria-label={`Assign provisional species for ${tree.tree_id}`}
                              className="an-field-select"
                              style={{ height: "34px", flex: 1 }}
                              disabled={!canMutate || mutating}
                              value={speciesDraft}
                              onChange={(e) => setSpeciesDraft(e.target.value)}
                            >
                              {TERRESTRIAL_TAXONOMY.map(([val, label]) => (
                                <option key={val || "unknown"} value={val}>
                                  {label}
                                </option>
                              ))}
                            </select>
                            <Button size="sm" disabled={!canMutate || mutating} onClick={() => void handleSaveSpecies(tree)}>
                              Save species
                            </Button>
                          </div>
                        )}

                        <dl className="spatial-dl">
                          <dt>Scan stations</dt>
                          <dd>{tree.associated_scan_stations?.join(", ") || "Unknown"} · {tree.point_count.toLocaleString()} pts</dd>
                          <dt>Species evidence</dt>
                          <dd>{tree.species?.visual_evidence?.join(" · ") || "No diagnostic visual evidence recorded"}</dd>
                          {height?.reason && <><dt>Height note</dt><dd>{height.reason}</dd></>}
                          {diameter?.reason && <><dt>Diameter note</dt><dd>{diameter.reason}</dd></>}
                          {tree.age?.growth_model_source && (
                            <>
                              <dt>Growth model</dt>
                              <dd>
                                <a href={tree.age.growth_model_source.source_url} target="_blank" rel="noreferrer">
                                  {tree.age.growth_model_source.publication_title} ({tree.age.growth_model_source.publication_year})
                                </a>
                              </dd>
                            </>
                          )}
                        </dl>
                      </article>
                    )
                  )}

                  {inspectorTab === "tools" && (
                    !tree ? (
                      <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.82rem" }}>Select a tree to adjust base/canopy height endpoints or fit full-resolution trunk sections.</p>
                    ) : !canMutate ? (
                      <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.82rem" }}>Read-only access. Full-resolution geometry modification requires media upload permissions.</p>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<Ruler size={14} />}
                          disabled={!canMutate || mutating}
                          onClick={() => void handleMeasureHeight(tree, false)}
                        >
                          Recompute automatic E57 height
                        </Button>

                        <div className="spatial-edit-grid">
                          <Button size="sm" variant="outline" disabled={!canMutate || mutating} onClick={() => { setMeasurementPick("base_endpoint_m"); setViewMode("point_cloud"); }}>
                            Pick base
                          </Button>
                          <Button size="sm" variant="outline" disabled={!canMutate || mutating} onClick={() => { setMeasurementPick("top_endpoint_m"); setViewMode("point_cloud"); }}>
                            Pick canopy
                          </Button>
                          <Button size="sm" variant="outline" disabled={!canMutate || mutating || !manualBase || !manualTop} onClick={() => void handleMeasureHeight(tree, true)}>
                            Save endpoints
                          </Button>
                          <Button size="sm" variant="outline" disabled={!canMutate || mutating || !height?.base_endpoint_m || !correctedAxis} onClick={() => { setMeasurementPick("elevation_m"); setViewMode("point_cloud"); }}>
                            Pick section
                          </Button>
                          <Button size="sm" variant="outline" disabled={!canMutate || mutating || !height?.base_endpoint_m || !correctedAxis} onClick={() => void handleMeasureDiameter(tree, false)}>
                            Fit diameter
                          </Button>
                          {tree.membership && (
                            <Button size="sm" variant="outline" disabled={!canMutate || mutating || !height?.base_endpoint_m || !correctedAxis} onClick={() => void handleMeasureDiameter(tree, true)}>
                              Find supported section
                            </Button>
                          )}
                        </div>

                        <label style={{ fontSize: "0.78rem", display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                          Section elevation (m, signed up; blank uses 1.3 m above base)
                          <input
                            type="number"
                            step="0.01"
                            className="an-field-input"
                            style={{ height: "34px" }}
                            value={sectionElevationInput}
                            onChange={(e) => setSectionElevationInput(e.target.value)}
                          />
                        </label>

                        <label style={{ fontSize: "0.78rem", display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
                          <input
                            type="checkbox"
                            checked={canopyReviewed}
                            disabled={!manualBase || !manualTop || !tree.membership}
                            onChange={(e) => setCanopyReviewed(e.target.checked)}
                          />
                          I reviewed the complete canopy
                        </label>

                        {diameter?.section_source_rows?.length && diameter.diagnostics ? (
                          <small style={{ color: "var(--text-muted)" }}>
                            Diameter fit: {diameter.section_source_rows.length} scans, {Math.round(diameter.diagnostics.angular_coverage_deg)}° angular coverage, {(1000 * diameter.diagnostics.rms_residual_m).toFixed(1)} mm RMS residual.
                          </small>
                        ) : null}
                      </div>
                    )
                  )}

                  {inspectorTab === "dataset" && (
                    <div style={{ display: "grid", gap: "0.85rem" }}>
                      <div>
                        <strong style={{ display: "block", fontSize: "0.8rem", marginBottom: "0.4rem" }}>
                          <TreePine size={13} style={{ marginRight: 5, verticalAlign: "text-bottom" }} />
                          Species distribution ({summary.species_distribution.length} taxa)
                        </strong>
                        <dl className="spatial-dl" style={{ gridTemplateColumns: "1fr auto" }}>
                          {summary.species_distribution.map((row) => (
                            <div key={row.species} style={{ display: "contents" }}>
                              <dt>{row.species}</dt>
                              <dd><strong>{row.count}</strong> · {row.assignment_nature.replaceAll("_", " ")}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>

                      <div>
                        <strong style={{ display: "block", fontSize: "0.8rem", marginBottom: "0.4rem" }}>
                          <Layers size={13} style={{ marginRight: 5, verticalAlign: "text-bottom" }} />
                          Scan stations ({summary.scan_positions?.length ?? 0})
                        </strong>
                        <div style={{ display: "grid", gap: "0.3rem", maxHeight: "170px", overflowY: "auto" }}>
                          {(summary.scan_positions ?? []).map((scan) => {
                            const idx = scenes.findIndex((s) => s.scan_index === scan.scan_index);
                            return (
                              <button
                                key={scan.scan_index}
                                type="button"
                                className="spatial-station-btn"
                                aria-current={idx >= 0 && idx === sceneIndex ? "true" : undefined}
                                onClick={() => {
                                  if (idx >= 0) {
                                    setSceneIndex(idx);
                                    setViewMode("panorama");
                                  }
                                }}
                              >
                                <span>{scan.scan_name || `Scan ${scan.scan_index}`}</span>
                                <strong>{scan.point_count.toLocaleString()} pts</strong>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <dl className="spatial-dl">
                        <dt>SHA-256</dt><dd><code>{(analysis.source?.sha256 || dataset.checksum_sha256 || "Unavailable").slice(0, 16)}…</code></dd>
                        {summary.dimensions_m && <><dt>E57 bounds</dt><dd>{summary.dimensions_m.width_x_m} × {summary.dimensions_m.depth_y_m} × {summary.dimensions_m.height_z_m} m</dd></>}
                        {summary.coordinate_frame && <><dt>Frame</dt><dd>{summary.coordinate_frame}</dd></>}
                        {stats?.demo_age_years.mean != null && <><dt>Benchmark age</dt><dd>Mean ≈ {stats.demo_age_years.mean} yr ({summary.demo_age_available_count} trees)</dd></>}
                        {analysis.provenance_disclosures?.biometric_measurements && <><dt>Measurements</dt><dd>{analysis.provenance_disclosures.biometric_measurements}</dd></>}
                      </dl>

                      {canMutate && (
                        <Button variant="outline" size="sm" icon={<RefreshCw size={14} />} loading={mutating} onClick={() => void handleTriggerProcessing(true)}>
                          Reprocess dataset
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </aside>
            )}
          </section>
        </>
      )}
    </div>
  );
}
