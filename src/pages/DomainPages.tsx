import { AlertTriangle, ArrowUpDown, Battery, CheckCircle2, Download, Eye, FileArchive, Filter, Play, Plus, RefreshCw, Search, ShieldCheck, Trash2, Upload, XCircle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { ClassifierDisclaimer } from "../components/ai/ClassifierDisclaimer";
import { StartProcessingJobModal } from "../components/ai/StartProcessingJobModal";
import { StartUploadModal } from "../components/captured/StartUploadModal";
import { Button } from "../components/common/Button";
import { Modal } from "../components/common/Modal";
import { PageHeader } from "../components/common/PageHeader";
import { StatCard } from "../components/common/StatCard";
import { StatusBadge } from "../components/common/StatusBadge";
import { MapPanel } from "../components/dashboard/MapPanel";
import { FlightSessionFormModal } from "../components/flights/FlightSessionFormModal";
import { DroneFormModal } from "../components/hardware/DroneFormModal";
import { SensorFormModal } from "../components/hardware/SensorFormModal";
import { ReportFormModal } from "../components/reports/ReportFormModal";
import { SiteFormModal } from "../components/sites/SiteFormModal";
import { GrowthModelFormModal } from "../components/species/GrowthModelFormModal";
import { SpeciesFormModal } from "../components/species/SpeciesFormModal";
import { ValidationSessionFormModal } from "../components/validation/ValidationSessionFormModal";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { auditService } from "../services/auditService";
import { profilesService, type Profile } from "../services/profilesService";
import type { AuditLog, CapturedAsset, Checklist, Mission, MissionStatus, MapMarkerCategory, SurveySite, TreeObservation } from "../types";
import { downloadCsv, downloadGeoJson, downloadKml } from "../utils/download";
import { downloadWorkbook } from "../utils/exportExcel";
import { downloadMissionSummaryPdf } from "../utils/exportPdf";
import { parseLatLng, toFeatureCollection, toKml, type GeoPoint } from "../utils/geo";

const ASSIGNABLE_ROLES = ["System Administrator", "Researcher / Project Leader", "Drone Operator", "Field Validator", "Environmental Specialist", "Viewer / Guest"];

const label = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const pct = (value: number) => `${value.toFixed(1)}%`;
function Toolbar({ query, setQuery, placeholder, children }: { query: string; setQuery: (value: string) => void; placeholder: string; children?: ReactNode }) {
  return <section className="panel toolbar"><div className="toolbar__search"><Search size={17} /><input aria-label={placeholder} placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} /></div>{children}</section>;
}
function Progress({ value }: { value: number }) { return <span className="table-progress"><span className="progress"><span style={{ width: `${value}%` }} /></span>{value}%</span>; }
function Empty({ show }: { show: boolean }) { return show ? <div className="empty-state">No records match this view.</div> : null; }

export function DashboardPage() {
  const { missions, openMissionModal, treeObservations, surveySites, reports, capturedAssets, processingJobs, drones, flightSessions } = useApp();
  const statusCount = (status: MissionStatus) => missions.filter((m) => m.status === status).length;
  const detected = treeObservations.length;
  const georeferenced = treeObservations.filter((t) => parseLatLng(t.location)).length;
  const lowConfidence = treeObservations.filter((t) => t.classificationConfidence < 75).length;
  const pendingValidation = treeObservations.filter((t) => ["unvalidated", "needs_validation"].includes(t.validationStatus) || t.classificationConfidence < 75).length;
  const averageHeight = detected ? treeObservations.reduce((sum, tree) => sum + tree.finalHeight, 0) / detected : 0;
  const rgbAssets = capturedAssets.filter((asset) => asset.entity === "media_assets" && /rgb|image/i.test(`${asset.fileType} ${asset.fileName}`)).length;
  const sensorDatasets = capturedAssets.filter((asset) => asset.entity === "sensor_datasets").length;
  const activeJobs = processingJobs.filter((job) => job.status === "queued" || job.status === "running").length;
  const classifiedSpecies = new Set(treeObservations.map((tree) => tree.finalSpecies).filter(Boolean)).size;
  const recaptureFlights = flightSessions.filter((flight) => flight.status === "failed" || flight.qualityStatus === "needs_recapture" || flight.qualityStatus === "rejected");
  const overdueEquipment = drones.filter((drone) => drone.status === "maintenance" || drone.calibrationStatus === "overdue");
  return <div className="page">
    <PageHeader eyebrow="Environmental intelligence" title="MangroScan Operations Overview" description="Drone survey readiness, captured evidence, AI results, and ground-truth validation across registered mangrove sites." actions={<Button icon={<Plus size={17} />} onClick={openMissionModal}>Create Mission</Button>} />
    <section className="stats-grid stats-grid--dashboard">
      <StatCard label="Survey sites" value={surveySites.length.toString()} detail={`${surveySites.filter((s) => s.status === "active").length} active boundaries`} />
      <StatCard label="Active missions" value={statusCount("in_progress").toString()} detail={`${statusCount("planned")} scheduled`} tone="cyan" />
      <StatCard label="Detected trees" value={detected.toLocaleString()} detail={`${georeferenced.toLocaleString()} georeferenced`} />
      <StatCard label="Pending validation" value={pendingValidation.toString()} detail={`${lowConfidence} low-confidence samples`} tone="gold" />
      <StatCard label="Average canopy height" value={`${averageHeight.toFixed(1)} m`} detail={`${detected} measured observations`} />
      <StatCard label="Generated reports" value={reports.length.toString()} detail={`${reports.reduce((sum, r) => sum + r.formats.length, 0)} exported files`} tone="cyan" />
    </section>
    <section className="dashboard-grid">
      <div className="panel mission-timeline"><div className="panel__header"><div><span className="eyebrow">Mission timeline</span><h3>Operational status</h3></div></div><div className="status-summary">
        {(["planned","in_progress","postponed","rescheduled","completed","cancelled","failed"] as MissionStatus[]).map((status) => <div key={status}><StatusBadge status={status} /><strong>{statusCount(status)}</strong><small>{label(status)}</small></div>)}
      </div><div className="timeline-list">{missions.slice(0,5).map((m) => <div className="timeline-item" key={m.id}><i className={`timeline-dot timeline-dot--${m.status}`} /><div><strong>{m.title}</strong><small>{m.code} · {m.siteName}</small></div><span>{new Date(m.plannedStart).toLocaleDateString()}</span><StatusBadge status={m.status} /></div>)}</div></div>
      <MapPanel compact />
    </section>
    <section className="dashboard-grid dashboard-grid--lower">
      <div className="panel"><div className="panel__header"><div><span className="eyebrow">Evidence pipeline</span><h3>Captured data and AI processing</h3></div></div><div className="pipeline-grid"><div><strong>{rgbAssets}</strong><span>RGB assets uploaded</span></div><div><strong>{sensorDatasets}</strong><span>Sensor datasets</span></div><div><strong>{activeJobs}</strong><span>AI jobs active/queued</span></div><div><strong>{classifiedSpecies}</strong><span>Species classified</span></div></div></div>
      <div className="panel attention-list"><div className="panel__header"><div><span className="eyebrow">Needs attention</span><h3>Operational review queue</h3></div></div>{pendingValidation ? <p><AlertTriangle size={17} /> {pendingValidation} tree observations need validation.</p> : null}{recaptureFlights.length ? <p><XCircle size={17} /> {recaptureFlights.length} flight sessions or datasets need recapture review.</p> : null}{overdueEquipment.length ? <p><Battery size={17} /> {overdueEquipment.length} fleet assets need maintenance or calibration review.</p> : null}{!pendingValidation && !recaptureFlights.length && !overdueEquipment.length ? <p><CheckCircle2 size={17} /> No active operational alerts from current records.</p> : null}</div>
    </section>
  </div>;
}

