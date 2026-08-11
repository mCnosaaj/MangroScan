import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { AppFormField, AppTextarea } from "../../components/common/AppForm";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { MissionCoverageMap } from "../../components/maps/DomainMaps";
import { useApp } from "../../context/AppContext";
import { workflowService, type MissionWorkspace } from "../../services/workflowService";
import { operationalLifecycleService } from "../../services/operationalLifecycleService";
import { formatDateTime } from "../../utils/date";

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
  const params = useParams();
  const location = useLocation();
  const missionId = params.missionId ?? params.id ?? "";
  const [state, setState] = useState<{ data?: MissionWorkspace; loadError?: string }>({});
  const [actionError, setActionError] = useState<{ title: string; message: string }>();
  const [busy, setBusy] = useState("");
  const [objectiveFlight, setObjectiveFlight] = useState<Record<string, unknown> | null>(null);
  const [objectiveDraft, setObjectiveDraft] = useState("");
  const [objectiveError, setObjectiveError] = useState("");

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
  const missionRevision = Number(mission.revision ?? 1);

  const submitMission = async () => {
    const flightsMissingObjectives = (data?.flights ?? []).filter((flight) =>
      typeof flight.objective !== "string" || !flight.objective.trim());
    if (flightsMissingObjectives.length) {
      const sorties = flightsMissingObjectives.map((flight) => value(flight, "sortie_code")).join(", ");
      setActionError({
        title: "Mission cannot be submitted yet",
        message: `Add a flight objective for ${sorties}, then submit the mission again. (flight_objectives_missing)`,
      });
      document.getElementById("flight-evidence")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setBusy("mission");
    setActionError(undefined);
    try {
      await operationalLifecycleService.submitMission(missionId, missionRevision);
      showToast("Mission submitted for approval.");
      await load();
    } catch (error) {
      setActionError({
        title: "Mission could not be submitted",
        message: workflowErrorMessage(error, "Mission submission failed"),
      });
    } finally {
      setBusy("");
    }
  };

  const submitFlight = async (flight: Record<string, unknown>) => {
    const id = value(flight, "flight_session_id");
    setBusy(id);
    setActionError(undefined);
    try {
      await operationalLifecycleService.submitFlight(id, Number(flight.revision ?? 1));
      showToast("Flight submitted for approval.");
      await load();
    } catch (error) {
      setActionError({
        title: "Flight could not be submitted",
        message: workflowErrorMessage(error, "Flight submission failed"),
      });
    } finally {
      setBusy("");
    }
  };

  const openObjectiveEditor = (flight: Record<string, unknown>) => {
    const objective = value(flight, "objective");
    setObjectiveFlight(flight);
    setObjectiveDraft(objective === "—" ? "" : objective);
    setObjectiveError("");
  };

  const saveObjective = async () => {
    if (!objectiveFlight) return;
    if (!objectiveDraft.trim()) {
      setObjectiveError("Enter the scientific or operational purpose of this flight.");
      return;
    }
    const id = value(objectiveFlight, "flight_session_id");
    setBusy(id);
    setActionError(undefined);
    setObjectiveError("");
    try {
      await operationalLifecycleService.updateFlightObjective(id, objectiveDraft.trim());
      showToast("Flight objective updated.");
      setObjectiveFlight(null);
      await load();
    } catch (error) {
      setObjectiveError(workflowErrorMessage(error, "Objective update failed"));
    } finally {
      setBusy("");
    }
  };

  return <div className="page mission-workspace-page">
    <PageHeader
      eyebrow={`${value(site, "name")} · ${value(mission, "mission_code")}`}
      title={value(mission, "title")}
      description={value(mission, "objective")}
      actions={<>
        {["draft", "rejected", "changes_requested"].includes(missionStatus) ? <Button loading={busy === "mission"} onClick={() => void submitMission()}>Submit Mission for Approval</Button> : null}
        <Link className="button button--primary" to={`/research/missions/${missionId}/results`}>Explore AI results</Link>
      </>}
    />
    {(location.state as { createdMissionCode?: string } | null)?.createdMissionCode && <div className="enterprise-success" role="status">
      Mission {(location.state as { createdMissionCode: string }).createdMissionCode} was created and reloaded from Supabase with all assignments.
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
      <div className="table-scroll"><table><thead><tr><th>Flight / objective</th><th>Status</th><th>Approval</th><th>Planned start</th><th>Route</th><th>Actions</th></tr></thead><tbody>
        {data?.flights.map((flight) => <tr key={value(flight, "flight_session_id")}>
          <td><Link to={`/missions/${missionId}/flights/${value(flight, "flight_session_id")}`}><strong>{value(flight, "sortie_code")}</strong></Link><small className="table-subtext">{value(flight, "objective")}</small></td>
          <td><StatusBadge status={value(flight, "status")}/></td><td><StatusBadge status={value(flight, "review_status")}/><small className="table-subtext">{value(flight, "requested_changes") !== "—" ? value(flight, "requested_changes") : value(flight, "review_notes")}</small></td><td>{formatDateTime(value(flight, "planned_start"))}</td><td>{flight.planned_route ? "Spatial route saved" : "No planned route"}</td>
          <td><div className="section-actions">
            {["draft", "rejected", "changes_requested"].includes(value(flight, "review_status")) ? <Button disabled={busy === value(flight, "flight_session_id")} onClick={() => openObjectiveEditor(flight)} size="sm" variant="outline">Edit objective</Button> : null}
            {missionStatus === "approved" && ["draft", "rejected", "changes_requested"].includes(value(flight, "review_status")) ? <Button loading={busy === value(flight, "flight_session_id")} onClick={() => void submitFlight(flight)} size="sm">Submit flight</Button> : null}
          </div></td>
        </tr>)}
        {!data?.flights.length ? <tr><td colSpan={6}><div className="table-empty"><strong>No flights planned</strong><span>Add a planned sortie before submitting operational flight evidence.</span></div></td></tr> : null}
      </tbody></table></div>
    </section>

    <Modal
      description="Keep the objective concise, specific, and tied to the mission plan."
      footer={<>
        <Button
          disabled={Boolean(busy)}
          onClick={() => setObjectiveFlight(null)}
          variant="ghost"
        >
          Cancel
        </Button>
        <Button
          loading={Boolean(objectiveFlight && busy === value(objectiveFlight, "flight_session_id"))}
          onClick={() => void saveObjective()}
        >
          Save objective
        </Button>
      </>}
      onClose={() => { if (!busy) setObjectiveFlight(null); }}
      open={Boolean(objectiveFlight)}
      size="sm"
      title={objectiveFlight ? `Edit ${value(objectiveFlight, "sortie_code")} objective` : "Edit flight objective"}
    >
      <AppFormField
        error={objectiveError}
        helperText="Describe what this sortie must capture or verify."
        htmlFor="flight-objective"
        label="Flight objective"
      >
        <AppTextarea
          aria-invalid={Boolean(objectiveError)}
          autoFocus
          id="flight-objective"
          onChange={(event) => {
            setObjectiveDraft(event.target.value);
            if (objectiveError) setObjectiveError("");
          }}
          placeholder="Example: Capture RGB imagery over the eastern restoration plots."
          value={objectiveDraft}
        />
      </AppFormField>
    </Modal>
  </div>;
}
