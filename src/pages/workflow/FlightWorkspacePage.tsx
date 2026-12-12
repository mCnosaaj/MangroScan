import { AlertTriangle, Check, Circle, FileImage, Gauge, Route } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { Polygon } from "geojson";
import { Link, useParams } from "react-router-dom";
import { operationsApi } from "../../api/operations";
import { Button } from "../../components/common/Button";
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { FlightChecklistPanel, type ChecklistSubmissionPayload } from "../../components/flights/FlightChecklistPanel";
import { FlightPlanEditor } from "../../components/flights/FlightPlanEditor";
import { FlightRouteMap } from "../../components/maps/DomainMaps";
import { useAuth } from "../../context/AuthContext";
import { workflowService, type FlightWorkspace } from "../../services/workflowService";

const value = (record: Record<string, unknown>, key: string) => String(record[key] ?? "—");
const PIPELINE = ["Draft", "Submitted", "Approved", "Downloaded", "Pre-flight", "In flight", "Completed", "Media", "Processed", "Results"];

export function FlightWorkspacePage() {
  const { profile } = useAuth();
  const { missionId = "", flightSessionId = "" } = useParams();
  const [state, setState] = useState<{ data?: FlightWorkspace; error?: string }>({});
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState(false);
  const [mapVersion, setMapVersion] = useState(0);
  const [showAbort, setShowAbort] = useState(false);
  const [abortReason, setAbortReason] = useState("");
  const load = useCallback(() => workflowService.flight(flightSessionId, profile?.permissions ?? [])
    .then((data) => setState({ data }))
    .catch((error: unknown) => setState({ error: error instanceof Error ? error.message : "Flight unavailable" })), [flightSessionId, profile?.permissions]);
  useEffect(() => { void load(); }, [load]);

  const data = state.data;
  const flight = data?.flight ?? {};
  const review = value(flight, "review_status");
  const status = value(flight, "status");
  const manual = flight.flight_mode === "manual";
  const latestPreflight = data?.checklists.filter((checklist) => checklist.checklist_type === "pre_flight").at(-1);
  const preFlightPassed = latestPreflight?.overall_status === "passed";
  const capturedFiles = (data?.media.length ?? 0) + (data?.sensor_data.length ?? 0);
  const stage = data?.processing_jobs.length ? 9
    : capturedFiles > 0 ? 7
      : status === "completed" ? 6
        : status === "flying" ? 5
          : status === "downloaded" ? 3
            : review === "approved" ? 2
              : review === "pending_approval" ? 1 : 0;

  const act = async (action: "start" | "complete" | "fail") => {
    if (!data) return;
    setBusy(action);
    setState((current) => ({ ...current, error: undefined }));
    try {
      if (action === "start") await operationsApi.startFlight(flightSessionId, new Date().toISOString());
      if (action === "complete") await operationsApi.completeFlight(flightSessionId, { ended_at: new Date().toISOString() });
      if (action === "fail") {
        await operationsApi.failFlight(flightSessionId, "aborted", abortReason.trim(), new Date().toISOString());
        setShowAbort(false);
        setAbortReason("");
      }
      await load();
      setMapVersion((current) => current + 1);
    } catch (error) {
      setState((current) => ({ ...current, error: error instanceof Error ? error.message : "Flight action failed." }));
    } finally {
      setBusy("");
    }
  };

  const submitChecklist = async (payload: ChecklistSubmissionPayload) => {
    if (!data) return;
    setBusy("checklist");
    setState((current) => ({ ...current, error: undefined }));
    try {
      await operationsApi.submitChecklist(flightSessionId, payload);
      await load();
    } catch (error) {
      setState((current) => ({ ...current, error: error instanceof Error ? error.message : "Checklist submission failed." }));
    } finally {
      setBusy("");
    }
  };

  return <div className="page flight-workspace-page">
    {missionId ? <Link className="captured-back-link" to={`/${profile?.role === "environmental_specialist" ? "environment" : profile?.role === "drone_operator" ? "operator" : "research"}/missions/${missionId}`}>Back to mission journey</Link> : null}
    <PageHeader
      eyebrow={data ? `${value(data.site, "name")} · ${value(data.mission, "code")}` : "Flight evidence"}
      title={data ? value(flight, "sortie_code") : "Flight workspace"}
      description={data ? `${value(flight, "objective")} · Pilot ${value(data.pilot, "name")}` : "Loading flight-linked operational evidence."}
      actions={data ? <>{profile?.permissions.includes("flights.update") && status === "planned" && !editing ? <Button variant="outline" onClick={() => setEditing(true)}>Edit flight</Button> : null}{profile?.permissions.includes("flights.start") && status === "planned" && preFlightPassed && !editing ? <Button disabled={Boolean(busy)} loading={busy === "start"} onClick={() => void act("start")}>Start flight</Button> : null}{profile?.permissions.includes("flights.complete") && status === "flying" ? <><Button disabled={Boolean(busy)} loading={busy === "complete"} onClick={() => void act("complete")}>Complete flight</Button><Button disabled={Boolean(busy)} variant="danger" onClick={() => setShowAbort(true)}>Abort flight</Button></> : null}</> : undefined}
    />
    {state.error ? <section className="enterprise-error"><div><strong>Flight workspace could not be loaded</strong><p>{state.error}</p></div></section> : null}
    {!data && !state.error ? <LoadingState label="Loading flight evidence" rows={6}/> : null}
    {data ? <>
      {editing && status === "planned" && <FlightPlanEditor
        flight={flight} coverage={data.mission.planned_coverage as Polygon | undefined} waypoints={data.waypoints}
        onCancel={() => setEditing(false)} onSave={async (plan) => {
          await operationsApi.updateFlight(flightSessionId, plan);
          await load();
          setEditing(false);
          setMapVersion((current) => current + 1);
        }} />}
      <nav aria-label="Flight lifecycle" className="journey-stage-rail journey-stage-rail--flight"><ol>{PIPELINE.map((label, index) => <li className={`${index <= stage ? "complete" : ""}${index === stage ? " current" : ""}`} key={label}><span className="journey-stage-rail__marker">{index <= stage ? <Check aria-hidden="true" size={12}/> : <Circle aria-hidden="true" size={9}/>}</span><span><strong>{label}</strong><small>{index < stage ? "Recorded" : index === stage ? "Current" : "Pending"}</small></span></li>)}</ol></nav>

      <section className="flight-observation-deck">
        <div className="mission-observation-map"><div className="mission-observation-map__heading"><div><h2>{manual ? "Coverage and capture locations" : "Planned route and capture locations"}</h2></div><span>{manual ? "Manual flight" : `${data.waypoints.length} planned waypoints`}</span></div><FlightRouteMap key={mapVersion} flightId={flightSessionId}/></div>
        <aside className="mission-readings-rail flight-readings-rail">
          <article className="panel mission-reading-card"><div className="mission-reading-card__heading"><span>Flight state</span><Gauge aria-hidden="true" size={16}/></div><div className="flight-status-pair"><div><span>Lifecycle</span><StatusBadge status={status}/></div><div><span>Review</span><StatusBadge status={review}/></div></div><dl><div><dt>Pilot</dt><dd>{value(data.pilot, "name")}</dd></div><div><dt>Pre-flight</dt><dd>{preFlightPassed ? "Passed" : "Pending"}</dd></div></dl></article>
          <article className="panel mission-reading-card"><div className="mission-reading-card__heading"><span>Evidence index</span><Route aria-hidden="true" size={16}/></div><dl><div><dt>Waypoints</dt><dd>{data.waypoints.length}</dd></div><div><dt>Captured files</dt><dd>{capturedFiles}</dd></div><div><dt>Processing jobs</dt><dd>{data.processing_jobs.length}</dd></div><div><dt>Checklists</dt><dd>{data.checklists.length}</dd></div></dl></article>
          {!preFlightPassed && status === "planned" ? <article className="panel mission-reading-card mission-reading-card--exceptions"><div className="mission-reading-card__heading"><span>Readiness exception</span><AlertTriangle aria-hidden="true" size={16}/></div><div className="mission-exception-list"><div><strong>Pre-flight checklist {String(latestPreflight?.overall_status ?? "pending")}</strong><p>Submit a passed pre-flight checklist before starting the flight.</p></div></div></article> : <article className="panel mission-reading-card"><div className="mission-reading-card__heading"><span>Captured evidence</span><FileImage aria-hidden="true" size={16}/></div><strong className="flight-evidence-total">{capturedFiles}</strong><p className="flight-evidence-copy">mission-linked media and sensor records</p></article>}
        </aside>
      </section>

      <FlightChecklistPanel
        busy={busy === "checklist"}
        canSubmit={Boolean(profile?.permissions.includes("checklists.submit"))}
        checklists={data.checklists}
        flightStatus={status}
        onSubmitChecklist={submitChecklist}
      />

      <section className="flight-evidence-grid" aria-label="Flight-linked record counts">
        {["checklists", "media", "sensor_data", "processing_jobs"].map((key) => <article className="panel" key={key}><span className="section-kicker">{key.replaceAll("_", " ")}</span><strong>{(data[key as keyof FlightWorkspace] as unknown[] | undefined)?.length ?? 0}</strong><p>records linked to this flight</p></article>)}
      </section>
      {data.sensor_data.length > 0 && (
        <section className="panel" aria-label="Flight LiDAR and sensor datasets" style={{ marginTop: "var(--space-4)" }}>
          <div className="panel__header">
            <div><h2>LiDAR &amp; E57 Spatial Datasets</h2></div>
            <span>{data.sensor_data.length} datasets</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {data.sensor_data.map((ds) => {
              const id = String(ds.sensor_dataset_id ?? "");
              const fileName = String(ds.file_name ?? id);
              const dsStatus = String(ds.processing_status ?? "uploaded");
              const dsPrefix = profile?.role === "drone_operator" ? "operator" : profile?.role === "environmental_specialist" ? "environment" : "research";
              return (
                <Link key={id} className="button button--outline button--sm" to={`/${dsPrefix}/spatial-datasets/${id}`}>
                  {fileName} ({dsStatus})
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </> : null}
    <Modal open={showAbort} title="Abort flight" onClose={() => { if (!busy) { setShowAbort(false); setAbortReason(""); } }}>
      <form onSubmit={(event) => { event.preventDefault(); if (abortReason.trim() && !busy) void act("fail"); }}>
        <label className="field"><span>Reason for aborting</span><textarea required maxLength={5000} rows={4} value={abortReason} onChange={(event) => setAbortReason(event.target.value)} /></label>
        {state.error && <p className="app-field__error" role="alert">{state.error}</p>}
        <div className="journey-footer">
          <Button variant="ghost" type="button" disabled={Boolean(busy)} onClick={() => { setShowAbort(false); setAbortReason(""); }}>Cancel</Button>
          <Button variant="danger" type="submit" disabled={!abortReason.trim()} loading={busy === "fail"}>Confirm abort</Button>
        </div>
      </form>
    </Modal>
  </div>;
}
