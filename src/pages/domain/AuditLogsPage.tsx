import { Eye } from "lucide-react";
import type { AuditLogResource } from "../../api/governance";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { AuditLog, Empty, PageHeader, Toolbar, auditService, useEffect, useState } from "./shared";
import { formatDateTime } from "../../utils/date";
import { TablePagination } from "../../components/common/TablePagination";
import { useTablePagination } from "../../hooks/useTablePagination";

export function AuditLogsPage() {
  const [query, setQuery] = useState("");
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<AuditLogResource>();
  const [detailLoading, setDetailLoading] = useState("");

  useEffect(() => {
    auditService.list()
      .then((items) => { setLogs(items); setError(""); })
      .catch((failure) => setError(failure instanceof Error ? failure.message : "Could not load the audit trail."))
      .finally(() => setLoading(false));
  }, []);

  const inspect = async (id: string) => {
    setDetailLoading(id);
    setError("");
    try { setDetail(await auditService.detail(id)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Could not load the audit event detail."); }
    finally { setDetailLoading(""); }
  };

  const rows = logs.filter((log) =>
    `${log.user} ${log.action} ${log.record} ${log.entity}`.toLowerCase().includes(query.toLowerCase()),
  );
  const pagination = useTablePagination(rows);

  return (
    <div className="page">
      <PageHeader
        description="Search the immutable audit trail and inspect server-recorded before-and-after evidence without changing it."
        eyebrow="System Audit"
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
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8}>Loading audit trail...</td></tr>
              ) : pagination.visibleRows.map((log) => (
                <tr key={log.id} data-clickable="true" onClick={() => void inspect(log.id)}>
                  <td>{formatDateTime(log.timestamp)}</td>
                  <td>{log.user}</td>
                  <td>{log.action}</td>
                  <td>{log.record}</td>
                  <td><code>{log.entity}</code></td>
                  <td>{log.ip}</td>
                  <td>{log.change}</td>
                  <td onClick={(e) => e.stopPropagation()}><Button aria-label={`Inspect audit event ${log.id}`} icon={<Eye size={15}/>} loading={detailLoading === log.id} onClick={() => void inspect(log.id)} size="sm" variant="outline">Inspect</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination page={pagination.page} pageSize={pagination.pageSize} total={rows.length} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} />
        <Empty show={!loading && !rows.length} />
      </section>
      <Modal open={Boolean(detail)} onClose={() => { if (!detailLoading) setDetail(undefined); }} size="lg" title="Audit event detail" description="Immutable request context and field snapshots recorded by the audit system.">
        {detail ? <div className="audit-detail"><dl className="resource-summary-list"><div><dt>Event ID</dt><dd>{detail.audit_log_id}</dd></div><div><dt>Timestamp</dt><dd>{formatDateTime(detail.created_at ?? "")}</dd></div><div><dt>Actor</dt><dd>{detail.user_id ?? "System"}</dd></div><div><dt>Action</dt><dd>{detail.action}</dd></div><div><dt>Record</dt><dd>{detail.table_name} · {detail.record_id ?? "Not recorded"}</dd></div><div><dt>Request</dt><dd>{detail.request_id ?? "Not recorded"}</dd></div><div><dt>IP address</dt><dd>{detail.ip_address ?? "Not recorded"}</dd></div><div><dt>User agent</dt><dd>{detail.user_agent ?? "Not recorded"}</dd></div></dl><div className="audit-snapshot-grid"><section><h3>Before</h3><pre className="code-block"><code>{JSON.stringify(detail.old_values ?? {}, null, 2)}</code></pre></section><section><h3>After</h3><pre className="code-block"><code>{JSON.stringify(detail.new_values ?? {}, null, 2)}</code></pre></section></div></div> : null}
      </Modal>
    </div>
  );
}
