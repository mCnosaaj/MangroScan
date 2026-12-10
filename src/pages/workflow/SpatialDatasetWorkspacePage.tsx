import {
  AlertTriangle,
  ArrowLeft,
  Box,
  CheckCircle2,
  Compass,
  Eye,
  Info,
  Layers,
  Loader2,
  RefreshCw,
  Ruler,
  ShieldAlert,
  TreePine,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { mediaApi, type SensorDatasetDetailResource } from "../../api/media";
import { spatialApi } from "../../api/spatial";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { SpatialPanoramaViewer } from "../../components/spatial/SpatialPanoramaViewer";
import { SpatialPointCloudViewer } from "../../components/spatial/SpatialPointCloudViewer";
import type {
  SpatialDatasetAnalysis,
  SpatialManifestResponse,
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
  const location = useLocation();
  const { profile } = useAuth();
  const { showToast } = useApp();

  const canMutate = Boolean(profile?.permissions.includes("media.upload"));
  const prefix = location.pathname.startsWith("/environment")
    ? "environment"
    : location.pathname.startsWith("/operator")
    ? "operator"
    : "research";

  const [dataset, setDataset] = useState<SensorDatasetDetailResource | null>(null);
  const [loadingDataset, setLoadingDataset] = useState(true);
  const [datasetError, setDatasetError] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<SpatialDatasetAnalysis | null>(null);
  const [manifest, setManifest] = useState<SpatialManifestResponse | null>(null);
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

  const loadDatasetStatus = useCallback(async () => {
    if (!sensorDatasetId) return;
    try {
      const detail = await spatialApi.getStatus(sensorDatasetId).catch(() => mediaApi.getSensorDataset(sensorDatasetId));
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
        spatialApi.getScenes(sensorDatasetId).catch(() => []),
        spatialApi.getPointCloud(sensorDatasetId).catch(() => null),
        spatialApi.getTrees(sensorDatasetId).catch(() => []),
        spatialApi.getTreeInstancesPreview(sensorDatasetId).catch(() => ({ sampling_stride: 12, instances: [] })),
      ]);
      setAnalysis(analysisData);
      setManifest(manifestData);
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
    if (openPointCloud) {
      setViewMode("point_cloud");
    }
  }, []);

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
      spatialApi.getTreeInstancesPreview(sensorDatasetId).catch(() => ({ sampling_stride: 12, instances: [] })),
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
    setMutationNotice("Saving provisional species and updating presentation age...");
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
  const progressPercent = Number(dataset.progress_percent ?? 0);
  const currentStageIdx = stageIndexFor(processingStatus, processingStage);
  const isCompleted = isSpatialReady(processingStatus);
  const isFailed = processingStatus === "failed";
  const isActive = ACTIVE_PROCESSING_STATUSES.has(processingStatus);

  const summary = analysis?.dataset_analysis;
  const profileInfo = analysis?.profile;
  const stats = summary?.aggregate_statistics;

  const backTarget = dataset.mission_id
    ? `/${prefix}/missions/${dataset.mission_id}`
    : prefix === "operator"
    ? "/operator/uploads"
    : "/research/captured-assets";

  return (
    <div className="spatial-workspace-page">
      <div>
        <Link className="captured-back-link" to={backTarget}>
          <ArrowLeft size={14} style={{ marginRight: 6 }} />
          {dataset.mission_code ? `Back to mission ${dataset.mission_code}` : "Back to captured assets"}
        </Link>
      </div>

      <PageHeader
        eyebrow={`${dataset.site_name ?? "Mangrove Site"} · ${dataset.mission_code ?? "Mission"} · ${dataset.flight_code ?? "Flight"}`}
        title={dataset.file_name}
        description={`LiDAR E57 Spatial Intelligence · ${formatBytes(dataset.file_size_bytes)} · Checksum ${dataset.checksum_sha256 ? dataset.checksum_sha256.slice(0, 16) + "…" : "pending"}`}
        actions={
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <StatusBadge status={processingStatus} />
            {canMutate && (isFailed || isCompleted || processingStatus === "uploaded") && (
              <Button
                variant={isFailed ? "primary" : "outline"}
                size="sm"
                icon={<RefreshCw size={14} />}
                loading={mutating}
                onClick={() => void handleTriggerProcessing(isCompleted)}
              >
                {isFailed ? "Retry processing" : isCompleted ? "Reprocess dataset" : "Start processing"}
              </Button>
            )}
          </div>
        }
      />

      {/* Pipeline Status & Progress Tracker */}
      <section className="spatial-pipeline-card" aria-label="Spatial processing pipeline status">
        <div className="spatial-pipeline-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            {isActive ? <Loader2 className="spinner" size={16} /> : isCompleted ? <CheckCircle2 size={16} color="#059669" /> : isFailed ? <AlertTriangle size={16} color="#dc2626" /> : <Compass size={16} />}
            <strong>
              {isCompleted
                ? "Spatial intelligence artifacts ready"
                : isFailed
                ? "Spatial processing failed"
                : `Processing stage: ${processingStage.replaceAll("_", " ")}`}
            </strong>
          </div>
          <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
            {progressPercent}% complete · Profile: {dataset.processing_profile ?? (profileInfo?.matched ? profileInfo.profile_id : "Pending identification")}
          </span>
        </div>

        <div className="spatial-progress-track" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
          <div className="spatial-progress-fill" style={{ width: `${Math.max(4, progressPercent)}%` }} />
        </div>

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
                <span>{idx + 1}.</span>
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
      </section>

      {isActive && !isCompleted && (
        <LoadingState label={`Executing E57 pipeline (${processingStage.replaceAll("_", " ")}) — you may navigate away safely; processing continues in the background.`} rows={4} />
      )}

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
          {/* Provenance & Simulation Disclosure Banner */}
          <section
            className={`spatial-disclosure-banner ${
              profileInfo?.matched ? "spatial-disclosure-banner--sim" : "spatial-disclosure-banner--unsupported"
            }`}
            aria-label="Profile and scientific provenance"
          >
            <div style={{ display: "flex", gap: "0.75rem", alignItems: "flex-start" }}>
              {profileInfo?.matched ? <Info size={18} color="#059669" /> : <AlertTriangle size={18} color="#d97706" />}
              <div>
                <strong style={{ display: "block", fontSize: "0.92rem" }}>
                  {profileInfo?.matched
                    ? `${profileInfo.profile_name || profileInfo.profile_id} — Predefined Simulation Profile Matched`
                    : "Unsupported E57 Dataset — Predefined Segmentation Profile Unavailable"}
                </strong>
                <p style={{ margin: "0.25rem 0 0", fontSize: "0.81rem", color: "var(--text-muted)" }}>
                  {profileInfo?.matched
                    ? analysis.provenance_disclosures?.segmentation_type
                    : profileInfo?.reason || "Generic E57 point-cloud and panorama inspection is available; no tree segments, species labels, or measurements have been fabricated."}
                </p>
                {analysis.provenance_disclosures?.species_assignments && (
                  <p style={{ margin: "0.2rem 0 0", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    <strong>Species &amp; Biometrics:</strong> {analysis.provenance_disclosures.species_assignments} {analysis.provenance_disclosures.biometric_measurements}
                  </p>
                )}
              </div>
            </div>
            <span className="an-map-badge">
              {profileInfo?.matched ? `Profile: ${profileInfo.profile_id}` : "Generic E57 Only"}
            </span>
          </section>

          {/* Dataset-Level Analysis KPI Strip */}
          <section className="spatial-kpi-grid" aria-label="Dataset spatial summary">
            <article className="spatial-kpi-card">
              <span>Scans &amp; Panoramas</span>
              <strong>{summary.scan_count} scans · {summary.scene_count} scenes</strong>
              <small>Terrestrial E57 stations</small>
            </article>
            <article className="spatial-kpi-card">
              <span>Point Cloud Density</span>
              <strong>{summary.recorded_point_count.toLocaleString()} pts</strong>
              <small>{summary.renderable_point_count.toLocaleString()} preview pts (stride {summary.sampling_stride ?? "—"})</small>
            </article>
            <article className="spatial-kpi-card">
              <span>Spatial Dimensions</span>
              <strong>
                {summary.dimensions_m
                  ? `${summary.dimensions_m.width_x_m} × ${summary.dimensions_m.depth_y_m} × ${summary.dimensions_m.height_z_m} m`
                  : "—"}
              </strong>
              <small>{summary.coordinate_frame || "right_handed_e57_local"}</small>
            </article>
            <article className="spatial-kpi-card">
              <span>Segmented Trees</span>
              <strong>{summary.active_tree_count} active</strong>
              <small>{summary.measured_height_count} reported heights · {summary.measured_diameter_count} trunk sections</small>
            </article>
            <article className="spatial-kpi-card">
              <span>Mean Reported Height</span>
              <strong>{stats?.height_m.mean != null ? `${stats.height_m.mean} m` : "Unavailable"}</strong>
              <small>{stats?.height_m.min != null ? `May include lower bounds · range ${stats.height_m.min}–${stats.height_m.max} m` : "Full-res E57 cache"}</small>
            </article>
            <article className="spatial-kpi-card">
              <span>Mean Reported Trunk Section</span>
              <strong>{stats?.trunk_diameter_m.mean != null ? `${stats.trunk_diameter_m.mean} m` : "Unavailable"}</strong>
              <small>{stats?.trunk_diameter_m.min != null ? `Not verified DBH · range ${stats.trunk_diameter_m.min}–${stats.trunk_diameter_m.max} m` : "Horizontal circle fit"}</small>
            </article>
            <article className="spatial-kpi-card">
              <span>Demo Age Approximation</span>
              <strong>{stats?.demo_age_years.mean != null ? `≈ ${stats.demo_age_years.mean} yrs` : "Unavailable"}</strong>
              <small>{summary.demo_age_available_count} trees · Alam &amp; Siddiqi (2012)</small>
            </article>
          </section>

          {/* Interactive Panorama / Point Cloud Workbench + Trees Inspector */}
          <section className="spatial-workbench" aria-label="Interactive spatial intelligence viewer">
            <div className="spatial-stage-panel">
              <div className="spatial-stage-toolbar">
                <div className="spatial-view-tabs" role="tablist" aria-label="Viewer mode">
                  <button
                    type="button"
                    role="tab"
                    className="spatial-view-tab"
                    aria-pressed={viewMode === "panorama"}
                    onClick={() => setViewMode("panorama")}
                  >
                    <Eye size={14} style={{ marginRight: 6, verticalAlign: "text-bottom" }} />
                    360° Panorama ({scenes.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    className="spatial-view-tab"
                    aria-pressed={viewMode === "point_cloud"}
                    onClick={() => setViewMode("point_cloud")}
                  >
                    <Box size={14} style={{ marginRight: 6, verticalAlign: "text-bottom" }} />
                    3D Point Cloud ({summary.renderable_point_count.toLocaleString()} pts)
                  </button>
                </div>

                <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                  {pickedPoint
                    ? `Picked XYZ: ${pickedPoint.map((n) => n.toFixed(3)).join(", ")} m`
                    : selectedTree
                    ? `Selected: ${selectedTree.tree_id}`
                    : "Click any segmented tree in panorama or 3D cloud"}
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

            {/* Right Sidebar: Trees List, Biometrics, Provisional Species, Age Method, Measurement Tools */}
            <aside className="spatial-sidebar" aria-label="Segmented trees and measurements">
              <div className="panel" style={{ padding: "0.9rem 1rem" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                  <h2 style={{ margin: 0, fontSize: "1rem", display: "flex", alignItems: "center", gap: "0.45rem" }}>
                    <TreePine size={16} />
                    Segmented Trees ({activeTrees.length})
                  </h2>
                  {selectedTree && (
                    <Button size="sm" variant="ghost" onClick={() => setSelectedTreeId(null)}>
                      Clear
                    </Button>
                  )}
                </div>
                {mutationNotice && (
                  <p style={{ margin: "0.5rem 0 0", fontSize: "0.78rem", color: "var(--primary)" }} role="status">
                    {mutationNotice}
                  </p>
                )}
              </div>

              {activeTrees.length === 0 ? (
                <div className="panel" style={{ padding: "1rem" }}>
                  <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-muted)" }}>
                    {profileInfo?.matched
                      ? "No active trees in this dataset."
                      : "No predefined tree segments exist for this uploaded E57 fingerprint. Generic point cloud and cubemap panoramas remain inspectable."}
                  </p>
                </div>
              ) : (
                activeTrees.map((tree) => {
                  const selected = tree.tree_id === selectedTreeId;
                  const height = tree.measurements?.height;
                  const diameter = tree.measurements?.trunk_diameter;
                  const speciesName = tree.species?.scientific_name || tree.species?.name;
                  const speciesStatus = tree.species?.identification_status || tree.species?.status;
                  const estimate = tree.presentation_age;
                  const scientificAge =
                    tree.age?.value_years == null
                      ? `Unavailable · ${(tree.age?.reason || "No applicable model").replace(/^Unavailable\s*/i, "")}`
                      : `${tree.age.value_years} years (${(tree.age.status || "").replaceAll("_", " ")})`;
                  const section = diameter?.measurement_height_above_local_base_m;
                  const upSign = pointCloudManifest?.vertical_direction_sign ?? 1;
                  const correctedAxis = height?.vertical_direction_sign === upSign;
                  const manualBase =
                    measurementDraft.base_endpoint_m ??
                    (correctedAxis && height?.endpoint_methods?.base?.startsWith("operator") ? height.base_endpoint_m : undefined);
                  const manualTop =
                    measurementDraft.top_endpoint_m ??
                    (correctedAxis && height?.endpoint_methods?.top?.startsWith("operator") ? height.top_endpoint_m : undefined);

                  return (
                    <article
                      key={tree.tree_id}
                      className={`spatial-tree-card ${selected ? "spatial-tree-card--selected" : ""}`}
                    >
                      <button
                        type="button"
                        className="spatial-tree-select-btn"
                        aria-pressed={selected}
                        onClick={() => handleSelectTree(tree.tree_id, true)}
                      >
                        <span className="spatial-swatch" style={{ background: tree.display_color || "#ffbf51" }} />
                        <span>{tree.tree_id}</span>
                      </button>

                      <dl className="spatial-dl">
                        <dt>Species</dt>
                        <dd>
                          {speciesName
                            ? `${speciesName} (${(speciesStatus || "unverified").replaceAll("_", " ")})`
                            : "Unknown"}
                        </dd>

                        <dt>Height</dt>
                        <dd>
                          {height?.value_m == null || !correctedAxis
                            ? height?.observed_segment_vertical_span_m
                              ? `Unavailable · ${height.observed_segment_vertical_span_m} m observed segment span`
                              : "Unavailable"
                            : `${height.value_m} m (${(height.status || "").replaceAll("_", " ")})`}
                        </dd>

                        <dt>Trunk diameter</dt>
                        <dd>
                          {diameter?.value_m == null
                            ? "Unavailable"
                            : `${diameter.value_m} m${section == null ? "" : ` at ${section} m above base`} (${diameter.status})`}
                        </dd>

                        {estimate?.value_years != null ? (
                          <>
                            <dt>Demo age</dt>
                            <dd>≈ {estimate.value_years} years · unverified</dd>
                          </>
                        ) : (
                          <>
                            <dt>Age estimate</dt>
                            <dd>{scientificAge}</dd>
                          </>
                        )}
                      </dl>

                      {selected && (
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem", paddingTop: "0.5rem", borderTop: "1px solid var(--border)" }}>
                          <dl className="spatial-dl">
                            {estimate?.value_years != null && (
                              <>
                                <dt>Demo inputs</dt>
                                <dd>
                                  {[
                                    estimate.measurement_inputs?.height_lower_bound
                                      ? `${estimate.measurement_inputs.height_lower_bound.value_m} m height lower bound → ≈ ${Math.round(estimate.measurement_inputs.height_lower_bound.growth_years)} years`
                                      : null,
                                    estimate.measurement_inputs?.horizontal_trunk_diameter
                                      ? `${estimate.measurement_inputs.horizontal_trunk_diameter.value_cm} cm trunk section at ${estimate.measurement_inputs.horizontal_trunk_diameter.section_height_m} m → ≈ ${Math.round(estimate.measurement_inputs.horizontal_trunk_diameter.growth_years)} years`
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </dd>
                                <dt>Growth benchmark</dt>
                                <dd>
                                  <a href={estimate.source_url} target="_blank" rel="noreferrer">
                                    {estimate.source_label}
                                  </a>
                                </dd>
                                <dt>Demo method</dt>
                                <dd>
                                  Uses the longer growth time at {estimate.benchmark_height_m_per_year} m/yr height and{" "}
                                  {estimate.benchmark_diameter_cm_per_year} cm/yr diameter.
                                  {estimate.outside_reference_age_range ? " Extrapolated beyond the 11–16-year reference range." : ""}
                                </dd>
                                <dt>Scientific age</dt>
                                <dd>{scientificAge}</dd>
                              </>
                            )}
                            <dt>Scan stations</dt>
                            <dd>{tree.associated_scan_stations?.join(", ") || "Unknown"}</dd>
                            <dt>Full-res points</dt>
                            <dd>{tree.point_count.toLocaleString()}</dd>
                            <dt>Validation</dt>
                            <dd>{(tree.validation_status || "unverified").replaceAll("_", " ")}</dd>
                            <dt>Species evidence</dt>
                            <dd>{tree.species?.visual_evidence?.join("; ") || "No diagnostic evidence recorded"}</dd>
                          </dl>

                          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!canMutate || mutating}
                              onClick={() => void handleMeasureHeight(tree, false)}
                            >
                              Measure height
                            </Button>
                            {tree.membership && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleOpenTreeInPanorama(tree)}
                              >
                                Show in panorama
                              </Button>
                            )}
                          </div>

                          <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                            <select
                              aria-label={`Assign provisional species for ${tree.tree_id}`}
                              className="an-field-select"
                              style={{ height: "32px" }}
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
                            <Button
                              size="sm"
                              disabled={!canMutate || mutating}
                              onClick={() => void handleSaveSpecies(tree)}
                            >
                              Save species
                            </Button>
                          </div>

                          <details>
                            <summary style={{ cursor: "pointer", fontSize: "0.8rem", fontWeight: 600 }}>
                              <Ruler size={13} style={{ marginRight: 5, verticalAlign: "text-bottom" }} />
                              Full-resolution measurement tools
                            </summary>
                            <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", marginTop: "0.55rem" }}>
                              <div className="spatial-edit-grid">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={!canMutate || mutating}
                                  onClick={() => {
                                    setMeasurementPick("base_endpoint_m");
                                    setViewMode("point_cloud");
                                  }}
                                >
                                  Pick base
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={!canMutate || mutating}
                                  onClick={() => {
                                    setMeasurementPick("top_endpoint_m");
                                    setViewMode("point_cloud");
                                  }}
                                >
                                  Pick canopy
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={!canMutate || mutating || !manualBase || !manualTop}
                                  onClick={() => void handleMeasureHeight(tree, true)}
                                >
                                  Save endpoints
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={!canMutate || mutating || !height?.base_endpoint_m || !correctedAxis}
                                  onClick={() => {
                                    setMeasurementPick("elevation_m");
                                    setViewMode("point_cloud");
                                  }}
                                >
                                  Pick section
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={!canMutate || mutating || !height?.base_endpoint_m || !correctedAxis}
                                  onClick={() => void handleMeasureDiameter(tree, false)}
                                >
                                  Fit diameter
                                </Button>
                                {tree.membership && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={!canMutate || mutating || !height?.base_endpoint_m || !correctedAxis}
                                    onClick={() => void handleMeasureDiameter(tree, true)}
                                  >
                                    Find supported section
                                  </Button>
                                )}
                              </div>

                              <label style={{ fontSize: "0.75rem", display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                                Section elevation (m, signed up; blank uses 1.3 m above base)
                                <input
                                  type="number"
                                  step="0.01"
                                  className="an-field-input"
                                  style={{ height: "32px" }}
                                  value={sectionElevationInput}
                                  onChange={(e) => setSectionElevationInput(e.target.value)}
                                />
                              </label>

                              <label style={{ fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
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
                                  Diameter fit: {diameter.section_source_rows.length} scans,{" "}
                                  {Math.round(diameter.diagnostics.angular_coverage_deg)}° angular coverage,{" "}
                                  {(1000 * diameter.diagnostics.rms_residual_m).toFixed(1)} mm RMS residual.
                                </small>
                              ) : null}
                            </div>
                          </details>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </aside>
          </section>

          {/* Species Distribution, Scan Stations & Artifact Inventory */}
          <section className="spatial-details-grid" aria-label="Dataset analysis breakdown">
            <article className="panel">
              <div className="panel__header">
                <h2>Species distribution (provisional)</h2>
                <span>{summary.species_distribution.length} taxa</span>
              </div>
              {summary.species_distribution.length === 0 ? (
                <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>No species classifications available.</p>
              ) : (
                <dl className="spatial-dl" style={{ gridTemplateColumns: "1fr auto" }}>
                  {summary.species_distribution.map((row) => (
                    <div key={row.species} style={{ display: "contents" }}>
                      <dt>{row.species}</dt>
                      <dd>
                        <strong>{row.count}</strong> · {row.assignment_nature.replaceAll("_", " ")}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </article>

            <article className="panel">
              <div className="panel__header">
                <h2>
                  <Layers size={15} style={{ marginRight: 6, verticalAlign: "text-bottom" }} />
                  E57 scan stations &amp; artifacts
                </h2>
                <span>{summary.scan_positions?.length ?? 0} stations</span>
              </div>
              <div style={{ maxHeight: "220px", overflowY: "auto" }}>
                <dl className="spatial-dl" style={{ gridTemplateColumns: "1fr auto" }}>
                  {(summary.scan_positions ?? []).map((scan) => (
                    <div key={scan.scan_index} style={{ display: "contents" }}>
                      <dt>{scan.scan_name || `Scan ${scan.scan_index}`}</dt>
                      <dd>{scan.point_count.toLocaleString()} pts</dd>
                    </div>
                  ))}
                </dl>
              </div>
              {manifest?.dataset && (
                <p style={{ marginTop: "0.75rem", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  <strong>Python spatial dataset ID:</strong>{" "}
                  <code>{typeof manifest.dataset === "string" ? manifest.dataset : manifest.dataset.dataset_id ?? dataset.spatial_dataset_id ?? "—"}</code>
                </p>
              )}
              {summary.available_artifacts && summary.available_artifacts.length > 0 && (
                <p style={{ marginTop: "0.75rem", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  <strong>Manifests &amp; artifacts ({summary.available_artifacts.length}):</strong>{" "}
                  {summary.available_artifacts.join(", ")}
                </p>
              )}
            </article>
          </section>
        </>
      )}
    </div>
  );
}
