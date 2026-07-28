import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { FlightRouteMap } from "../../components/maps/DomainMaps";
import { workflowService, type FlightWorkspace } from "../../services/workflowService";

const value = (record: Record<string, unknown>, key: string) => String(record[key] ?? "—");
const PIPELINE = ["Planned", "Pre-flight complete", "In flight", "Data uploaded", "Submitted for review", "Approved", "Processing", "Results ready"];

export function FlightWorkspacePage() {
  const { flightSessionId = "" } = useParams();
  const [state, setState] = useState<{ data?: FlightWorkspace; error?: string }>({});
  const load = useCallback(() => workflowService.flight(flightSessionId)
    .then((data) => setState({ data }))
    .catch((error: unknown) => setState({ error: error instanceof Error ? error.message : "Flight unavailable" })), [flightSessionId]);
  useEffect(() => { void load(); }, [load]);

  const data = state.data;
  const flight = data?.flight ?? {};
  const review = value(flight, "review_status");
  const stage = data?.processing_jobs.length ? 7
    : review === "approved_for_processing" ? 5
      : review === "pending_review" ? 4
        : (data?.media.length ?? 0) + (data?.sensor_data.length ?? 0) > 0 ? 3 : 1;

  return <div className="page flight-workspace-page">
    <PageHeader
      eyebrow={`${value(data?.site ?? {}, "name")} · ${value(data?.mission ?? {}, "code")}`}
      title={value(flight, "sortie_code")}
      description={`Pilot ${value(data?.pilot ?? {}, "name")} · Review ${review}`}
      actions={review === "not_submitted" ? <Button onClick={() => void workflowService.submitFlight(flightSessionId).then(load)}>Submit for review</Button> : undefined}
    />
    {state.error && <section className="enterprise-error"><div><strong>Flight workspace could not be loaded</strong><p>{state.error}</p></div></section>}
    <FlightRouteMap flightId={flightSessionId}/>

    <section className="panel">
      <div className="panel__header"><h3>Operational pipeline</h3></div>
      <div className="status-pipeline status-pipeline--flight">
        {PIPELINE.map((label, index) => <div className={index <= stage ? "complete" : ""} key={label}><i/><span>{label}</span></div>)}
      </div>
    </section>

    <section className="dataset-stats">
      <div className="panel"><small>Flight status</small><strong>{value(flight, "status")}</strong></div>
      <div className="panel"><small>Review</small><strong>{review}</strong></div>
      <div className="panel"><small>Waypoints</small><strong>{data?.waypoints.length ?? 0}</strong></div>
      <div className="panel"><small>Captured files</small><strong>{(data?.media.length ?? 0) + (data?.sensor_data.length ?? 0)}</strong></div>
      <div className="panel"><small>Processing jobs</small><strong>{data?.processing_jobs.length ?? 0}</strong></div>
    </section>

    <section className="flight-evidence-grid">
      {["checklists", "environment", "battery_usage", "media", "sensor_data", "processing_jobs"].map((key) =>
        <article className="panel" key={key}><span className="section-kicker">{key.replaceAll("_", " ")}</span>
          <strong>{(data?.[key as keyof FlightWorkspace] as unknown[] | undefined)?.length ?? 0}</strong><p>records linked to this flight</p>
        </article>)}
    </section>
  </div>;
}
