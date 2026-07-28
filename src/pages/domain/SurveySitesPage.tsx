import { Link } from "react-router-dom";
import { APP_ROLE } from "../../lib/authz";
import { TablePagination } from "../../components/common/TablePagination";
import { RowActionsMenu } from "../../components/common/RowActionsMenu";
import { useTablePagination } from "../../hooks/useTablePagination";
import {
  Button,
  Empty,
  Eye,
  MapPanel,
  Modal,
  PageHeader,
  Plus,
  SiteFormModal,
  StatusBadge,
  Toolbar,
  canManageSitesMissions,
  useApp,
  useAuth,
  useState,
  type SurveySite,
} from "./shared";

export function SurveySitesPage() {
  const { surveySites } = useApp();
  const { profile } = useAuth();
  const canEditSites = canManageSitesMissions(profile?.role);
  const researcher = profile?.role === APP_ROLE.researcher;
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SurveySite | null>(null);
  const [creating, setCreating] = useState(false);
  const rows = surveySites.filter((site) =>
    `${site.name} ${site.code} ${site.city} ${site.province}`.toLowerCase().includes(query.toLowerCase()),
  );
  const pagination = useTablePagination(rows);

  return <div className="page">
    <PageHeader
      actions={canEditSites
        ? researcher
          ? <Link className="button button--primary" to="/research/sites/new"><Plus size={17}/> Add Survey Site</Link>
          : <Button icon={<Plus size={17}/>} onClick={() => setCreating(true)}>Add Survey Site</Button>
        : undefined}
      description="Register mangrove monitoring areas, boundaries, plots, and site access permissions."
      eyebrow="survey_sites · site_boundaries · monitoring_plots"
      title="Survey Site Management"
    />
    <Toolbar
      placeholder="Search sites, codes, or locations"
      query={query}
      setQuery={(value) => {
        setQuery(value);
        pagination.resetPage();
      }}
    />
    <section className="panel table-panel">
      <div className="table-scroll">
        <table>
          <thead><tr><th>Survey site</th><th>Location</th><th>Area</th><th>Boundary / plots</th><th>Environment</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{pagination.visibleRows.map((site) => <tr key={site.id}>
            <td><span className="table-primary"><span><strong>{site.name}</strong><small>{site.code}</small></span></span></td>
            <td>{site.barangay}<small className="table-subtext">{site.city}, {site.province}</small></td>
            <td>{site.areaHectares} ha</td>
            <td>{site.boundaryDefined ? "Defined" : "Pending"}<small className="table-subtext">{site.monitoringPlots} monitoring plots</small></td>
            <td>{site.environmentType}</td>
            <td><StatusBadge status={site.status}/></td>
            <td><RowActionsMenu label={`Actions for ${site.name}`} actions={[researcher
              ? { href: `/research/sites/${site.id}`, icon: Eye, label: "View site" }
              : { icon: Eye, label: "View site", onSelect: () => setSelected(site) }
            ]}/></td>
          </tr>)}</tbody>
        </table>
      </div>
      <TablePagination
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
        page={pagination.page}
        pageSize={pagination.pageSize}
        total={rows.length}
      />
      <Empty show={!rows.length}/>
    </section>
    <Modal onClose={() => setSelected(null)} open={Boolean(selected)} title={selected?.name || "Site details"}>
      {selected && <div className="detail-grid">
        <div><span>Site code</span><strong>{selected.code}</strong></div>
        <div><span>Access permission</span><strong>{selected.accessPermission}</strong></div>
        <div><span>Boundary</span><strong>{selected.boundaryDefined ? "Polygon recorded" : "Requires definition"}</strong></div>
        <div><span>Monitoring plots</span><strong>{selected.monitoringPlots}</strong></div>
        <div className="detail-grid__wide"><span>Access notes</span><p>{selected.accessNotes}</p></div>
        <div className="detail-grid__wide"><MapPanel compact/></div>
      </div>}
    </Modal>
    {!researcher && <SiteFormModal onClose={() => setCreating(false)} open={creating}/>}
  </div>;
}
