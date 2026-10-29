import { Link, useNavigate } from "react-router-dom";
import { Edit3, Eye, Trash2 } from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "../../lib/queryClient";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";
import { surveySitesService } from "../../services/surveySitesService";
import { APP_ROLE } from "../../lib/authz";
import { TablePagination } from "../../components/common/TablePagination";
import { RowActionsMenu } from "../../components/common/RowActionsMenu";
import { ConfirmDeleteModal } from "../../components/common/ConfirmDeleteModal";
import { ViewToggle, useCollectionView } from "../../components/common/ViewToggle";
import { useTablePagination } from "../../hooks/useTablePagination";
import {
  Button,
  Empty,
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
  const navigate = useNavigate();
  const { showToast } = useApp();
  const { profile } = useAuth();
  const canEditSites = Boolean(profile?.permissions.includes("sites.manage") || canManageSitesMissions(profile?.role));
  const canDeleteSites = Boolean(
    profile?.permissions.includes("sites.delete") ||
    profile?.permissions.includes("sites.manage") ||
    profile?.role === APP_ROLE.systemAdministrator
  );
  const researcher = profile?.role === APP_ROLE.researcher;

  const { data: surveySites = [], isLoading } = useQuery({
    queryKey: queryKeys.sites.entities({ per_page: 100, include: "boundaries,plots" }),
    queryFn: () => surveySitesService.list(),
    staleTime: STALE_TIME.REFERENCE,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => surveySitesService.remove(id),
    onSuccess: (_, id) => {
      const site = (Array.isArray(surveySites) ? surveySites : []).find((s) => s.id === id);
      showToast(`${site?.name ?? "Survey site"} removed successfully.`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.sites.all });
    },
    onError: (failure: unknown) => {
      showToast(failure instanceof Error ? failure.message : "Could not remove survey site.", "error");
    },
  });

  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SurveySite | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingSite, setEditingSite] = useState<SurveySite | null>(null);
  const [deletingSite, setDeletingSite] = useState<SurveySite | null>(null);
  const [view, setView] = useCollectionView("survey-sites");

  const safeSites = Array.isArray(surveySites) ? surveySites : [];
  const rows = safeSites.filter((site) =>
    `${site.name ?? ""} ${site.code ?? ""} ${site.city ?? ""} ${site.province ?? ""}`.toLowerCase().includes(query.toLowerCase()),
  );
  const pagination = useTablePagination(rows);

  const getSiteActions = (site: SurveySite) => [
    researcher
      ? { href: `/research/sites/${site.id}`, icon: Eye, label: "View site" }
      : { icon: Eye, label: "View details", onSelect: () => setSelected(site) },
    {
      icon: Edit3,
      label: "Edit site",
      disabled: !canEditSites,
      title: canEditSites ? undefined : "Requires sites.manage permission",
      onSelect: () => setEditingSite(site),
    },
    {
      icon: Trash2,
      label: "Delete site",
      tone: "danger" as const,
      disabled: !canDeleteSites,
      title: canDeleteSites ? undefined : "Requires sites.delete permission",
      onSelect: () => setDeletingSite(site),
    },
  ];

  return (
    <div className="page">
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
      >
        <ViewToggle onChange={setView} value={view}/>
      </Toolbar>
      {view === "list" ? (
        <section className="panel table-panel">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Survey site</th>
                  <th>Location</th>
                  <th>Area</th>
                  <th>Boundary / plots</th>
                  <th>Environment</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagination.visibleRows.map((site) => (
                  <tr
                    key={site.id}
                    data-clickable="true"
                    onClick={() => {
                      if (researcher) navigate(`/research/sites/${site.id}`);
                      else setSelected(site);
                    }}
                  >
                    <td>
                      <span className="table-primary">
                        <span>
                          <strong>{site.name}</strong>
                          <small>{site.code}</small>
                        </span>
                      </span>
                    </td>
                    <td>
                      {site.barangay}
                      <small className="table-subtext">{site.city}, {site.province}</small>
                    </td>
                    <td>{site.areaHectares} ha</td>
                    <td>
                      {site.boundaryDefined ? "Defined" : "Pending"}
                      <small className="table-subtext">{site.monitoringPlots} monitoring plots</small>
                    </td>
                    <td>{site.environmentType}</td>
                    <td><StatusBadge status={site.status}/></td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <RowActionsMenu
                        label={`Actions for ${site.name}`}
                        actions={getSiteActions(site)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePagination
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            page={pagination.page}
            pageSize={pagination.pageSize}
            total={rows.length}
          />
          <Empty show={!isLoading && !rows.length}/>
        </section>
      ) : pagination.visibleRows.length ? (
        <section className="collection-grid" aria-label="Survey sites grid">
          {pagination.visibleRows.map((site) => (
            <article className="collection-card collection-card--site" key={site.id}>
              <div className="collection-card__header">
                <div>
                  <span className="collection-card__code">{site.code}</span>
                  <h2>{site.name}</h2>
                </div>
                <StatusBadge status={site.status}/>
              </div>
              <p className="collection-card__summary">{site.barangay}, {site.city}, {site.province}</p>
              <dl className="collection-card__facts">
                <div><dt>Area</dt><dd>{site.areaHectares} ha</dd></div>
                <div><dt>Boundary</dt><dd>{site.boundaryDefined ? "Defined" : "Pending"}</dd></div>
                <div><dt>Monitoring plots</dt><dd>{site.monitoringPlots}</dd></div>
                <div><dt>Environment</dt><dd>{site.environmentType}</dd></div>
              </dl>
              <div className="collection-card__footer" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                {researcher
                  ? <Link className="button button--outline button--sm" to={`/research/sites/${site.id}`}>View site</Link>
                  : <Button onClick={() => setSelected(site)} size="sm" variant="outline">View site</Button>}
                <RowActionsMenu
                  label={`Actions for ${site.name}`}
                  actions={getSiteActions(site)}
                />
              </div>
            </article>
          ))}
          <div className="collection-grid__pagination">
            <TablePagination
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
              page={pagination.page}
              pageSize={pagination.pageSize}
              total={rows.length}
            />
          </div>
        </section>
      ) : (
        <section className="contextual-empty">
          <strong>No survey sites match this view</strong>
          <p>Clear the search or register a survey site.</p>
        </section>
      )}

      {/* Detail Modal */}
      <Modal onClose={() => setSelected(null)} open={Boolean(selected)} title={selected?.name || "Site details"}>
        {selected && (
          <div className="detail-grid">
            <div><span>Site code</span><strong>{selected.code}</strong></div>
            <div><span>Access permission</span><strong>{selected.accessPermission}</strong></div>
            <div><span>Boundary</span><strong>{selected.boundaryDefined ? "Polygon recorded" : "Requires definition"}</strong></div>
            <div><span>Monitoring plots</span><strong>{selected.monitoringPlots}</strong></div>
            <div className="detail-grid__wide"><span>Access notes</span><p>{selected.accessNotes}</p></div>
            <div className="detail-grid__wide"><MapPanel compact/></div>
          </div>
        )}
      </Modal>

      {/* Add Site Modal */}
      {!researcher && <SiteFormModal onClose={() => setCreating(false)} open={creating}/>}

      {/* Edit Site Modal */}
      <SiteFormModal
        onClose={() => setEditingSite(null)}
        open={Boolean(editingSite)}
        site={editingSite}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        itemName={deletingSite?.name}
        itemType="Survey Site"
        onClose={() => setDeletingSite(null)}
        onConfirm={async () => {
          if (deletingSite) {
            await deleteMutation.mutateAsync(deletingSite.id);
          }
        }}
        open={Boolean(deletingSite)}
        warningMessage="This survey site will be soft-deleted. The site cannot be deleted if active missions are currently planned or in-progress."
      />
    </div>
  );
}
