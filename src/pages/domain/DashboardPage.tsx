import { AlertTriangle, Battery, CheckCircle2, Plus, XCircle, Button, PageHeader, StatCard, StatusBadge, MapPanel, useApp, useAuth, MissionStatus, parseLatLng, canManageSitesMissions, label } from "./shared";
import { formatDate } from "../../utils/date";
import { LOW_CONFIDENCE_THRESHOLD } from "../../utils/confidence";

export function DashboardPage() {
  const { missions, openMissionModal, treeObservations, surveySites, reports, capturedAssets, processingJobs, drones, flightSessions } = useApp();
  const { profile } = useAuth();
  const canCreateMission = canManageSitesMissions(profile?.role);
  const statusCount = (status: MissionStatus) => missions.filter((m) => m.status === status).length;
  const detected = treeObservations.length;
  const georeferenced = treeObservations.filter((t) => parseLatLng(t.location)).length;
  const lowConfidence = treeObservations.filter((t) => t.classificationConfidence < LOW_CONFIDENCE_THRESHOLD).length;
  const pendingValidation = treeObservations.filter((t) => ["unvalidated", "needs_validation"].includes(t.validationStatus) || t.classificationConfidence < LOW_CONFIDENCE_THRESHOLD).length;
  const averageHeight = detected ? treeObservations.reduce((sum, tree) => sum + tree.finalHeight, 0) / detected : 0;
  const rgbAssets = capturedAssets.filter((asset) => asset.entity === "media_assets" && /rgb|image/i.test(`${asset.fileType} ${asset.fileName}`)).length;
  const sensorDatasets = capturedAssets.filter((asset) => asset.entity === "sensor_datasets").length;
  const activeJobs = processingJobs.filter((job) => job.status === "queued" || job.status === "running").length;
  const classifiedSpecies = new Set(treeObservations.map((tree) => tree.finalSpecies).filter(Boolean)).size;
  const recaptureFlights = flightSessions.filter((flight) => flight.status === "failed" || flight.qualityStatus === "needs_recapture" || flight.qualityStatus === "rejected");
  const overdueEquipment = drones.filter((drone) => drone.status === "maintenance" || drone.calibrationStatus === "overdue");
  return <div className="page">
    <PageHeader eyebrow="Environmental intelligence" title="MangroScan Operations Overview" description="Drone survey readiness, captured evidence, AI results, and ground-truth validation across registered mangrove sites." actions={canCreateMission ? <Button icon={<Plus size={17} />} onClick={openMissionModal}>Create Mission</Button> : undefined} />
    <section className="stats-grid stats-grid--dashboard">
      <StatCard label="Survey sites" value={surveySites.length.toString()} detail={`${surveySites.filter((s) => s.status === "active").length} active boundaries`} />
      <StatCard label="Active missions" value={statusCount("in_progress").toString()} detail={`${statusCount("planned")} scheduled`} tone="cyan" />
      <StatCard label="Detected trees" value={detected.toLocaleString()} detail={`${georeferenced.toLocaleString()} georeferenced`} />
      <StatCard label="Pending validation" value={pendingValidation.toString()} detail={`${lowConfidence} low-confidence samples`} tone="gold" />
      <StatCard label="Average canopy height" value={`${averageHeight.toFixed(1)} m`} detail={`${detected} measured observations`} />
      <StatCard label="Generated reports" value={reports.length.toString()} detail={`${reports.reduce((sum, r) => sum + r.formats.length, 0)} exported files`} tone="cyan" />
    </section>
    <section className="dashboard-grid">
      <div className="panel mission-timeline"><div className="panel__header"><div><span className="eyebrow">Mission timeline</span><h2>Operational status</h2></div></div><div className="status-summary">
        {(["planned","in_progress","postponed","rescheduled","completed","cancelled","failed"] as MissionStatus[]).map((status) => <div key={status}><StatusBadge status={status} /><strong>{statusCount(status)}</strong><small>{label(status)}</small></div>)}
      </div><div className="timeline-list">{missions.slice(0,8).map((m) => <div className="timeline-item" key={m.id}><i className={`timeline-dot timeline-dot--${m.status}`} /><div><strong>{m.title}</strong><small>{m.code} - {m.siteName}</small></div><span>{formatDate(m.plannedStart)}</span><StatusBadge status={m.status} /></div>)}</div></div>
      <MapPanel compact />
    </section>
    <section className="dashboard-grid dashboard-grid--lower">
      <div className="panel"><div className="panel__header"><div><span className="eyebrow">Evidence pipeline</span><h2>Captured data and AI processing</h2></div></div><div className="pipeline-grid"><div><strong>{rgbAssets}</strong><span>RGB assets uploaded</span></div><div><strong>{sensorDatasets}</strong><span>Sensor datasets</span></div><div><strong>{activeJobs}</strong><span>AI jobs active/queued</span></div><div><strong>{classifiedSpecies}</strong><span>Species classified</span></div></div></div>
      <div className="panel attention-list"><div className="panel__header"><div><span className="eyebrow">Needs attention</span><h2>Operational review queue</h2></div></div>{pendingValidation ? <p><AlertTriangle size={17} /> {pendingValidation} tree observations need validation.</p> : null}{recaptureFlights.length ? <p><XCircle size={17} /> {recaptureFlights.length} flight sessions or datasets need recapture review.</p> : null}{overdueEquipment.length ? <p><Battery size={17} /> {overdueEquipment.length} fleet assets need maintenance or calibration review.</p> : null}{!pendingValidation && !recaptureFlights.length && !overdueEquipment.length ? <p><CheckCircle2 size={17} /> No active operational alerts from current records.</p> : null}</div>
    </section>
  </div>;
}
