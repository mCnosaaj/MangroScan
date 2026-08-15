import { CheckCircle2, Plus, XCircle } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { FlightSessionFormModal } from "../../components/flights/FlightSessionFormModal";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import type { Checklist } from "../../types";
import { label, Toolbar } from "./shared";

export function FlightSessionsPage() {
  const { flightSessions, checklists } = useApp();
  const { profile } = useAuth();
  const [query, setQuery] = useState("");
  const [selectedChecklist, setChecklist] = useState<Checklist | null>(null);
  const [creating, setCreating] = useState(false);
  const rows = flightSessions.filter((flight) =>
    `${flight.code} ${flight.missionCode} ${flight.pilot}`.toLowerCase().includes(query.toLowerCase()));
  const canCreateFlight = profile?.permissions.includes("flights.create") ?? false;

  return <div className="page">
    <PageHeader
      eyebrow="flight_sessions · waypoints · checklists"
      title="Flight Sessions & Sorties"
      description="Manage actual drone sorties, route plans, readiness checklists, and flight lifecycle actions through the MangroScan API."
      actions={canCreateFlight ? <Button icon={<Plus size={17} />} onClick={() => setCreating(true)}>Add Flight Session</Button> : undefined}
    />
    <Toolbar query={query} setQuery={setQuery} placeholder="Search flight, mission, or pilot" />
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Flight session</th><th>Drone / pilot</th><th>Altitude / duration</th><th>Environment</th><th>Flight status</th><th>Quality</th><th>Checklist</th></tr></thead><tbody>
      {rows.map((flight) => {
        const checklist = checklists.find((item) => item.flightCode === flight.code);
        return <tr key={flight.id}>
          <td><strong>{flight.code}</strong><small className="table-subtext">{flight.missionCode} · {flight.waypoints} waypoints</small></td>
          <td>{flight.droneId}<small className="table-subtext">{flight.pilot}</small></td>
          <td>{flight.averageAltitude} m avg.<small className="table-subtext">{flight.durationMinutes} minutes · planned {flight.plannedAltitude} m</small></td>
          <td>Under Construction</td>
          <td><StatusBadge status={flight.status} /></td>
          <td><StatusBadge status={flight.qualityStatus} /></td>
          <td>{checklist
            ? <Button size="sm" variant="outline" onClick={() => setChecklist(checklist)}>View checklist</Button>
            : <Link className="button button--outline button--sm" to={`/missions/mission/flights/${flight.id}`}>Submit in workspace</Link>}
          </td>
        </tr>;
      })}
    </tbody></table></div></section>
    <Modal title={`${selectedChecklist?.type ? label(selectedChecklist.type) : "Flight"} checklist`} open={Boolean(selectedChecklist)} onClose={() => setChecklist(null)}>
      {selectedChecklist && <>
        <div className="checklist-list">{[["Battery", selectedChecklist.batteryOk], ["Weather", selectedChecklist.weatherOk], ["GPS", selectedChecklist.gpsOk], ["Camera", selectedChecklist.cameraOk], ["LiDAR / depth sensor", selectedChecklist.depthSensorOk], ["Storage", selectedChecklist.storageOk]].map(([name, ok]) =>
          <div key={String(name)}>{ok ? <CheckCircle2 size={18} /> : <XCircle size={18} />}<span>{name}</span><strong>{ok ? "OK" : "Issue"}</strong></div>)}</div>
        <div className={`notice notice--${selectedChecklist.overallStatus}`}><strong>Overall: {label(selectedChecklist.overallStatus)}</strong><p>{selectedChecklist.remarks}</p><small>Checked by {selectedChecklist.checkedBy}</small></div>
      </>}
    </Modal>
    <FlightSessionFormModal open={creating} onClose={() => setCreating(false)} />
  </div>;
}
