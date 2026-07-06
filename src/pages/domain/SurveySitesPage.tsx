import { Eye, Plus, useState, Button, Modal, PageHeader, StatusBadge, MapPanel, SiteFormModal, useApp, useAuth, SurveySite, canManageSitesMissions, Toolbar, Empty } from "./shared";

export function SurveySitesPage() {
  const { surveySites } = useApp();
  const { profile } = useAuth();
  const canEditSites = canManageSitesMissions(profile?.role);
  const [query, setQuery] = useState(""); const [selected, setSelected] = useState<SurveySite | null>(null); const [creating,setCreating]=useState(false);
  const rows = surveySites.filter((s) => `${s.name} ${s.code} ${s.city} ${s.province}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="page"><PageHeader eyebrow="survey_sites · site_boundaries · monitoring_plots" title="Survey Site Management" description="Register mangrove monitoring areas, boundaries, plots, and site access permissions." actions={canEditSites ? <Button icon={<Plus size={17} />} onClick={() => setCreating(true)}>Add Survey Site</Button> : undefined} />
    <Toolbar query={query} setQuery={setQuery} placeholder="Search sites, codes, or locations" />
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Survey site</th><th>Location</th><th>Area</th><th>Boundary / plots</th><th>Environment</th><th>Status</th><th /></tr></thead><tbody>{rows.map((s) => <tr key={s.id}><td><span className="table-primary"><span><strong>{s.name}</strong><small>{s.code}</small></span></span></td><td>{s.barangay}<small className="table-subtext">{s.city}, {s.province}</small></td><td>{s.areaHectares} ha</td><td>{s.boundaryDefined ? "Defined" : "Pending"}<small className="table-subtext">{s.monitoringPlots} monitoring plots</small></td><td>{s.environmentType}</td><td><StatusBadge status={s.status} /></td><td><Button aria-label={`View ${s.name}`} icon={<Eye size={16} />} size="icon" variant="ghost" onClick={() => setSelected(s)} /></td></tr>)}</tbody></table></div><Empty show={!rows.length} /></section>
    <Modal title={selected?.name || "Site details"} open={Boolean(selected)} onClose={() => setSelected(null)}>{selected && <div className="detail-grid"><div><span>Site code</span><strong>{selected.code}</strong></div><div><span>Access permission</span><strong>{selected.accessPermission}</strong></div><div><span>Boundary</span><strong>{selected.boundaryDefined ? "Polygon recorded" : "Requires definition"}</strong></div><div><span>Monitoring plots</span><strong>{selected.monitoringPlots}</strong></div><div className="detail-grid__wide"><span>Access notes</span><p>{selected.accessNotes}</p></div><div className="detail-grid__wide"><MapPanel compact /></div></div>}</Modal><SiteFormModal open={creating} onClose={()=>setCreating(false)}/>
  </div>;
}
