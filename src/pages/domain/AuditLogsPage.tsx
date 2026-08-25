import { AuditLog, Empty, PageHeader, Toolbar, auditService, useEffect, useState } from "./shared";
import { formatDateTime } from "../../utils/date";
import { TablePagination } from "../../components/common/TablePagination";
import { useTablePagination } from "../../hooks/useTablePagination";

export function AuditLogsPage() {
  const [query, setQuery] = useState("");
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    auditService.list()
      .then((items) => { setLogs(items); setError(""); })
      .catch((failure) => setError(failure instanceof Error ? failure.message : "Could not load the audit trail."))
      .finally(() => setLoading(false));
  }, []);

  const rows = logs.filter((log) =>
    `${log.user} ${log.action} ${log.record} ${log.entity}`.toLowerCase().includes(query.toLowerCase()),
  );
  const pagination = useTablePagination(rows);

  return (
    <div className="page">
      <PageHeader
        description="Search the immutable audit trail returned by the MangroScan API. AUD-02 detail remains in backend testing and is not available to frontend clients."
        eyebrow="AUD-01 · Laravel API"
        title="Audit Logs & System Activity"
      />
      {error ? <section className="panel"><div className="empty-state">{error}</div></section> : null}
      <Toolbar query={query} setQuery={(value) => { setQuery(value); pagination.resetPage(); }} placeholder="Search user, action, record, or entity" />
      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>User</th>
                <th>Action</th>
                <th>Affected record</th>
                <th>Entity / table</th>
                <th>Source</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}>Loading audit trail...</td></tr>
              ) : pagination.visibleRows.map((log) => (
                <tr key={log.id}>
                  <td>{formatDateTime(log.timestamp)}</td>
                  <td>{log.user}</td>
                  <td>{log.action}</td>
                  <td>{log.record}</td>
                  <td><code>{log.entity}</code></td>
                  <td>{log.ip}</td>
                  <td>{log.change}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination page={pagination.page} pageSize={pagination.pageSize} total={rows.length} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} />
        <Empty show={!loading && !rows.length} />
      </section>
    </div>
  );
}