export function SurveySitesPage() {
  const { surveySites } = useApp();
  const [query, setQuery] = useState(""); const [selected, setSelected] = useState<SurveySite | null>(null); const [creating,setCreating]=useState(false);
  const rows = surveySites.filter((s) => `${s.name} ${s.code} ${s.city} ${s.province}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="page"><PageHeader eyebrow="survey_sites · site_boundaries · monitoring_plots" title="Survey Site Management" description="Register mangrove monitoring areas, boundaries, plots, and site access permissions." actions={<Button icon={<Plus size={17} />} onClick={() => setCreating(true)}>Add Survey Site</Button>} />
    <Toolbar query={query} setQuery={setQuery} placeholder="Search sites, codes, or locations" />
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Survey site</th><th>Location</th><th>Area</th><th>Boundary / plots</th><th>Environment</th><th>Status</th><th /></tr></thead><tbody>{rows.map((s) => <tr key={s.id}><td><span className="table-primary"><span><strong>{s.name}</strong><small>{s.code}</small></span></span></td><td>{s.barangay}<small className="table-subtext">{s.city}, {s.province}</small></td><td>{s.areaHectares} ha</td><td>{s.boundaryDefined ? "Defined" : "Pending"}<small className="table-subtext">{s.monitoringPlots} monitoring plots</small></td><td>{s.environmentType}</td><td><StatusBadge status={s.status} /></td><td><Button aria-label={`View ${s.name}`} icon={<Eye size={16} />} size="icon" variant="ghost" onClick={() => setSelected(s)} /></td></tr>)}</tbody></table></div><Empty show={!rows.length} /></section>
    <Modal title={selected?.name || "Site details"} open={Boolean(selected)} onClose={() => setSelected(null)}>{selected && <div className="detail-grid"><div><span>Site code</span><strong>{selected.code}</strong></div><div><span>Access permission</span><strong>{selected.accessPermission}</strong></div><div><span>Boundary</span><strong>{selected.boundaryDefined ? "Polygon recorded" : "Requires definition"}</strong></div><div><span>Monitoring plots</span><strong>{selected.monitoringPlots}</strong></div><div className="detail-grid__wide"><span>Access notes</span><p>{selected.accessNotes}</p></div><div className="detail-grid__wide"><MapPanel compact /></div></div>}</Modal><SiteFormModal open={creating} onClose={()=>setCreating(false)}/>
  </div>;
}

const MISSION_SORTS = { date: "Planned date", status: "Status", site: "Survey site" } as const;
type MissionSort = keyof typeof MISSION_SORTS;

export function MissionsPage() {
  const { missions, openMissionModal, transitionMission, updateMission, deleteMission } = useApp(); const [query, setQuery] = useState(""); const [status, setStatus] = useState("all"); const [sortBy, setSortBy] = useState<MissionSort>("date"); const [selected, setSelected] = useState<Mission | null>(null); const [action, setAction] = useState<{ mission: Mission; status: MissionStatus } | null>(null); const [reason, setReason] = useState(""); const [newDate, setNewDate] = useState(""); const [toDelete, setToDelete] = useState<Mission | null>(null);
  const rows = missions
    .filter((m) => `${m.code} ${m.title} ${m.siteName} ${m.team.join(" ")}`.toLowerCase().includes(query.toLowerCase()) && (status === "all" || m.status === status))
    .slice()
    .sort((a, b) => sortBy === "status" ? a.status.localeCompare(b.status) : sortBy === "site" ? a.siteName.localeCompare(b.siteName) : b.plannedStart.localeCompare(a.plannedStart));
  const execute = () => { if (!action || !reason.trim()) return; transitionMission(action.mission.id, action.status, reason, newDate || undefined); setAction(null); setReason(""); setNewDate(""); };
  const confirmDelete = () => { if (!toDelete) return; deleteMission(toDelete.id); setToDelete(null); };
  return <div className="page"><PageHeader eyebrow="survey_missions · mission_team_members" title="Mission Planning" description="Plan, approve, assign, and track drone survey missions, including sudden schedule changes." actions={<Button icon={<Plus size={17} />} onClick={openMissionModal}>Create Mission</Button>} />
    <Toolbar query={query} setQuery={setQuery} placeholder="Search mission, site, or team"><label className="toolbar__select"><Filter size={16} /><select aria-label="Mission status filter" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">All statuses</option>{(["planned","in_progress","postponed","rescheduled","completed","cancelled","failed"] as MissionStatus[]).map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label><label className="toolbar__select"><ArrowUpDown size={16} /><select aria-label="Sort missions by" value={sortBy} onChange={(e) => setSortBy(e.target.value as MissionSort)}>{Object.entries(MISSION_SORTS).map(([value, name]) => <option key={value} value={value}>Sort: {name}</option>)}</select></label></Toolbar>
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Mission</th><th>Survey site</th><th>Schedule</th><th>Assignment</th><th>Coverage</th><th>Status</th><th /></tr></thead><tbody>{rows.map((m) => <tr key={m.id}><td><span className="table-primary"><span><strong>{m.title}</strong><small>{m.code} · {m.objective}</small></span></span></td><td>{m.siteName}</td><td>{new Date(m.plannedStart).toLocaleString()}<small className="table-subtext">to {new Date(m.plannedEnd).toLocaleString()}</small></td><td>{m.droneId}<small className="table-subtext">{m.team.join(", ")}</small></td><td><Progress value={Math.round(m.coverageCompleted / m.coverageTarget * 100)} /><small className="table-subtext">{m.coverageCompleted}/{m.coverageTarget} ha</small></td><td><StatusBadge status={m.status} /></td><td><div className="table-actions"><Button aria-label={`View ${m.code}`} size="icon" variant="ghost" icon={<Eye size={16} />} onClick={() => setSelected(m)} />{!(["completed","cancelled","failed"] as MissionStatus[]).includes(m.status) && <Button aria-label={`Change ${m.code} status`} size="icon" variant="ghost" icon={<RefreshCw size={16} />} onClick={() => setAction({ mission: m, status: "postponed" })} />}<Button aria-label={`Delete ${m.code}`} size="icon" variant="ghost" icon={<Trash2 size={16} />} onClick={() => setToDelete(m)} /></div></td></tr>)}</tbody></table></div><Empty show={!rows.length} /></section>
    <Modal title={selected?.title || "Mission"} open={Boolean(selected)} onClose={() => setSelected(null)} size="lg">{selected && <><div className="detail-grid"><div><span>Objective</span><strong>{selected.objective}</strong></div><div><span>Approved by</span><strong>{selected.approvedBy}</strong></div><div><span>Drone and sensors</span><strong>{selected.droneId} · {selected.sensorIds.join(", ")}</strong></div><div><span>Coverage</span><strong>{selected.coverageCompleted} / {selected.coverageTarget} ha</strong></div><div className="detail-grid__wide"><span>Notes</span><p>{selected.notes}</p></div></div><h3>Mission activity history</h3><div className="history-list">{selected.history.map((h) => <div key={h.id}><StatusBadge status={h.status} /><span><strong>{h.changedBy}</strong><small>{h.changedAt}{h.reason ? ` · ${h.reason}` : ""}{h.newPlannedDate ? ` · New date: ${h.newPlannedDate}` : ""}</small></span></div>)}</div><div className="modal-actions"><Button variant="outline" onClick={() => { updateMission({ ...selected, notes: `${selected.notes} Reviewed by administrator.` }); setSelected(null); }}>Mark Reviewed</Button></div></>}</Modal>
    <Modal title="Update mission status" description="A reason is required and will be recorded in the mission activity history." open={Boolean(action)} onClose={() => setAction(null)}>{action && <div className="form-grid"><label className="field field--wide"><span>New status</span><select aria-label="New mission status" value={action.status} onChange={(e) => setAction({ ...action, status: e.target.value as MissionStatus })}>{(["in_progress","postponed","rescheduled","completed","cancelled","failed"] as MissionStatus[]).map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>{(["postponed","rescheduled"] as MissionStatus[]).includes(action.status) && <label className="field field--wide"><span>New planned date</span><input aria-label="New planned date" type="date" required value={newDate} onChange={(e) => setNewDate(e.target.value)} /></label>}<label className="field field--wide"><span>Reason</span><textarea aria-label="Status change reason" required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></label><div className="modal-actions field--wide"><Button variant="ghost" onClick={() => setAction(null)}>Cancel</Button><Button disabled={!reason.trim() || ((action.status === "postponed" || action.status === "rescheduled") && !newDate)} onClick={execute}>Save Status Change</Button></div></div>}</Modal>
    <Modal title="Delete mission" description="This permanently removes the mission and its history. This cannot be undone." open={Boolean(toDelete)} onClose={() => setToDelete(null)}>{toDelete && <div className="modal-actions"><Button variant="ghost" onClick={() => setToDelete(null)}>Cancel</Button><Button variant="danger" icon={<Trash2 size={16} />} onClick={confirmDelete}>Delete {toDelete.code}</Button></div>}</Modal>
  </div>;
}

export function FlightSessionsPage() {
  const { flightSessions, checklists, resolveChecklistIssue } = useApp(); const [query, setQuery] = useState(""); const [selectedChecklist, setChecklist] = useState<Checklist | null>(null); const [creating,setCreating]=useState(false); const rows = flightSessions.filter((f) => `${f.code} ${f.missionCode} ${f.pilot}`.toLowerCase().includes(query.toLowerCase()));
  const failedChecklist = checklists.find((c) => c.overallStatus === "failed");
  const blockedFlight = failedChecklist && flightSessions.find((f) => f.code === failedChecklist.flightCode);
  return <div className="page"><PageHeader eyebrow="flight_sessions · waypoints · environment_logs · checklists" title="Flight Sessions & Sorties" description="Manage actual drone sorties, operating conditions, quality decisions, and flight readiness." actions={<Button icon={<Plus size={17} />} onClick={() => setCreating(true)}>Add Flight Session</Button>} /><Toolbar query={query} setQuery={setQuery} placeholder="Search flight, mission, or pilot" />
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Flight session</th><th>Drone / pilot</th><th>Altitude / duration</th><th>Environment</th><th>Flight status</th><th>Quality</th><th>Checklist</th></tr></thead><tbody>{rows.map((f) => <tr key={f.id}><td><strong>{f.code}</strong><small className="table-subtext">{f.missionCode} · {f.waypoints} waypoints</small></td><td>{f.droneId}<small className="table-subtext">{f.pilot}</small></td><td>{f.averageAltitude} m avg.<small className="table-subtext">{f.durationMinutes} minutes · planned {f.plannedAltitude} m</small></td><td>{f.environment}</td><td><StatusBadge status={f.status} /></td><td><StatusBadge status={f.qualityStatus} /></td><td><Button size="sm" variant="outline" onClick={() => setChecklist(checklists.find((c) => c.flightCode === f.code) ?? null)}>{f.checklistPassed ? "View checklist" : "Resolve issues"}</Button></td></tr>)}</tbody></table></div></section>
    {blockedFlight && failedChecklist && <section className="panel blocked-flight"><AlertTriangle size={22} /><div><strong>{blockedFlight.code} cannot proceed</strong><p>Pre-flight weather check failed. Resolve the issue and repeat the checklist before starting the flight.</p></div><Button variant="danger" onClick={() => setChecklist(failedChecklist)}>Review Failed Checklist</Button></section>}
    <Modal title={`${selectedChecklist?.type ? label(selectedChecklist.type) : "Flight"} checklist`} open={Boolean(selectedChecklist)} onClose={() => setChecklist(null)}>{selectedChecklist && <><div className="checklist-list">{[["Battery",selectedChecklist.batteryOk],["Weather",selectedChecklist.weatherOk],["GPS",selectedChecklist.gpsOk],["Camera",selectedChecklist.cameraOk],["LiDAR / depth sensor",selectedChecklist.depthSensorOk],["Storage",selectedChecklist.storageOk]].map(([name,ok]) => <div key={String(name)}>{ok ? <CheckCircle2 size={18} /> : <XCircle size={18} />}<span>{name}</span><strong>{ok ? "OK" : "Issue"}</strong></div>)}</div><div className={`notice notice--${selectedChecklist.overallStatus}`}><strong>Overall: {label(selectedChecklist.overallStatus)}</strong><p>{selectedChecklist.resolutionNotes ? `${selectedChecklist.remarks} — ${selectedChecklist.resolutionNotes}` : selectedChecklist.remarks}</p><small>Checked by {selectedChecklist.checkedBy}</small></div>{selectedChecklist.overallStatus === "failed" && !selectedChecklist.resolutionNotes && <Button onClick={() => { resolveChecklistIssue(selectedChecklist.id, "Reviewed and cleared by operations."); setChecklist(null); }}>Record Issue Resolution</Button>}</>}</Modal><FlightSessionFormModal open={creating} onClose={()=>setCreating(false)}/>
  </div>;
}

export function CapturedDataPage() {
  const { capturedAssets, retryCapturedAssetUpload, updateCapturedAssetQuality } = useApp();
  const [query, setQuery] = useState(""); const [uploading, setUploading] = useState(false);
  const [defaultEntity, setDefaultEntity] = useState<CapturedAsset["entity"] | undefined>(undefined);
  const rows = capturedAssets.filter((a) => `${a.fileName} ${a.fileType} ${a.flightCode}`.toLowerCase().includes(query.toLowerCase()));
  const startUpload = (entity?: CapturedAsset["entity"]) => { setDefaultEntity(entity); setUploading(true); };
  const CATEGORIES: { label: string; entity: CapturedAsset["entity"] }[] = [
    { label: "RGB images", entity: "media_assets" },
    { label: "LiDAR / depth", entity: "sensor_datasets" },
    { label: "GPS / IMU logs", entity: "sensor_datasets" },
    { label: "Photogrammetry outputs", entity: "photogrammetry_products" },
  ];
  return <div className="page"><PageHeader eyebrow="media_assets · sensor_datasets · photogrammetry_products" title="Captured Data Upload & Storage" description="Upload and quality-check RGB imagery, LiDAR/depth data, GPS/IMU logs, and photogrammetry products." actions={<Button icon={<Upload size={17} />} onClick={() => startUpload()}>Upload Dataset</Button>} /><div className="upload-categories">{CATEGORIES.map((x) => <button key={x.label} onClick={() => startUpload(x.entity)}><Upload size={20} /><strong>{x.label}</strong><small>Choose or drop files</small></button>)}</div><Toolbar query={query} setQuery={setQuery} placeholder="Search files, flights, or data types" />
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Captured asset</th><th>Flight / entity</th><th>Size / metadata</th><th>Geospatial metadata</th><th>Upload</th><th>Quality</th><th /></tr></thead><tbody>{rows.map((a) => <tr key={a.id}><td><strong>{a.fileName}</strong><small className="table-subtext">{a.id} · {a.fileType}</small></td><td>{a.flightCode}<small className="table-subtext">{a.entity}</small></td><td>{a.size}<small className="table-subtext">{a.resolution || "Sensor metadata attached"}</small></td><td>{a.location}<small className="table-subtext">{a.altitude ? `${a.altitude} m altitude` : "Spatial reference recorded"}</small></td><td><StatusBadge status={a.uploadStatus} /></td><td><StatusBadge status={a.qualityStatus} /></td><td><div className="table-actions">{a.uploadStatus === "failed" && <Button aria-label={`Retry ${a.id}`} size="icon" icon={<RefreshCw size={16} />} onClick={() => retryCapturedAssetUpload(a.id)} />}{a.uploadStatus === "uploaded" && <select aria-label={`Quality decision for ${a.id}`} value={a.qualityStatus} onChange={(e) => updateCapturedAssetQuality(a.id, e.target.value as CapturedAsset["qualityStatus"])}><option value="pending">Pending</option><option value="acceptable">Accepted</option><option value="rejected">Rejected</option><option value="needs_recapture">Needs recapture</option></select>}</div></td></tr>)}</tbody></table></div><Empty show={!rows.length} /></section><StartUploadModal defaultEntity={defaultEntity} open={uploading} onClose={()=>setUploading(false)}/>
  </div>;
}

export function AIProcessingPage() {
  const { processingJobs: jobs, retryProcessingJob } = useApp(); const [creating,setCreating]=useState(false);
  return <div className="page"><PageHeader eyebrow="processing_jobs · model_runs · ai_model_versions" title="AI Processing Job Monitor" description="Track MangroScan model runs from accepted field data to georeferenced ecological results." actions={<Button icon={<Play size={17} />} onClick={() => setCreating(true)}>Start Processing Job</Button>} />
    <ClassifierDisclaimer />
    <section className="stats-grid"><StatCard label="Queued" value={jobs.filter((j) => j.status === "queued").length.toString()} /><StatCard label="Running" value={jobs.filter((j) => j.status === "running").length.toString()} tone="cyan" /><StatCard label="Completed" value={jobs.filter((j) => j.status === "completed").length.toString()} /><StatCard label="Failed" value={jobs.filter((j) => j.status === "failed").length.toString()} tone="red" /></section>
    <section className="job-grid">{jobs.map((j) => <article className="panel job-card" key={j.id}><div className="job-card__header"><div><span className="eyebrow">{j.id} · {label(j.runType)}</span><h3>{j.jobType}</h3></div><StatusBadge status={j.status} /></div><Progress value={j.progress} /><dl><div><dt>Mission</dt><dd>{j.missionCode}</dd></div><div><dt>Model version</dt><dd>{j.modelVersion}</dd></div><div><dt>Input</dt><dd>{j.inputSummary}</dd></div><div><dt>Output</dt><dd>{j.outputSummary}</dd></div><div><dt>Parameters</dt><dd>{j.parameters}</dd></div><div><dt>Time</dt><dd>{j.startedAt}{j.completedAt ? ` — ${j.completedAt}` : ""}</dd></div></dl>{j.errorMessage && <p className="error-message"><AlertTriangle size={16} /> {j.errorMessage}</p>}{j.status === "failed" && <Button icon={<RefreshCw size={16} />} onClick={() => retryProcessingJob(j.id)}>Retry Processing Job</Button>}</article>)}<Empty show={!jobs.length} /></section><StartProcessingJobModal open={creating} onClose={()=>setCreating(false)}/>
  </div>;
}

export function TreeObservationsPage() {
  const { treeObservations, missions } = useApp(); const [query, setQuery] = useState(""); const [selected, setSelected] = useState<TreeObservation | null>(null); const rows = treeObservations.filter((t) => `${t.treeCode} ${t.finalSpecies} ${t.missionCode}`.toLowerCase().includes(query.toLowerCase()));
  const validated = treeObservations.filter((tree) => ["matched", "corrected"].includes(tree.validationStatus)).length;
  const surveyedArea = missions.reduce((sum, mission) => sum + mission.coverageCompleted, 0);
  const density = surveyedArea ? treeObservations.length / surveyedArea : 0;
  const countConfidence = treeObservations.length ? treeObservations.reduce((sum, tree) => sum + tree.detectionConfidence, 0) / treeObservations.length : 0;
  return <div className="page"><PageHeader eyebrow="tree_observations · tree_count_summaries" title="Tree Detection & Counting Results" description="Review georeferenced crown detections, count confidence, species totals, and density summaries." /><section className="stats-grid"><StatCard label="Total detected trees" value={treeObservations.length.toLocaleString()} detail={`${rows.length.toLocaleString()} in current search`} /><StatCard label="Validated trees" value={validated.toString()} detail={`${treeObservations.length ? ((validated / treeObservations.length) * 100).toFixed(1) : "0.0"}% reviewed`} /><StatCard label="Density" value={`${density.toFixed(1)}/ha`} detail={`${surveyedArea.toFixed(1)} ha surveyed`} tone="cyan" /><StatCard label="Count confidence" value={pct(countConfidence)} detail="Mean detection confidence" /></section><Toolbar query={query} setQuery={setQuery} placeholder="Search tree code, species, or mission" />
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Tree observation</th><th>Mission / source</th><th>Location</th><th>Detection</th><th>Final ecological result</th><th>Validation</th><th /></tr></thead><tbody>{rows.map((t) => <tr key={t.id}><td><strong>{t.treeCode}</strong><small className="table-subtext">Crown polygon: {t.crownPolygon ? "available" : "pending"}</small></td><td>{t.missionCode}<small className="table-subtext">{t.flightCode} · {t.sourceImage}</small></td><td>{t.location}</td><td>{pct(t.detectionConfidence)}<small className="table-subtext">{t.boundingBox}</small></td><td><em>{t.finalSpecies}</em><small className="table-subtext">{t.finalHeight} m · Estimated age {t.ageRange}</small></td><td><StatusBadge status={t.validationStatus} /></td><td><Button aria-label={`View ${t.treeCode}`} size="icon" variant="ghost" icon={<Eye size={16} />} onClick={() => setSelected(t)} /></td></tr>)}</tbody></table></div><Empty show={!rows.length} /></section><Modal title={selected?.treeCode || "Tree observation"} open={Boolean(selected)} onClose={() => setSelected(null)}>{selected && <div className="detail-grid"><div><span>Tree point</span><strong>{selected.location}</strong></div><div><span>Bounding box</span><strong>{selected.boundingBox}</strong></div><div><span>Detection confidence</span><strong>{pct(selected.detectionConfidence)}</strong></div><div><span>Classification confidence</span><strong>{pct(selected.classificationConfidence)}</strong></div><div><span>Final species</span><strong><em>{selected.finalSpecies}</em> · {selected.commonName}</strong></div><div><span>Estimated age</span><strong>{selected.ageRange}</strong></div></div>}</Modal>
  </div>;
}

export function SpeciesClassificationPage() {
  const { treeObservations, speciesReferences } = useApp();
  const total = treeObservations.length || 1;
  const speciesStats = speciesReferences.map((s) => {
    const count = treeObservations.filter((t) => t.finalSpecies === s.scientificName).length;
    return { ...s, count, percent: Math.round((count / total) * 100) };
  });
  return <div className="page"><PageHeader eyebrow="species_classification_results · mangrove_species" title="Mangrove Species Classification" description="Review ranked species predictions, ecological references, confidence, and validation requirements." />
    <ClassifierDisclaimer />
    <section className="species-summary">{speciesStats.map((s, i) => <article className="panel" key={s.id}><span className="species-swatch" style={{ background: ["#16704d","#128ba0","#e4b75b","#8d6e63"][i % 4] }} /><div><em>{s.scientificName}</em><strong>{s.localName}</strong><small>{s.count.toLocaleString()} classified trees</small></div><b>{s.percent}%</b></article>)}</section><section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Tree</th><th>Predicted species</th><th>Common / local name</th><th>Confidence</th><th>Rank</th><th>Final classification</th><th>Review</th></tr></thead><tbody>{treeObservations.map((t) => <tr key={t.id}><td>{t.treeCode}</td><td><em>{t.finalSpecies}</em></td><td>{t.commonName}</td><td><span className={t.classificationConfidence < 75 ? "confidence-low" : ""}>{pct(t.classificationConfidence)}</span></td><td>#1</td><td>{t.validationStatus === "corrected" ? "Field-corrected" : "AI prediction"}</td><td>{t.classificationConfidence < 75 ? <StatusBadge status="needs_validation" /> : <StatusBadge status="acceptable" />}</td></tr>)}</tbody></table></div></section></div>;
}

export function HeightAgePage() {
  const { treeObservations, growthModels } = useApp();
  const estimates = treeObservations.map((tree) => {
    const model = growthModels.find((item) => item.name.toLowerCase().includes(tree.finalSpecies.split(" ")[0]?.toLowerCase() ?? ""));
    return {
      ...tree,
      confidence: (tree.detectionConfidence + tree.classificationConfidence) / 2,
      growthModel: model?.name ?? `${tree.finalSpecies || "Species"} height-growth reference`,
      sourceDataset: tree.sourceImage || tree.flightCode,
    };
  });
  return <div className="page"><PageHeader eyebrow="canopy_height_estimations · age_estimations" title="Canopy Height & Age Estimates" description="Review height measurements and species-specific age approximations. Age values are estimates, not exact biological ages." /><section className="notice notice--warning"><AlertTriangle size={20} /><div><strong>Interpretation guidance</strong><p>Estimated Age and Age Range depend on canopy height, predicted species, regional growth models, and recorded assumptions.</p></div></section><section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Tree / species</th><th>Canopy height</th><th>Method / source</th><th>Height confidence</th><th>Estimated age</th><th>Age range</th><th>Growth model used</th><th>Confidence</th></tr></thead><tbody>{estimates.map((e) => <tr key={e.id}><td><strong>{e.treeCode}</strong><small className="table-subtext"><em>{e.finalSpecies}</em></small></td><td>{e.finalHeight} m</td><td>Recorded observation<small className="table-subtext">{e.sourceDataset}</small></td><td>{pct(e.detectionConfidence)}</td><td>Approx. {e.estimatedAge} years</td><td>{e.ageRange}</td><td>{e.growthModel}<small className="table-subtext">Basis: current tree observation</small></td><td className={e.confidence < 70 ? "confidence-low" : ""}>{pct(e.confidence)}</td></tr>)}</tbody></table></div><Empty show={!estimates.length} /></section><section className="panel"><div className="panel__header"><div><span className="eyebrow">Approximation basis</span><h3>Model assumptions</h3></div></div><p>{estimates.length ? "Values are derived from stored tree observations and configured growth references." : "No tree observations have been recorded yet."}</p></section></div>;
}

const REAL_MAP_LAYERS: { label: string; category: MapMarkerCategory }[] = [
  { label: "Survey site boundary", category: "site" },
  { label: "Tree points", category: "tree" },
];
const UNAVAILABLE_MAP_LAYERS = ["Monitoring plots", "Crown polygons", "Species distribution map", "Canopy height map", "Tree density map", "Orthomosaic layer"];

export function GeospatialMapPage() {
  const [hidden, setHidden] = useState<Set<MapMarkerCategory>>(new Set());
  const toggle = (category: MapMarkerCategory) => setHidden((current) => {
    const next = new Set(current);
    if (next.has(category)) next.delete(category); else next.add(category);
    return next;
  });
  return <div className="page"><PageHeader eyebrow="geospatial_layers · site_boundaries · tree geometries" title="Geospatial Mangrove Map" description="Explore georeferenced sites, plots, tree points, crown polygons, ecological surfaces, and orthomosaics." /><section className="map-layout"><MapPanel hiddenCategories={hidden} onHiddenCategoriesChange={setHidden} /><aside className="panel map-layer-catalog"><span className="eyebrow">Available layers</span><h3>Map layer catalog</h3>{REAL_MAP_LAYERS.map((l) => <label key={l.label}><input type="checkbox" checked={!hidden.has(l.category)} onChange={() => toggle(l.category)} /> <span><strong>{l.label}</strong><small>Georeferenced · EPSG:4326</small></span></label>)}{UNAVAILABLE_MAP_LAYERS.map((l) => <label className="map-layer-catalog__disabled" key={l}><input type="checkbox" disabled /> <span><strong>{l}</strong><small><span className="badge badge--muted">Coming soon</span></small></span></label>)}</aside></section></div>;
}

export function FieldValidationPage() {
  const { treeObservations, validationSessions, correctTreeValidation } = useApp(); const [creating,setCreating]=useState(false);
  return <div className="page"><PageHeader eyebrow="validation_sessions · ground_truth_tree_records · validation_matches" title="Field Validation & Ground Truth" description="Match field measurements with AI observations, confirm results, and record false positives, false negatives, or corrections." actions={<Button icon={<Plus size={17} />} onClick={() => setCreating(true)}>Create Validation Session</Button>} /><section className="validation-session-grid">{validationSessions.map((v) => <article className="panel" key={v.id}><div><span className="eyebrow">{v.id} · {v.plot}</span><StatusBadge status={v.status} /></div><h3>{v.site}</h3><p>{v.missionCode} · {v.method}</p><dl><div><dt>Ground truth</dt><dd>{v.groundTruthRecords}</dd></div><div><dt>Matched</dt><dd>{v.matched}</dd></div><div><dt>False + / −</dt><dd>{v.falsePositive} / {v.falseNegative}</dd></div><div><dt>Corrected</dt><dd>{v.corrected}</dd></div></dl><small>{v.validatedBy} · {v.date}</small></article>)}</section><section className="panel table-panel"><div className="panel__header"><div><span className="eyebrow">Ground-truth comparison</span><h3>AI result review queue</h3></div></div><div className="table-scroll"><table><thead><tr><th>Tree observation</th><th>AI species</th><th>Ground location</th><th>Height</th><th>Match status</th><th>Decision</th></tr></thead><tbody>{treeObservations.map((t) => <tr key={t.id}><td>{t.treeCode}</td><td><em>{t.finalSpecies}</em><small className="table-subtext">{pct(t.classificationConfidence)} confidence</small></td><td>{t.location}</td><td>{t.finalHeight} m</td><td><StatusBadge status={t.validationStatus} /></td><td><select aria-label={`Validation decision for ${t.treeCode}`} value={t.validationStatus} onChange={(e) => correctTreeValidation(t.id, e.target.value)}><option value="unvalidated">Unvalidated</option><option value="matched">Matched</option><option value="false_positive">False positive</option><option value="false_negative">False negative</option><option value="corrected">Corrected</option></select></td></tr>)}</tbody></table></div></section><ValidationSessionFormModal open={creating} onClose={()=>setCreating(false)}/></div>;
}

export function AccuracyMetricsPage() {
  const { speciesReferences, treeObservations, validationSessions } = useApp();
  const totalTrees = treeObservations.length;
  const reviewedTrees = treeObservations.filter((tree) => !["unvalidated", "needs_validation"].includes(tree.validationStatus));
  const matchedTrees = reviewedTrees.filter((tree) => tree.validationStatus === "matched").length;
  const meanDetection = totalTrees ? treeObservations.reduce((sum, tree) => sum + tree.detectionConfidence, 0) / totalTrees : 0;
  const meanClassification = totalTrees ? treeObservations.reduce((sum, tree) => sum + tree.classificationConfidence, 0) / totalTrees : 0;
  const validationTotals = validationSessions.reduce(
    (totals, session) => ({
      matched: totals.matched + session.matched,
      falsePositive: totals.falsePositive + session.falsePositive,
      falseNegative: totals.falseNegative + session.falseNegative,
      corrected: totals.corrected + session.corrected,
    }),
    { matched: 0, falsePositive: 0, falseNegative: 0, corrected: 0 },
  );
  const precisionDenominator = validationTotals.matched + validationTotals.falsePositive;
  const recallDenominator = validationTotals.matched + validationTotals.falseNegative;
  const metrics = [
    { id: "reviewed", label: "Reviewed tree observations", value: reviewedTrees.length.toString(), sampleSize: totalTrees, notes: "Rows marked matched, corrected, false positive, or false negative." },
    { id: "agreement", label: "Species agreement", value: reviewedTrees.length ? pct((matchedTrees / reviewedTrees.length) * 100) : "No samples", sampleSize: reviewedTrees.length, notes: "Matched observations divided by reviewed tree observations." },
    { id: "detection", label: "Mean detection confidence", value: pct(meanDetection), sampleSize: totalTrees, notes: "Average confidence from stored tree observations." },
    { id: "classification", label: "Mean classification confidence", value: pct(meanClassification), sampleSize: totalTrees, notes: "Average species-classification confidence from stored results." },
    { id: "precision", label: "Validation precision", value: precisionDenominator ? pct((validationTotals.matched / precisionDenominator) * 100) : "No samples", sampleSize: precisionDenominator, notes: "Ground-truth matched records over matched plus false positives." },
    { id: "recall", label: "Validation recall", value: recallDenominator ? pct((validationTotals.matched / recallDenominator) * 100) : "No samples", sampleSize: recallDenominator, notes: "Ground-truth matched records over matched plus false negatives." },
  ];
  const maxSpeciesCount = Math.max(1, ...speciesReferences.map((species) => treeObservations.filter((tree) => tree.finalSpecies === species.scientificName).length));
  return <div className="page"><PageHeader eyebrow="accuracy_metrics · validation evidence" title="Accuracy Metrics" description="Evaluate detection, classification, canopy height, and age approximation performance against field samples." /><section className="metric-grid">{metrics.map((m) => <article className="panel metric-card" key={m.id}><span>{m.label}</span><strong>{m.value}</strong><small>Sample size: {m.sampleSize}</small><p>{m.notes}</p></article>)}</section><section className="panel"><div className="panel__header"><div><span className="eyebrow">Evaluation coverage</span><h3>Validation sample composition</h3></div></div><div className="horizontal-bars">{speciesReferences.map((s) => { const count = treeObservations.filter((tree) => tree.finalSpecies === s.scientificName).length; return <div key={s.id}><span><em>{s.scientificName}</em><b>{count} samples</b></span><i><span style={{ width: `${(count / maxSpeciesCount) * 100}%` }} /></i></div>; })}</div></section></div>;
}

export function ReportsExportsPage() {
  const { showToast, treeObservations, reports, missions, surveySites, speciesReferences } = useApp();
  const formats = ["PDF","CSV","Excel","GeoJSON","KML","Map layers"]; const [creating,setCreating]=useState(false);

  const buildGeoPoints = (): GeoPoint[] => {
    const sitePoints: GeoPoint[] = surveySites
      .filter((s) => s.latitude != null && s.longitude != null)
      .map((s) => ({ id: s.id, label: s.name, description: s.environmentType, position: [s.latitude as number, s.longitude as number] }));
    const treePoints: GeoPoint[] = treeObservations.flatMap((t) => {
      const position = parseLatLng(t.location);
      return position ? [{ id: t.id, label: t.treeCode, description: t.finalSpecies, position }] : [];
    });
    return [...sitePoints, ...treePoints];
  };

  const speciesStats = speciesReferences.map((s) => {
    const total = treeObservations.length || 1;
    const count = treeObservations.filter((t) => t.finalSpecies === s.scientificName).length;
    return { scientificName: s.scientificName, localName: s.localName, count, percent: Math.round((count / total) * 100) };
  });

  const exportFormat = (format: string) => {
    if (format === "CSV") {
      downloadCsv("mangroscan-tree-observations.csv", ["tree_code", "species", "latitude", "longitude"], treeObservations.map((t) => [t.treeCode, t.finalSpecies, ...t.location.split(", ").map(String)]));
      showToast("CSV exported.");
    } else if (format === "GeoJSON" || format === "Map layers") {
      downloadGeoJson(format === "Map layers" ? "mangroscan-map-layers.geojson" : "mangroscan-tree-observations.geojson", toFeatureCollection(buildGeoPoints()));
      showToast(`${format} exported.`);
    } else if (format === "KML") {
      downloadKml("mangroscan-tree-observations.kml", toKml(buildGeoPoints()));
      showToast("KML exported.");
    } else if (format === "PDF") {
      downloadMissionSummaryPdf("mangroscan-summary.pdf", { missions, speciesStats });
      showToast("PDF exported.");
    } else if (format === "Excel") {
      downloadWorkbook("mangroscan-export.xlsx", [
        { name: "Missions", columns: ["Code", "Title", "Site", "Status", "Coverage completed", "Coverage target"], rows: missions.map((m) => [m.code, m.title, m.siteName, m.status, m.coverageCompleted, m.coverageTarget]) },
        { name: "Tree Observations", columns: ["Tree code", "Species", "Common name", "Confidence", "Height (m)"], rows: treeObservations.map((t) => [t.treeCode, t.finalSpecies, t.commonName, t.classificationConfidence, t.finalHeight]) },
        { name: "Species", columns: ["Scientific name", "Local name", "Classified trees", "Share"], rows: speciesStats.map((s) => [s.scientificName, s.localName, s.count, `${s.percent}%`]) },
      ]).then(() => showToast("Excel workbook exported.")).catch(() => showToast("Could not generate Excel workbook.", "error"));
    }
  };
  return <div className="page"><PageHeader eyebrow="reports · exported_files" title="Reports & Export Center" description="Prepare LGU/DENR-ready monitoring, validation, mission, classification, and environmental assessment outputs." actions={<Button icon={<Plus size={17} />} onClick={() => setCreating(true)}>Generate Report</Button>} /><section className="export-formats">{formats.map((f) => <button key={f} onClick={() => exportFormat(f)}><FileArchive size={23} /><strong>{f}</strong><small>Export {f === "Map layers" ? "GeoJSON layers" : f}</small></button>)}</section><section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Report</th><th>Type</th><th>Mission</th><th>Audience / purpose</th><th>Status</th><th>Generated</th><th>Available exports</th></tr></thead><tbody>{reports.map((r) => <tr key={r.id}><td><strong>{r.title}</strong><small className="table-subtext">{r.id}</small></td><td>{r.type}</td><td>{r.missionCode}</td><td>{r.audience}</td><td><StatusBadge status={r.status} /></td><td>{r.generatedAt}</td><td>{r.formats.map((f) => <Button key={f} size="sm" variant="ghost" icon={<Download size={14} />} onClick={() => exportFormat(f)}>{f}</Button>)}</td></tr>)}</tbody></table></div></section><ReportFormModal open={creating} onClose={()=>setCreating(false)}/></div>;
}

export function HardwarePage() {
  const { drones, sensors, batteryPacks, toggleDroneMaintenance } = useApp();
  const [addingDrone, setAddingDrone] = useState(false);
  const [addingSensor, setAddingSensor] = useState(false);
  return <div className="page"><PageHeader eyebrow="drones · drone_sensors · calibrations · battery_usage_logs" title="Drones, Sensors & Batteries" description="Track mission availability, serials, sensor calibration, battery cycles, and equipment status." actions={<><Button variant="outline" icon={<Plus size={17} />} onClick={() => setAddingSensor(true)}>Add Sensor</Button><Button icon={<Plus size={17} />} onClick={() => setAddingDrone(true)}>Add Drone</Button></>} /><section className="hardware-grid">{drones.map((d) => <article className="panel hardware-card" key={d.id}><div><span className="drone-icon">✦</span><StatusBadge status={d.status} /></div><h3>{d.name}</h3><p>{d.model} · {d.serialNumber}</p><dl><div><dt>Battery</dt><dd>{d.battery}%</dd></div><div><dt>Cycles</dt><dd>{d.cycleCount}</dd></div><div><dt>Calibration</dt><dd>{label(d.calibrationStatus)}</dd></div><div><dt>Flight hours</dt><dd>{d.flightHours}</dd></div></dl><small>{d.sensors.join(" · ")}</small><Button variant={d.status === "maintenance" ? "primary" : "outline"} onClick={() => toggleDroneMaintenance(d.id)}>{d.status === "maintenance" ? "Return to Available" : "Start Maintenance"}</Button></article>)}</section><section className="module-split"><div className="panel table-panel"><div className="panel__header"><div><span className="eyebrow">drone_sensors</span><h3>Sensor calibration records</h3></div><Button size="sm" variant="outline" onClick={()=>setAddingSensor(true)}>Add Sensor</Button></div><div className="table-scroll"><table><thead><tr><th>Sensor</th><th>Type / model</th><th>Serial</th><th>Status</th><th>Calibration</th></tr></thead><tbody>{sensors.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.type}<small className="table-subtext">{s.model}</small></td><td>{s.serialNumber}</td><td><StatusBadge status={s.status} /></td><td><StatusBadge status={s.calibrationStatus} /><small className="table-subtext">{s.lastCalibrated}</small></td></tr>)}</tbody></table></div></div><div className="panel table-panel"><div className="panel__header"><div><span className="eyebrow">battery_packs</span><h3>Battery usage and health</h3></div></div><div className="table-scroll"><table><thead><tr><th>Battery</th><th>Charge</th><th>Cycles</th><th>Health</th><th>Status</th></tr></thead><tbody>{batteryPacks.map((b) => <tr key={b.id}><td>{b.id}<small className="table-subtext">{b.serialNumber}</small></td><td>{b.percentage}%</td><td>{b.cycleCount}</td><td>{b.health}%</td><td><StatusBadge status={b.status} /></td></tr>)}</tbody></table></div></div></section><DroneFormModal open={addingDrone} onClose={()=>setAddingDrone(false)}/><SensorFormModal open={addingSensor} onClose={()=>setAddingSensor(false)}/></div>;
}

export function UsersRolesPage() {
  const { profile: currentProfile } = useAuth();
  const [records, setRecords] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = currentProfile?.role === "System Administrator";

  useEffect(() => {
    profilesService
      .list()
      .then(setRecords)
      .catch(() => setError("Could not load users from Supabase."))
      .finally(() => setLoading(false));
  }, []);

  const changeRole = (userId: string, role: string) => {
    const previous = records;
    setRecords((current) => current.map((u) => (u.id === userId ? { ...u, role } : u)));
    profilesService.updateRole(userId, role).catch(() => {
      setRecords(previous);
      setError("Could not update role.");
    });
  };

  return <div className="page"><PageHeader eyebrow="users · roles · permissions · organizations" title="Users & Role-Based Access" description="Manage MangroScan accounts and review module permissions for each role." /><section className="panel table-panel"><div className="table-meta"><span>Showing {records.length} registered accounts</span><span>{isAdmin ? "Signed in as System Administrator — role edits are live" : "Only System Administrators can change roles"}</span></div>{error && <p className="error-message"><AlertTriangle size={16} /> {error}</p>}<div className="table-scroll"><table><thead><tr><th>User</th><th>Organization</th><th>Assigned role</th><th>Status</th><th>Last login</th></tr></thead><tbody>{loading ? <tr><td colSpan={5}>Loading accounts…</td></tr> : records.map((u) => <tr key={u.id}><td><strong>{u.name}</strong><small className="table-subtext">{u.email}</small></td><td>{u.organization}</td><td>{isAdmin ? <select aria-label={`Role for ${u.name}`} value={u.role} onChange={(e) => changeRole(u.id, e.target.value)}>{ASSIGNABLE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</select> : u.role}</td><td><StatusBadge status={u.status} /></td><td>{u.lastLogin || "Not yet signed in"}</td></tr>)}</tbody></table></div></section><section className="panel"><div className="panel__header"><div><span className="eyebrow">role_permissions</span><h3>Permission matrix</h3></div></div><div className="permission-grid"><strong>Role</strong><strong>Sites / missions</strong><strong>Flights / uploads</strong><strong>AI results</strong><strong>Validation</strong><strong>Admin</strong>{[["System Administrator","Manage","Manage","Manage","Manage","Manage"],["Researcher / Project Leader","Manage","View","Review","View","Reports"],["Drone Operator","View","Manage","View","—","—"],["Field Validator","View","View","Review","Manage","—"],["Environmental Specialist","View","View","Correct","Review","References"],["Viewer / Guest","View","—","View approved","—","—"]].flatMap((row) => row.map((cell, i) => <span key={`${row[0]}-${i}`}>{cell}</span>))}</div><p className="prototype-note"><ShieldCheck size={17} /> Accounts and module writes are enforced by Supabase row-level security policies.</p></section></div>;
}

export function AuditLogsPage() {
  const [query, setQuery] = useState("");
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    auditService.list().then(setLogs).catch(() => undefined).finally(() => setLoading(false));
  }, []);
  const rows = logs.filter((a) => `${a.user} ${a.action} ${a.record} ${a.entity}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="page"><PageHeader eyebrow="audit_logs · immutable activity trail" title="Audit Logs & System Activity" description="Trace mission, upload, AI, validation, reporting, account, and settings activity." /><Toolbar query={query} setQuery={setQuery} placeholder="Search user, action, record, or entity" /><section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Affected record</th><th>Entity / table</th><th>Source</th><th>Details</th></tr></thead><tbody>{loading ? <tr><td colSpan={7}>Loading audit trail…</td></tr> : rows.map((a) => <tr key={a.id}><td>{a.timestamp}</td><td>{a.user}</td><td>{a.action}</td><td>{a.record}</td><td><code>{a.entity}</code></td><td>{a.ip}</td><td>{a.change}</td></tr>)}</tbody></table></div><Empty show={!loading && !rows.length} /></section></div>;
}

export function SettingsReferencesPage() {
  const { settings, updateSettings, showToast, speciesReferences } = useApp(); const [draft,setDraft] = useState(settings);
  const [addingSpecies, setAddingSpecies] = useState(false);
  const [addingGrowthModel, setAddingGrowthModel] = useState(false);
  return <div className="page"><PageHeader eyebrow="system_settings · reference data" title="System Settings & Reference Data" description="Configure confidence thresholds, model/export preferences, notifications, species references, and growth models." actions={<><Button variant="outline" onClick={()=>setAddingGrowthModel(true)}>Add Growth Model</Button><Button icon={<Plus size={16}/>} onClick={()=>setAddingSpecies(true)}>Add Species</Button></>} /><section className="settings-layout"><div className="panel settings-section"><div><span className="eyebrow">Dashboard</span><h3>Display preferences</h3></div><label className="field"><span>Theme</span><select value={draft.theme} onChange={(e) => setDraft({...draft,theme:e.target.value as "light"|"dark"})}><option value="light">Light</option><option value="dark">Dark</option></select></label><label className="field"><span>Default map layer</span><select value={draft.defaultMapLayer} onChange={(e) => setDraft({...draft,defaultMapLayer:e.target.value as typeof draft.defaultMapLayer})}>{["Site boundary","Monitoring plots","Tree points","Crown polygons","Species distribution","Canopy height","Tree density","Orthomosaic"].map((l) => <option key={l}>{l}</option>)}</select></label><label className="toggle-row"><span><strong>Compact field view</strong><small>Reduce spacing for tablets</small></span><input type="checkbox" checked={draft.compactMode} onChange={(e) => setDraft({...draft,compactMode:e.target.checked})} /></label><label className="toggle-row"><span><strong>Notifications</strong><small>Operational warnings and processing updates</small></span><input type="checkbox" checked={draft.notificationsEnabled} onChange={(e) => setDraft({...draft,notificationsEnabled:e.target.checked})} /></label></div><div className="panel settings-section"><div><span className="eyebrow">AI and exports</span><h3>Analysis settings</h3></div><label className="field"><span>Low-confidence threshold (%)</span><input type="number" min="1" max="99" value={draft.confidenceThreshold} onChange={(e) => setDraft({...draft,confidenceThreshold:Number(e.target.value)})} /></label><div className="detail-grid"><div><span>Tree detection</span><strong>MangroDetect 3.1.0</strong></div><div><span>Species model</span><strong>MangroClass 2.2.0</strong></div><div><span>Height model</span><strong>CanopyFusion 1.5.3</strong></div><div><span>Export CRS</span><strong>EPSG:4326</strong></div></div><Button variant="outline" onClick={() => showToast("Model-version management opened.", "info")}>Manage Model Versions</Button></div><div className="settings-actions"><Button onClick={() => updateSettings(draft)}>Save Settings</Button></div></section><section className="panel table-panel"><div className="panel__header"><div><span className="eyebrow">mangrove_species · species_growth_models</span><h3>Mangrove species and growth references</h3></div><div className="section-actions"><Button size="sm" variant="outline" onClick={()=>setAddingGrowthModel(true)}>Add Growth Model</Button><Button size="sm" icon={<Plus size={15} />} onClick={() => setAddingSpecies(true)}>Add Species</Button></div></div><div className="table-scroll"><table><thead><tr><th>Scientific name</th><th>Common / local name</th><th>Growth reference</th><th>Description</th><th>Status</th></tr></thead><tbody>{speciesReferences.map((s) => <tr key={s.id}><td><em>{s.scientificName}</em></td><td>{s.commonName}<small className="table-subtext">{s.localName}</small></td><td>{s.growthRate} cm/year<small className="table-subtext">Regional height-growth model v1.2</small></td><td>{s.description}</td><td><StatusBadge status={s.active ? "active" : "inactive"} /></td></tr>)}</tbody></table></div></section><SpeciesFormModal open={addingSpecies} onClose={()=>setAddingSpecies(false)}/><GrowthModelFormModal open={addingGrowthModel} onClose={()=>setAddingGrowthModel(false)}/></div>;
}
