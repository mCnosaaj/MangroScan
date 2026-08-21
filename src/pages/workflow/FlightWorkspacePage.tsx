import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { FlightRouteMap } from "../../components/maps/DomainMaps";
import { workflowService, type FlightWorkspace } from "../../services/workflowService";
import { operationsApi } from "../../api/operations";
import { useAuth } from "../../context/AuthContext";

const value = (record: Record<string, unknown>, key: string) => String(record[key] ?? "—");
const PIPELINE = ["Draft", "Submitted", "Approved", "Downloaded", "Pre-flight complete", "In flight", "Completed", "Media ready", "Processed", "Results ready"];

export function FlightWorkspacePage() {
  const { profile } = useAuth();
  const { flightSessionId = "" } = useParams();
  const [state, setState] = useState<{ data?: FlightWorkspace; error?: string }>({});
  const [busy, setBusy] = useState("");
  const [checks, setChecks] = useState({battery_ok:false,weather_ok:false,gps_ok:false,camera_ok:false,lidar_depth_ok:false,storage_ok:false});
  const load = useCallback(() => workflowService.flight(flightSessionId)
    .then((data) => setState({ data }))
    .catch((error: unknown) => setState({ error: error instanceof Error ? error.message : "Flight unavailable" })), [flightSessionId]);
  useEffect(() => { void load(); }, [load]);

  const data = state.data;
  const flight = data?.flight ?? {};
  const review = value(flight, "review_status");
  const status = value(flight, "status");
  const preFlightPassed = data?.checklists.some((checklist) =>
    value(checklist, "checklist_type") === "pre_flight" && value(checklist, "overall_status") === "passed") ?? false;
  const stage = data?.processing_jobs.length ? 9
    : (data?.media.length ?? 0) + (data?.sensor_data.length ?? 0) > 0 ? 7
      : status === "completed" ? 6
        : status === "in_progress" ? 5
          : status === "downloaded" ? 3
            : review === "approved" ? 2
              : review === "pending_approval" ? 1 : 0;
  const act = async (action:"checklist"|"start"|"complete"|"fail"|"edit") => {
    if (!data) return;
    setBusy(action); setState((current)=>({...current,error:undefined}));
    try {
      if(action==="checklist")await operationsApi.submitChecklist(flightSessionId,{checklist_type:"pre_flight",...checks,overall_status:Object.values(checks).every(Boolean)?"passed":"failed",remarks:"Submitted from the web flight workspace."});
      if(action==="start")await operationsApi.startFlight(flightSessionId,new Date().toISOString());
      if(action==="complete")await operationsApi.completeFlight(flightSessionId,{ended_at:new Date().toISOString()});
      if(action==="fail")await operationsApi.failFlight(flightSessionId,"aborted",window.prompt("Reason for aborting this flight")||"Flight aborted by operator.",new Date().toISOString());
      if(action==="edit"){const current=data.flight;await operationsApi.updateFlight(flightSessionId,{drone_id:String(current.drone_id),pilot_user_id:String(current.pilot_user_id),flight_code:String(current.flight_code),planned_altitude_meters:Number(current.planned_altitude_meters??0)||undefined,notes:window.prompt("Flight notes",String(current.notes??""))??String(current.notes??"")});}
      await load();
    }catch(error){setState((current)=>({...current,error:error instanceof Error?error.message:"Flight action failed."}));}
    finally{setBusy("");}
  };

  return <div className="page flight-workspace-page">
    <PageHeader
      eyebrow={`${value(data?.site ?? {}, "name")} · ${value(data?.mission ?? {}, "code")}`}
      title={value(flight, "sortie_code")}
      description={`${value(flight, "objective")} · Pilot ${value(data?.pilot ?? {}, "name")} · Approval ${review}`}
      actions={<>{profile?.permissions.includes("flights.update")&&status==="planned"?<Button loading={busy==="edit"} variant="outline" onClick={()=>void act("edit")}>Edit flight</Button>:null}{profile?.permissions.includes("flights.start")&&status==="planned"&&preFlightPassed?<Button loading={busy==="start"} onClick={()=>void act("start")}>Start flight</Button>:null}{profile?.permissions.includes("flights.complete")&&status==="flying"?<><Button loading={busy==="complete"} onClick={()=>void act("complete")}>Complete flight</Button><Button loading={busy==="fail"} variant="danger" onClick={()=>void act("fail")}>Abort flight</Button></>:null}</>}
    />
    {state.error && <section className="enterprise-error"><div><strong>Flight workspace could not be loaded</strong><p>{state.error}</p></div></section>}
    <FlightRouteMap flightId={flightSessionId}/>

    <section className="panel">
      <div className="panel__header"><h3>Operational pipeline</h3></div>
      <div className="status-pipeline status-pipeline--flight">
        {PIPELINE.map((label, index) => <div className={index <= stage ? "complete" : ""} key={label}><i/><span>{label}</span></div>)}
      </div>
    </section>
    {profile?.permissions.includes("checklists.submit")&&status==="planned"&&!preFlightPassed?<section className="panel"><div className="panel__header"><h3>Pre-flight checklist</h3></div><div className="checklist-list">{Object.keys(checks).map((key)=><label key={key}><input checked={checks[key as keyof typeof checks]} type="checkbox" onChange={(event)=>setChecks((current)=>({...current,[key]:event.target.checked}))}/><span>{key.replaceAll("_"," ")}</span></label>)}</div><Button loading={busy==="checklist"} onClick={()=>void act("checklist")}>Submit checklist</Button></section>:null}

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
