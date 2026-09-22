import { Link, useNavigate } from "react-router-dom";
import { Plus, useState, Button, PageHeader, StatusBadge, DroneFormModal, SensorFormModal, useApp, useAuth, label } from "./shared";
import { Wrench } from "lucide-react";
import { resolveStorageUrl } from "../../utils/storage";

export function HardwarePage() {
  const navigate = useNavigate();
  const { drones, sensors } = useApp();
  const { profile } = useAuth();
  const canAddDrone = profile?.permissions.includes("drones.manage") ?? false;
  const canAddSensor = profile?.permissions.includes("sensors.manage") ?? false;
  const canManageCalibrations = profile?.permissions.includes("sensor_calibrations.manage") ?? false;
  const [addingDrone, setAddingDrone] = useState(false);
  const [addingSensor, setAddingSensor] = useState(false);
  return <div className="page">
    <PageHeader
      eyebrow="drones · drone sensors"
      title="Drones & Sensors"
      description="Review registered aircraft and attached sensors from the Laravel API. Manage payload calibration history and operational readiness."
      actions={<>
        {canManageCalibrations ? <Link className="button button--outline" to="/admin/hardware/calibrations"><Wrench size={16}/> Calibrations</Link> : null}
        {canAddSensor ? <Button variant="outline" icon={<Plus size={17}/>} onClick={() => setAddingSensor(true)}>Attach sensor</Button> : null}
        {canAddDrone ? <Button icon={<Plus size={17}/>} onClick={() => setAddingDrone(true)}>Register drone</Button> : null}
      </>}
    />
    <section className="hardware-grid">{drones.map((drone) => <article className="panel hardware-card" key={drone.id}>
      {drone.imagePath ? (
        <div style={{ height: 110, overflow: "hidden", borderRadius: "var(--radius-sm, 6px)", marginBottom: 10, background: "var(--surface-muted)" }}>
          <img src={resolveStorageUrl(drone.imagePath)} alt={drone.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      ) : null}
      <div><span className="drone-icon">✦</span><StatusBadge status={drone.status}/></div>
      <h3>{drone.name}</h3><p>{drone.model || "Model not recorded"} · {drone.serialNumber || "No serial"}</p>
      <dl><div><dt>Availability</dt><dd>{drone.availability}</dd></div><div><dt>Attached sensors</dt><dd>{drone.sensors.length}</dd></div></dl>
      <small>{drone.sensors.join(" · ") || "No sensors attached"}</small>
    </article>)}</section>
    <section className="panel table-panel"><div className="panel__header"><div><span className="eyebrow">drone sensors</span><h2>Attached sensors</h2></div><div style={{ display: "flex", gap: 8 }}>{canManageCalibrations ? <Link className="button button--outline button--sm" to="/admin/hardware/calibrations">Calibration registry</Link> : null}{canAddSensor ? <Button size="sm" variant="outline" onClick={()=>setAddingSensor(true)}>Attach sensor</Button> : null}</div></div>
      <div className="table-scroll"><table><thead><tr><th>Sensor</th><th>Type / model</th><th>Serial</th><th>Status</th><th>Calibration requirement</th><th>Actions</th></tr></thead><tbody>{sensors.map((sensor) => <tr key={sensor.id} data-clickable="true" onClick={() => navigate(`/admin/hardware/calibrations?sensor=${sensor.id}`)}><td><strong>{sensor.name}</strong></td><td>{sensor.type}<small className="table-subtext">{sensor.model}</small></td><td>{sensor.serialNumber || "—"}</td><td><StatusBadge status={sensor.status}/></td><td>{label(sensor.calibrationStatus)}</td><td onClick={(e) => e.stopPropagation()}>{canManageCalibrations ? <Link className="button button--outline button--sm" to={`/admin/hardware/calibrations?sensor=${sensor.id}`}>Calibrate</Link> : "—"}</td></tr>)}</tbody></table></div>
    </section>
    <DroneFormModal open={addingDrone} onClose={()=>setAddingDrone(false)}/>
    <SensorFormModal open={addingSensor} onClose={()=>setAddingSensor(false)}/>
  </div>;
}
