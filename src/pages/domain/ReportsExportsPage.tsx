import { FileText, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { TablePagination } from "../../components/common/TablePagination";
import { useApp } from "../../context/AppContext";
import { useTablePagination } from "../../hooks/useTablePagination";
import { formatDateTime } from "../../utils/date";

export function ReportsExportsPage() {
  const { dataLoading, missions, reports, surveySites } = useApp();
  const [query, setQuery] = useState("");

  const rows = useMemo(() => reports.filter((report) => {
    const mission = missions.find((item) => item.id === report.missionId);
    const site = surveySites.find((item) => item.id === report.siteId);
    return `${report.title} ${report.type} ${report.status} ${mission?.code ?? ""} ${site?.name ?? ""}`
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  }), [missions, query, reports, surveySites]);
  const pagination = useTablePagination(rows);

  return (
    <div className="page">
      <PageHeader
        description="Review report records returned by the MangroScan API. Report authoring, generation, approval, export history, and downloads are not yet implemented by the backend."
        eyebrow="RPT-01 · Laravel API"
        title="Reports"
      />

      <section className="panel">
        <div className="empty-state">
          <FileText aria-hidden="true" size={28} />
          <strong>Report actions are Under Construction</strong>
          <span>RPT-02 through RPT-06 and EXP-01 through EXP-03 are unavailable. This page is read-only.</span>
        </div>
      </section>

      <section className="panel toolbar">
        <div className="toolbar__search">
          <Search size={17} />
          <input
            aria-label="Search reports"
            onChange={(event) => { setQuery(event.target.value); pagination.resetPage(); }}
            placeholder="Search title, type, status, mission, or site"
            value={query}
          />
        </div>
      </section>

      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Report</th>
                <th>Type</th>
                <th>Mission</th>
                <th>Site</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {dataLoading ? (
                <tr><td colSpan={6}>Loading report records...</td></tr>
              ) : pagination.visibleRows.map((report) => (
                <tr key={report.id}>
                  <td><strong>{report.title}</strong><br /><small>{report.id}</small></td>
                  <td>{report.type.replaceAll("_", " ")}</td>
                  <td>{missions.find((mission) => mission.id === report.missionId)?.code ?? report.missionId ?? "—"}</td>
                  <td>{surveySites.find((site) => site.id === report.siteId)?.name ?? report.siteId ?? "—"}</td>
                  <td><StatusBadge status={report.status} /></td>
                  <td>{report.createdAt ? formatDateTime(report.createdAt) : "—"}</td>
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
        {!dataLoading && !rows.length ? <div className="empty-state">No report records match this view.</div> : null}
      </section>
    </div>
  );
}
