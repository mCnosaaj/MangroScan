import { AlertTriangle, Box, Check, Circle, Compass, RefreshCw, Upload, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { mediaApi, type SensorDatasetDetailResource } from "../../api/media";
import { operationsApi } from "../../api/operations";
import { spatialApi } from "../../api/spatial";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { RichTextEditor } from "../../components/common/RichTextEditor";
import { StartUploadModal } from "../../components/captured/StartUploadModal";
import { MissionCoverageMap } from "../../components/maps/DomainMaps";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { workflowService, type MissionWorkspace } from "../../services/workflowService";
import { researcherMediaService } from "../../services/researcherMediaService";
import { formatDateTime } from "../../utils/date";
import { formatImageBytes } from "../../utils/imageUpload";

const value = (record: Record<string, unknown>, key: string) => String(record[key] ?? "—");
const JOURNEY_STAGES = ["Site", "Mission", "Flight", "Capture", "Processing", "Results", "Validation"];

function resolveGpsCoordinates(site: Record<string, unknown>, flights: Record<string, unknown>[]): string {
  const point = (site.center_point ?? flights[0]?.takeoff_location) as { type?: string; coordinates?: unknown } | undefined;
  if (point?.type === "Point" && Array.isArray(point.coordinates) && point.coordinates.length >= 2) {
    const lng = Number(point.coordinates[0]);
    const lat = Number(point.coordinates[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    }
  }
  return "Not recorded";
}

function workflowErrorMessage(error: unknown, fallback: string, isOperatorPath = false): string {
  const raw = error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error && typeof error.message === "string"
      ? error.message
      : fallback;
  if (isOperatorPath && (/403|404|unavailable|not authorized/i.test(raw) || raw === fallback)) {
    return "You are not authorized to view this mission.";
  }
  const separator = raw.indexOf(":");
  if (separator < 1) return raw;
  const code = raw.slice(0, separator).trim();
  const message = raw.slice(separator + 1).trim();
  return `${message || fallback} (${code})`;
}

export function MissionWorkspacePage() {
  const navigate = useNavigate();
  const { showToast } = useApp();
  const { profile } = useAuth();
  const params = useParams();
  const location = useLocation();
  const missionId = params.missionId ?? params.id ?? "";
  const [state, setState] = useState<{ data?: MissionWorkspace; loadError?: string }>({});
  const [actionError, setActionError] = useState<{ title: string; message: string }>();
  const [busy, setBusy] = useState("");
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectionNotes, setRejectionNotes] = useState("");
  const [imageUploadOpen, setImageUploadOpen] = useState(false);
  const [sensorUploadOpen, setSensorUploadOpen] = useState(false);
  const [sensorDatasets, setSensorDatasets] = useState<SensorDatasetDetailResource[]>([]);
  const [retryingDatasetId, setRetryingDatasetId] = useState<string | null>(null);
  const [captureRevision, setCaptureRevision] = useState(0);

  const loadSensorDatasets = useCallback(() => {
    if (!missionId || !profile?.permissions.includes("media.read")) {
      setSensorDatasets([]);
      return Promise.resolve();
    }
    return mediaApi.listMissionSensorDatasets(missionId)
      .then(setSensorDatasets)
      .catch(() => undefined);
  }, [missionId, profile?.permissions]);

  const load = useCallback(() => workflowService.mission(missionId, profile?.permissions ?? [])
    .then((data) => {
      setState({ data });
      return loadSensorDatasets();
    })
    .catch((error: unknown) => setState({
      loadError: workflowErrorMessage(error, "Mission unavailable", location.pathname.startsWith("/operator")),
    })), [missionId, profile?.permissions, location.pathname, loadSensorDatasets]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const hasActiveSpatial = sensorDatasets.some((ds) => {
      const status = ds.processing_status ?? "uploaded";
      return status !== "ready" && status !== "completed" && status !== "failed";
    });
    if (!hasActiveSpatial) return;
    const timer = globalThis.setInterval(() => {
      void loadSensorDatasets();
    }, 3000);
    return () => globalThis.clearInterval(timer);
  }, [sensorDatasets, loadSensorDatasets]);

  const data = state.data;
  const mission = data?.mission ?? {};
  const site = data?.site ?? {};
  const covered = Number(mission.coverage_completed_ha ?? 0);
  const target = Number(mission.coverage_target_ha ?? 0);
  const coverage = target ? Math.min(100, Math.round(covered / target * 100)) : 0;
  const rawStatus = value(mission, "status");
  const missionApproved = Boolean(mission.approved_by) || rawStatus === "approved";
  const missionStatus = (rawStatus === "planned" && Boolean(mission.approved_by)) || rawStatus === "approved" ? "approved" : rawStatus;
  const images = data?.media.filter((item) => item.file_type === "image") ?? [];
  const videos = data?.media.filter((item) => item.file_type !== "image") ?? [];
  const researcherMission = location.pathname.startsWith("/research/missions/");
  const canUploadMedia = Boolean(profile?.permissions.includes("media.upload"));
  const canUploadImages = researcherMission && canUploadMedia;
  const displayMissionStatus = researcherMission && missionStatus === "planned" ? "pending" : missionStatus;
  const allFlightsCompleted = Boolean(data?.flights.length)
    && data!.flights.every((flight) => value(flight, "status") === "completed");
  const captured = data?.flights.some((flight) => value(flight, "status") === "completed") ?? false;
  const stageComplete = [
    Boolean(data?.site),
    Boolean(data?.mission),
    Boolean(data?.flights.length),
    captured,
    Boolean(data?.processing_jobs.length),
    Boolean(data?.result_counts.trees),
    Boolean(data?.result_counts.validated),
  ];
  const currentStage = Math.max(0, stageComplete.lastIndexOf(true));
  const analyticsPrefix = location.pathname.startsWith("/environment") ? "environment" : location.pathname.startsWith("/operator") ? "operator" : "research";
  const exceptions = useMemo(() => {
    if (!data) return [];
    const items: Array<{ title: string; detail: string }> = [];
    if (missionStatus === "planned" && !missionApproved) items.push({ title: "Approval pending", detail: "The mission cannot begin until an authorized decision is recorded." });
    if (!data.flights.length) items.push({ title: "No flight plan", detail: "Add a planned sortie to establish field evidence." });
    if (target > 0 && coverage < 100) items.push({ title: "Coverage remaining", detail: `${Math.max(0, target - covered).toFixed(1)} ha remains against the mission target.` });
    const unvalidated = Math.max(0, (data.result_counts.trees ?? 0) - (data.result_counts.validated ?? 0));
    if (unvalidated) items.push({ title: "Validation queue", detail: `${unvalidated} tree result${unvalidated === 1 ? "" : "s"} still require validation.` });
    return items;
  }, [coverage, covered, data, missionApproved, missionStatus, target]);

  const runMissionAction = async (action: "approve" | "reject" | "start" | "complete", notes?: string) => {
    setBusy(action);
    setActionError(undefined);
    try {
      if (action === "approve") {
        await operationsApi.approveMission(missionId, "approved");
        showToast("Mission approval recorded.");
      }
      if (action === "reject") {
        await operationsApi.approveMission(missionId, "rejected", notes || undefined);
        showToast("Mission rejection recorded.");
      }
      if (action === "start") {
        await operationsApi.startMission(missionId, new Date().toISOString());
        showToast("Mission started.");
      }
      if (action === "complete") {
        await operationsApi.completeMission(missionId, new Date().toISOString());
        showToast("Mission completed.");
      }
      await load();
    } catch (error) {
      setActionError({ title: "Mission action failed", message: workflowErrorMessage(error, "Mission action failed") });
    } finally {
      setBusy("");
      setRejectModalOpen(false);
    }
  };

  const refreshCapturedImages = () => {
    setCaptureRevision((revision) => revision + 1);
    void researcherMediaService.invalidate();
    void load();
  };

  const retrySpatialDataset = async (sensorDatasetId: string) => {
    setRetryingDatasetId(sensorDatasetId);
    try {
      await spatialApi.processDataset(sensorDatasetId, { force: false });
      showToast("Spatial processing queued.");
      await loadSensorDatasets();
    } catch (error) {
      showToast(workflowErrorMessage(error, "Could not start spatial processing"), "error");
    } finally {
      setRetryingDatasetId(null);
    }
  };

  return <div className="page mission-workspace-page">
    <PageHeader
      eyebrow={data ? `${value(site, "name")} · ${value(mission, "mission_code")}` : "Mission journey"}
      title={data ? value(mission, "title") : "Mission workspace"}
      description={data ? value(mission, "objective") : "Loading mission-linked field and analysis evidence."}
      actions={data ? <>
        <StatusBadge status={displayMissionStatus} />
        {canUploadImages && <Button icon={<Upload size={16} />} onClick={() => setImageUploadOpen(true)}>Upload images</Button>}
        {canUploadMedia && <Button icon={<Box size={16} />} variant="outline" onClick={() => setSensorUploadOpen(true)}>Upload E57 / Dataset</Button>}
        {profile?.permissions.includes("missions.approve") && missionStatus === "planned" && !missionApproved ? <><Button loading={busy === "approve"} onClick={() => void runMissionAction("approve")}>Approve</Button><Button loading={busy === "reject"} variant="danger" onClick={() => setRejectModalOpen(true)}>Reject</Button></> : null}
        {profile?.permissions.includes("missions.update") && (missionStatus === "approved" || (missionStatus === "planned" && missionApproved)) ? <Button loading={busy === "start"} onClick={() => void runMissionAction("start")}>Start mission</Button> : null}
        {profile?.permissions.includes("missions.complete") && missionStatus === "in_progress" && allFlightsCompleted ? <Button loading={busy === "complete"} onClick={() => void runMissionAction("complete")}>Complete mission</Button> : null}
        {profile?.permissions.includes("results.read") ? <>
          <Button
            variant="outline"
            onClick={() => {
              const isApprovedOrCompleted = missionApproved || missionStatus === "approved" || missionStatus === "completed";
              if (!isApprovedOrCompleted) {
                showToast(`Cannot view analytics: Mission is "${missionStatus.replaceAll("_", " ")}". Results require an approved or completed mission.`, "error");
                return;
              }
              navigate(`/${analyticsPrefix}/missions/${missionId}/analytics`);
            }}
          >
            View analytics
          </Button>
          {analyticsPrefix !== "operator" ? (
            <Button
              variant="primary"
              onClick={() => {
                const isApprovedOrCompleted = missionApproved || missionStatus === "approved" || missionStatus === "completed";
                if (!isApprovedOrCompleted) {
                  showToast(`Cannot explore AI results: Mission is "${missionStatus.replaceAll("_", " ")}". Results require an approved or completed mission.`, "error");
                  return;
                }
                navigate(`/${analyticsPrefix}/missions/${missionId}/results`);
              }}
            >
              Explore AI results
            </Button>
          ) : null}
        </> : null}
      </> : undefined}
    />
    {(location.state as { createdMissionCode?: string } | null)?.createdMissionCode ? <div className="enterprise-success" role="status">
      Mission {(location.state as { createdMissionCode: string }).createdMissionCode} was created and reloaded from the MangroScan API.
    </div> : null}
    {state.loadError ? <section className="enterprise-error"><div><strong>Mission workspace could not be loaded</strong><p>{state.loadError}</p></div></section> : null}
    {actionError ? <section className="enterprise-error" role="alert"><div><strong>{actionError.title}</strong><p>{actionError.message}</p></div></section> : null}
    {!data && !state.loadError ? <LoadingState label="Loading mission journey" rows={6} /> : null}
    {data ? <>
      {(mission.review_notes || mission.rejection_reason || mission.requested_changes) ? <section className="enterprise-error">
        <div><strong>Environmental Specialist feedback</strong><p>{value(mission, "requested_changes") !== "—" ? value(mission, "requested_changes") : value(mission, "rejection_reason") !== "—" ? value(mission, "rejection_reason") : value(mission, "review_notes")}</p></div>
      </section> : null}

      <nav aria-label="Mission journey" className="journey-stage-rail">
        <ol>{JOURNEY_STAGES.map((stage, index) => <li className={`${stageComplete[index] ? "complete" : ""}${index === currentStage ? " current" : ""}`} key={stage}>
          <span className="journey-stage-rail__marker">{stageComplete[index] ? <Check aria-hidden="true" size={12} /> : <Circle aria-hidden="true" size={9} />}</span>
          <span><strong>{stage}</strong><small>{index < currentStage ? "Recorded" : index === currentStage ? "Current evidence" : "Pending"}</small></span>
        </li>)}</ol>
      </nav>

      <section className="mission-observation-deck">
        <div className="mission-observation-map" key={`evidence-stage-${currentStage}`}>
          <div className="mission-observation-map__heading"><div><h2>Mission map · Field evidence footprint</h2></div><span>{data.flights.length} flight{data.flights.length === 1 ? "" : "s"} linked</span></div>
          <MissionCoverageMap key={captureRevision} missionId={missionId} />
        </div>
        <aside className="mission-readings-rail">
          <article className="panel mission-reading-card mission-reading-card--coverage">
            <div className="mission-reading-card__heading"><span>Coverage</span><StatusBadge status={displayMissionStatus} /></div>
            <strong>{coverage}%</strong>
            <div aria-label={`${coverage}% mission coverage`} className="dataset-progress"><span style={{ width: `${coverage}%` }} /></div>
            <dl><div><dt>Target</dt><dd>{target.toFixed(1)} ha</dd></div><div><dt>Recorded</dt><dd>{covered.toFixed(1)} ha</dd></div><div><dt>Planned start</dt><dd>{formatDateTime(value(mission, "planned_start_at"))}</dd></div></dl>
          </article>
          <article className="panel mission-reading-card">
            <div className="mission-reading-card__heading"><span>Evidence index</span><Compass aria-hidden="true" size={16} /></div>
            <dl>
              <div><dt>Flights</dt><dd>{data.flights.length}</dd></div>
              <div><dt>Uploaded images</dt><dd>{images.length}</dd></div>
              <div><dt>Tree results</dt><dd>{data.result_counts.trees ?? 0}</dd></div>
              <div><dt>Validated</dt><dd>{data.result_counts.validated ?? 0}</dd></div>
            </dl>
          </article>
          <article className="panel mission-reading-card mission-reading-card--exceptions">
            <div className="mission-reading-card__heading"><span>Exceptions</span><AlertTriangle aria-hidden="true" size={16} /></div>
            {exceptions.length ? <div className="mission-exception-list">{exceptions.slice(0, 3).map((item) => <div key={item.title}><strong>{item.title}</strong><p>{item.detail}</p></div>)}</div> : <div className="mission-all-clear"><Check aria-hidden="true" size={15} /><span>No active exceptions</span></div>}
          </article>
        </aside>
      </section>

      <section className="panel" aria-label="Mission record summary" style={{ marginBottom: "var(--space-4)" }}>
        <div className="panel__header">
          <div>
            <h2>Survey record details</h2>
          </div>
          <StatusBadge status={displayMissionStatus} />
        </div>
        <dl className="resource-summary-list" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px 20px" }}>
          <div><dt>Mission ID</dt><dd><code>{value(mission, "mission_id")}</code></dd></div>
          <div><dt>Mission name</dt><dd>{value(mission, "title")} ({value(mission, "mission_code")})</dd></div>
          <div><dt>Date and time</dt><dd>{formatDateTime(mission.planned_start_at as string | undefined)} — {formatDateTime(mission.planned_end_at as string | undefined)}</dd></div>
          <div><dt>Location</dt><dd>{[site.name, site.barangay, site.city_municipality, site.province].filter((part) => typeof part === "string" && part.trim() && part !== String(mission.site_id)).join(", ") || value(site, "name")}</dd></div>
          <div><dt>GPS coordinates</dt><dd>{resolveGpsCoordinates(site, data.flights)}</dd></div>
          <div><dt>Assigned operator</dt><dd>{data.team.filter((member) => ["pilot", "drone_operator"].includes(String(member.role ?? ""))).map((member) => String(member.name ?? member.user_name ?? member.user_id ?? "")).filter(Boolean).join(", ") || "Not assigned"}</dd></div>
          <div><dt>Status</dt><dd>{displayMissionStatus.replaceAll("_", " ")}</dd></div>
          <div><dt>Uploaded images</dt><dd>{images.length}</dd></div>
          <div><dt>Results</dt><dd>{data.result_counts.trees ?? 0} detected · {data.result_counts.validated ?? 0} validated</dd></div>
        </dl>
        {images.length > 0 && (
          <ul className="image-upload-results" aria-label="Uploaded images">
            {images.map((image) => (
              <li className="image-upload-results__item" key={value(image, "media_asset_id")}>
                <span className="image-upload-results__name">
                  {researcherMission
                    ? <Link to={`/research/captured-assets/${value(image, "media_asset_id")}`}>{value(image, "file_name")}</Link>
                    : value(image, "file_name")}
                  {image.capture_location == null && <small className="table-subtext">Location unavailable</small>}
                </span>
                <span className="image-upload-results__size">{formatImageBytes(Number(image.file_size_bytes ?? 0))}</span>
                <span><StatusBadge status="uploaded" /></span>
              </li>
            ))}
          </ul>
        )}
        {videos.length > 0 ? (
          <div style={{ marginTop: "14px", paddingTop: "12px", borderTop: "1px solid var(--border)" }}>
            <strong style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px" }}>Flight videos</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {videos.slice(0, 12).map((item) => (
                <Link
                  className="button button--outline button--sm"
                  key={value(item, "media_asset_id")}
                  to={`/missions/${missionId}/flights/${value(item, "flight_session_id")}`}
                >
                  {value(item, "file_name")} ({value(item, "flight_code")})
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section className="panel table-panel" aria-label="LiDAR and E57 spatial datasets" style={{ marginBottom: "var(--space-4)" }}>
        <div className="panel__header">
          <div>
            <h2>LiDAR &amp; E57 Spatial Datasets</h2>
            <small className="table-subtext">Upload terrestrial or aerial E57 scans to unlock panoramic, point-cloud, biometric, and ecological analysis.</small>
          </div>
          {canUploadMedia && (
            <Button size="sm" variant="outline" icon={<Upload size={14} />} onClick={() => setSensorUploadOpen(true)}>
              Upload E57 / Dataset
            </Button>
          )}
        </div>
        {sensorDatasets.length > 0 ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Dataset file</th>
                  <th>Flight</th>
                  <th>Profile</th>
                  <th>Processing status</th>
                  <th style={{ textAlign: "right" }}>Spatial workspace</th>
                </tr>
              </thead>
              <tbody>
                {sensorDatasets.map((item) => {
                  const status = item.processing_status ?? "uploaded";
                  const progress = Number(item.progress_percent ?? 0);
                  const stageLabel = item.processing_stage ? item.processing_stage.replaceAll("_", " ") : status;
                  return (
                    <tr key={item.sensor_dataset_id}>
                      <td data-label="Dataset file">
                        <strong>{item.file_name}</strong>
                        <small className="table-subtext">
                          {item.file_format} · {formatImageBytes(Number(item.file_size_bytes ?? 0))}
                        </small>
                      </td>
                      <td data-label="Flight">{item.flight_code ?? "—"}</td>
                      <td data-label="Profile">{item.processing_profile ?? (status === "ready" || status === "completed" ? "Generic E57 / No demo profile" : "Pending")}</td>
                      <td data-label="Processing status">
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <StatusBadge status={status} />
                          <small className="table-subtext">
                            {status === "failed" ? (item.processing_error || "Failed") : `${stageLabel} (${progress}%)`}
                          </small>
                        </div>
                      </td>
                      <td data-label="Spatial workspace" style={{ textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: "8px", alignItems: "center" }}>
                          {canUploadMedia && status === "failed" && (
                            <Button
                              size="sm"
                              variant="outline"
                              icon={<RefreshCw size={13} />}
                              loading={retryingDatasetId === item.sensor_dataset_id}
                              onClick={() => void retrySpatialDataset(item.sensor_dataset_id)}
                            >
                              Retry
                            </Button>
                          )}
                          <Link
                            className="button button--primary button--sm"
                            to={`/${analyticsPrefix}/spatial-datasets/${item.sensor_dataset_id}`}
                          >
                            {status === "ready" || status === "completed" ? "Open Spatial Viewer" : "View Status"}
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            compact
            title="No sensor or E57 datasets uploaded"
            description="Upload a .e57 terrestrial or aerial LiDAR scan from an active or completed flight session to process spatial intelligence."
          />
        )}
      </section>

      <section className="panel table-panel mission-flight-band" id="flight-evidence">
        <div className="panel__header"><div><h2>Recent mission flights</h2></div><span>{data.flights.length} total</span></div>
        <div className="table-scroll"><table><thead><tr><th>Flight / objective</th><th>Status</th><th>Planned start</th><th>Route</th><th>Lifecycle</th></tr></thead><tbody>
          {data.flights.map((flight) => <tr key={value(flight, "flight_session_id")}>
            <td data-label="Flight"><Link to={`/missions/${missionId}/flights/${value(flight, "flight_session_id")}`}><strong>{value(flight, "sortie_code")}</strong></Link><small className="table-subtext">{value(flight, "objective")}</small></td>
            <td data-label="Status"><StatusBadge status={value(flight, "review_status")} /><small className="table-subtext">{value(flight, "status").replaceAll("_", " ")}</small></td><td data-label="Planned start">{formatDateTime(value(flight, "planned_start"))}</td><td data-label="Route">{flight.planned_route ? "Spatial route saved" : "No planned route"}</td>
            <td data-label="Lifecycle"><Link to={`/missions/${missionId}/flights/${value(flight, "flight_session_id")}`}>Open flight workspace</Link></td>
          </tr>)}
          {!data.flights.length ? <tr><td colSpan={5}><EmptyState compact description="Add a planned sortie to begin operational flight evidence." title="No flights planned" /></td></tr> : null}
        </tbody></table></div>
      </section>

      <section className="mission-relationship-grid mission-support-grid">
        <article className="panel">
          <div className="panel__header"><div><h2>Mission team accountability</h2></div>{profile?.permissions.includes("mission_team.manage") ? <Link className="button button--outline button--sm" to={`/research/missions/${missionId}/team`}>Manage</Link> : <span className="status-badge status-badge--unknown">Read only</span>}</div>
          {data.team.length ? <div className="relationship-list">{data.team.map((member) => <div key={value(member, "user_id")}><Users aria-hidden="true" size={15} /><span><strong>{value(member, "name")}</strong><small>{value(member, "role").replaceAll("_", " ")}</small></span></div>)}</div> : <EmptyState compact description="Assign accountable mission members before field deployment." title="No team assigned" />}
        </article>
        <article className="panel">
          <div className="panel__header"><div><h2>Mission resource readiness</h2></div>{profile?.permissions.includes("mission_team.manage") ? <Link className="button button--outline button--sm" to={`/research/missions/${missionId}/resources`}>Manage</Link> : <span className="status-badge status-badge--unknown">Read only</span>}</div>
          <dl className="resource-summary-list"><div><dt>Drones</dt><dd>{data.resources.drones.map((item) => value(item, "name")).join(", ") || "None"}</dd></div><div><dt>Sensors</dt><dd>{data.resources.sensors.map((item) => value(item, "name")).join(", ") || "None"}</dd></div><div><dt>Batteries</dt><dd>{data.resources.batteries.map((item) => value(item, "asset_code")).join(", ") || "None"}</dd></div><div><dt>Monitoring plots</dt><dd>{data.plots.map((item) => value(item, "plot_code")).join(", ") || "Entire coverage"}</dd></div></dl>
        </article>
      </section>
    </> : null}

    {canUploadImages && (
      <StartUploadModal
        key={`img-${missionId}`}
        defaultMissionId={missionId}
        imagesOnly
        onClose={() => setImageUploadOpen(false)}
        onUploaded={refreshCapturedImages}
        open={imageUploadOpen}
      />
    )}

    {canUploadMedia && (
      <StartUploadModal
        key={`sensor-${missionId}`}
        defaultEntity="sensor_datasets"
        defaultMissionId={missionId}
        onClose={() => setSensorUploadOpen(false)}
        onUploaded={() => {
          void loadSensorDatasets();
        }}
        open={sensorUploadOpen}
      />
    )}

    <Modal onClose={() => setRejectModalOpen(false)} open={rejectModalOpen} title="Reject Mission">
      <form onSubmit={(event) => { event.preventDefault(); void runMissionAction("reject", rejectionNotes); }}>
        <div className="form-group">
          <label htmlFor="rejection-notes" style={{ display: "block", marginBottom: "8px" }}>Rejection notes</label>
          <RichTextEditor
            ariaLabel="Rejection notes"
            compact
            id="rejection-notes"
            maxLength={10_000}
            onChange={setRejectionNotes}
            placeholder="Operational reasons and required adjustments before resubmission…"
            value={rejectionNotes}
          />
        </div>
        <div className="modal-actions" style={{ marginTop: "14px" }}><Button onClick={() => setRejectModalOpen(false)} type="button" variant="outline">Cancel</Button><Button loading={busy === "reject"} type="submit" variant="danger">Confirm Rejection</Button></div>
      </form>
    </Modal>
  </div>;
}
