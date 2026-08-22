import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { MissionCoverageMap } from "../../components/maps/DomainMaps";
import { useApp } from "../../context/AppContext";
import { workflowService, type MissionWorkspace } from "../../services/workflowService";
import { formatDateTime } from "../../utils/date";
import { operationsApi } from "../../api/operations";
import { useAuth } from "../../context/AuthContext";

const value = (record: Record<string, unknown>, key: string) => String(record[key] ?? "—");

function workflowErrorMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error && typeof error.message === "string"
      ? error.message
      : fallback;
  const separator = raw.indexOf(":");
  if (separator < 1) return raw;
  const code = raw.slice(0, separator).trim();
  const message = raw.slice(separator + 1).trim();
  return `${message || fallback} (${code})`;
}

export function MissionWorkspacePage() {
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

  const load = useCallback(() => workflowService.mission(missionId)
      .then((data) => setState({ data }))
      .catch((error: unknown) => setState({
        loadError: workflowErrorMessage(error, "Mission unavailable"),
      })), [missionId]);
  useEffect(() => { void load(); }, [load]);

  const data = state.data;
  const mission = data?.mission ?? {};
  const site = data?.site ?? {};
  const covered = Number(mission.coverage_completed_ha ?? 0);
  const target = Number(mission.coverage_target_ha ?? 0);
  const coverage = target ? Math.min(100, Math.round(covered / target * 100)) : 0;
  const missionStatus = value(mission, "status");
  const missionApproved = Boolean(mission.approved_by);
  const allFlightsCompleted = Boolean(data?.flights.length)
    && data!.flights.every((flight) => value(flight, "status") === "completed");

  const runMissionAction = async (action: "approve" | "reject" | "start" | "complete", notes?: string) => {
    setBusy(action);
    setActionError(undefined);
    try {
      if (action === "approve") {
        await operationsApi.approveMission(missionId, "approved");
        showToast("Mission submitted for approval.");
      }
      if (action === "reject") {
        await operationsApi.approveMission(missionId, "rejected", notes || undefined);
        showToast("Mission reject action completed.");
      }
      if (action === "start") {
        await operationsApi.startMission(missionId, new Date().toISOString());
        showToast("Mission start action completed.");
      }
      if (action === "complete") {
        await operationsApi.completeMission(missionId, new Date().toISOString());
        showToast("Mission complete action completed.");
      }
      await load();
    } catch (error) {
      setActionError({ title: "Mission action failed", message: workflowErrorMessage(error, "Mission action failed") });
    } finally {
      setBusy("");
      setRejectModalOpen(false);
    }
  };

  return <div className="page mission-workspace-page">
    <PageHeader
      eyebrow={`${value(site, "name")} · ${value(mission, "mission_code")}`}
      title={value(mission, "title")}
      description={value(mission, "objective")}
      actions={<>
        {profile?.permissions.includes("missions.approve") && missionStatus === "planned" && !missionApproved ? <><Button loading={busy === "approve"} onClick={() => void runMissionAction("approve")}>Approve</Button><Button loading={busy === "reject"} variant="danger" onClick={() => setRejectModalOpen(true)}>Reject</Button></> : null}
        {profile?.permissions.includes("missions.update") && missionStatus === "planned" && missionApproved ? <Button loading={busy === "start"} onClick={() => void runMissionAction("start")}>Start mission</Button> : null}
        {profile?.permissions.includes("missions.complete") && missionStatus === "in_progress" && allFlightsCompleted ? <Button loading={busy === "complete"} onClick={() => void runMissionAction("complete")}>Complete mission</Button> : null}
        <Link className="button button--primary" to={`/research/missions/${missionId}/results`}>Explore AI results</Link>
      </>}
    />
    {(location.state as { createdMissionCode?: string } | null)?.createdMissionCode && <div className="enterprise-success" role="status">
      Mission {(location.state as { createdMissionCode: string }).createdMissionCode} was created and reloaded from the MangroScan API.
    </div>}
    {state.loadError && <section className="enterprise-error"><div><strong>Mission workspace could not be loaded</strong><p>{state.loadError}</p></div></section>}
    {actionError && <section className="enterprise-error" role="alert"><div><strong>{actionError.title}</strong><p>{actionError.message}</p></div></section>}
    {(mission.review_notes || mission.rejection_reason || mission.requested_changes) ? <section className="enterprise-error">
      <div><strong>Environmental Specialist feedback</strong><p>{value(mission, "requested_changes") !== "—" ? value(mission, "requested_changes") : value(mission, "rejection_reason") !== "—" ? value(mission, "rejection_reason") : value(mission, "review_notes")}</p></div>
    </section> : null}

    <section className="mission-map-layout">
      <MissionCoverageMap missionId={missionId}/>
      <aside className="panel mission-map-summary">
        <span className="section-kicker">Mission coverage</span>
        <strong className="mission-coverage-number">{coverage}%</strong>
        <div className="dataset-progress"><span style={{ width: `${coverage}%` }}/></div>
        <dl>
          <div><dt>Target area</dt><dd>{target.toFixed(1)} ha</dd></div>
          <div><dt>Covered area</dt><dd>{covered.toFixed(1)} ha</dd></div>
          <div><dt>Flights</dt><dd>{data?.flights.length ?? 0}</dd></div>
          <div><dt>Processing jobs</dt><dd>{data?.processing_jobs.length ?? 0}</dd></div>
          <div><dt>Detected trees</dt><dd>{data?.result_counts.trees ?? 0}</dd></div>
          <div><dt>Validated trees</dt><dd>{data?.result_counts.validated ?? 0}</dd></div>
        </dl>
      </aside>
    </section>

    <section className="enterprise-metric-grid">
      <article className="enterprise-metric-card"><span>Status</span><StatusBadge status={value(mission, "status")}/></article>
      <article className="enterprise-metric-card"><span>Team</span><strong>{data?.team.length ?? 0}</strong><p>Assigned mission members</p></article>
      <article className="enterprise-metric-card"><span>Captured evidence</span><strong>{data?.flights.length ?? 0}</strong><p>Flight sessions in this mission</p></article>
      <article className="enterprise-metric-card"><span>AI result families</span><strong>4</strong><p>Detection, species, height, approximate age</p></article>
    </section>

    <section className="mission-relationship-grid">
      <article className="panel">
        <div className="panel__header"><h3>Accountable team</h3><Link to={`/research/missions/${missionId}/team`}>Manage</Link></div>
        <div className="relationship-list">{data?.team.map((member) => <div key={value(member, "user_id")}><span><strong>{value(member, "name")}</strong><small>{value(member, "role").replaceAll("_", " ")}</small></span></div>)}</div>
      </article>
      <article className="panel">
        <div className="panel__header"><h3>Mission resources</h3><Link to={`/research/missions/${missionId}/resources`}>Manage</Link></div>
        <dl className="resource-summary-list">
          <div><dt>Drones</dt><dd>{data?.resources.drones.map((item) => value(item, "name")).join(", ") || "None"}</dd></div>
          <div><dt>Sensors</dt><dd>{data?.resources.sensors.map((item) => value(item, "name")).join(", ") || "None"}</dd></div>
          <div><dt>Batteries</dt><dd>{data?.resources.batteries.map((item) => value(item, "asset_code")).join(", ") || "None"}</dd></div>
          <div><dt>Monitoring plots</dt><dd>{data?.plots.map((item) => value(item, "plot_code")).join(", ") || "Entire coverage"}</dd></div>
        </dl>
      </article>
    </section>

    <section className="panel">
      <div className="panel__header"><h3>Mission progress</h3></div>
      <div className="status-pipeline" aria-label="Mission progress">
        {["Planned", "Team assigned", "Flights captured", "Reviewed", "Processed", "Results ready"].map((stage, index) =>
          <div className={index <= (data?.processing_jobs.length ? 5 : data?.flights.length ? 2 : 1) ? "complete" : ""} key={stage}><i/><span>{stage}</span></div>)}
      </div>
    </section>

    <section className="panel table-panel" id="flight-evidence">
      <div className="panel__header"><h3>Flight evidence</h3></div>
      <div className="table-scroll"><table><thead><tr><th>Flight / objective</th><th>Status</th><th>Planned start</th><th>Route</th><th>Lifecycle</th></tr></thead><tbody>
        {data?.flights.map((flight) => <tr key={value(flight, "flight_session_id")}>
          <td><Link to={`/missions/${missionId}/flights/${value(flight, "flight_session_id")}`}><strong>{value(flight, "sortie_code")}</strong></Link><small className="table-subtext">{value(flight, "objective")}</small></td>
          <td><StatusBadge status={value(flight, "review_status")}/></td><td>{formatDateTime(value(flight, "planned_start"))}</td><td>{flight.planned_route ? "Spatial route saved" : "No planned route"}</td>
          <td><Link to={`/missions/${missionId}/flights/${value(flight, "flight_session_id")}`}>Open flight workspace</Link></td>
        </tr>)}
        {!data?.flights.length ? <tr><td colSpan={5}><div className="table-empty"><strong>No flights planned</strong><span>Add a planned sortie to begin operational flight evidence.</span></div></td></tr> : null}
      </tbody></table></div>
    </section>

    <Modal onClose={() => setRejectModalOpen(false)} open={rejectModalOpen} title="Reject Mission">
        <form onSubmit={(e) => { e.preventDefault(); void runMissionAction("reject", rejectionNotes); }}>
          <div className="form-group">
            <label htmlFor="rejection-notes">Rejection notes</label>
            <textarea
              id="rejection-notes"
              onChange={(e) => setRejectionNotes(e.target.value)}
              rows={4}
              value={rejectionNotes}
            />
          </div>
          <div className="modal-actions">
            <Button onClick={() => setRejectModalOpen(false)} type="button" variant="outline">Cancel</Button>
            <Button loading={busy === "reject"} type="submit" variant="danger">Confirm Rejection</Button>
          </div>
        </form>
      </Modal>
  </div>;
}
