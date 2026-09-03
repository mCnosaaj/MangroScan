import { Plus, useState, Button, PageHeader, StatusBadge, DroneFormModal, SensorFormModal, useApp, useAuth, label } from "./shared";

export function HardwarePage() {
  const { drones, sensors } = useApp();
  const { profile } = useAuth();
  const canAddDrone = profile?.permissions.includes("drones.manage") ?? false;
  const canAddSensor = profile?.permissions.includes("sensors.manage") ?? false;
  const [addingDrone, setAddingDrone] = useState(false);
  const [addingSensor, setAddingSensor] = useState(false);
  return <div className="page">
    <PageHeader
      eyebrow="drones · drone sensors"
      title="Drones & Sensors"
      description="Review registered aircraft and attached sensors from the Laravel API. Calibration history is available from the Calibrations section."
      actions={<>{canAddSensor ? <Button variant="outline" icon={<Plus size={17}/>} onClick={() => setAddingSensor(true)}>Attach sensor</Button> : null}{canAddDrone ? <Button icon={<Plus size={17}/>} onClick={() => setAddingDrone(true)}>Register drone</Button> : null}</>}
    />
    <section className="hardware-grid">{drones.map((drone) => <article className="panel hardware-card" key={drone.id}>
      <div><span className="drone-icon">✦</span><StatusBadge status={drone.status}/></div>
      <h3>{drone.name}</h3><p>{drone.model || "Model not recorded"} · {drone.serialNumber || "No serial"}</p>
      <dl><div><dt>Availability</dt><dd>{drone.availability}</dd></div><div><dt>Attached sensors</dt><dd>{drone.sensors.length}</dd></div></dl>
      <small>{drone.sensors.join(" · ") || "No sensors attached"}</small>
    </article>)}</section>
    <section className="panel table-panel"><div className="panel__header"><div><span className="eyebrow">drone sensors</span><h2>Attached sensors</h2></div>{canAddSensor ? <Button size="sm" variant="outline" onClick={()=>setAddingSensor(true)}>Attach sensor</Button> : null}</div>
      <div className="table-scroll"><table><thead><tr><th>Sensor</th><th>Type / model</th><th>Serial</th><th>Status</th><th>Calibration requirement</th></tr></thead><tbody>{sensors.map((sensor) => <tr key={sensor.id}><td>{sensor.name}</td><td>{sensor.type}<small className="table-subtext">{sensor.model}</small></td><td>{sensor.serialNumber || "—"}</td><td><StatusBadge status={sensor.status}/></td><td>{label(sensor.calibrationStatus)}</td></tr>)}</tbody></table></div>
    </section>
    <section className="contextual-empty"><strong>Battery inventory is not available in this workspace</strong><p>Calibration records are now managed from Hardware → Calibrations. No Supabase or mock fallback is used.</p></section>
    <DroneFormModal open={addingDrone} onClose={()=>setAddingDrone(false)}/>
    <SensorFormModal open={addingSensor} onClose={()=>setAddingSensor(false)}/>
  </div>;
}
