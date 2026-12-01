import { Eye } from "lucide-react";
import type { AuditLogResource } from "../../api/governance";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { Modal } from "../../components/common/Modal";
import { StatusBadge } from "../../components/common/StatusBadge";
import { AuditLog, PageHeader, Toolbar, auditService, useEffect, useState } from "./shared";
import { formatDateTime } from "../../utils/date";
import { TablePagination } from "../../components/common/TablePagination";
import { useTablePagination } from "../../hooks/useTablePagination";

const ACTIVITY_FILTERS = [
  { value: "", label: "All activities" },
  { value: "Create mission", label: "Create mission" },
  { value: "Upload image", label: "Upload image" },
  { value: "Validate detection", label: "Validate detection" },
  { value: "Change role", label: "Change role" },
  { value: "Export report", label: "Export report" },
  { value: "Failed login", label: "Failed login" },
  { value: "Access denied", label: "Access denied" },
] as const;

export function AuditLogsPage() {
  const [query, setQuery] = useState("");
  const [activityFilter, setActivityFilter] = useState("");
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

  const normalizedQuery = query.trim().toLowerCase();
  const rows = logs.filter((log) => {
    if (activityFilter && !(log.actionLabel ?? log.action).toLowerCase().includes(activityFilter.toLowerCase())) {
      return false;
    }
    if (!normalizedQuery) return true;
    const formattedDate = log.timestamp ? formatDateTime(log.timestamp) : "";
    const isoDate = log.timestamp ? log.timestamp.slice(0, 10) : "";
    return `${log.user} ${log.username ?? ""} ${log.action} ${log.actionLabel ?? ""} ${log.outcome ?? ""} ${log.record} ${log.entity} ${formattedDate} ${isoDate}`
      .toLowerCase()
      .includes(normalizedQuery);
  });
  const pagination = useTablePagination(rows);

  return (
    <div className="page">
      <PageHeader
        description="Search the immutable audit trail and inspect server-recorded before-and-after evidence without changing it."
        eyebrow="System Audit"
        title="Audit Logs & System Activity"
      />
      {error ? <section className="panel"><div className="empty-state">{error}</div></section> : null}
      <Toolbar
        query={query}
        setQuery={(value) => { setQuery(value); pagination.resetPage(); }}
        placeholder="Search user, date (YYYY-MM-DD), action, or record"
      >
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: "0.85rem", fontWeight: 500 }}>Activity type</span>
          <select
            aria-label="Filter by activity type"
            value={activityFilter}
            onChange={(e) => { setActivityFilter(e.target.value); pagination.resetPage(); }}
          >
            {ACTIVITY_FILTERS.map((opt) => (
              <option key={opt.value || "all"} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>
      </Toolbar>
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
                <th>Outcome</th>
                <th>Source</th>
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
                  <td>
                    <strong>{log.actionLabel ?? log.action}</strong>
                    {log.actionLabel && log.actionLabel !== log.action ? (
                      <small className="table-subtext"><code>{log.action}</code></small>
                    ) : null}
                  </td>
                  <td>{log.record}</td>
                  <td><code>{log.entity}</code></td>
                  <td>
                    <StatusBadge
                      status={log.outcome === "Denied" ? "denied" : log.outcome === "Failed" ? "failed" : "success"}
                    />
                  </td>
                  <td>{log.ip}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <Button
                      aria-label={`Inspect audit event ${log.id}`}
                      icon={<Eye size={15} />}
                      loading={detailLoading === log.id}
                      onClick={() => void inspect(log.id)}
                      size="sm"
                      variant="outline"
                    >
                      Inspect
                    </Button>
                  </td>
                </tr>
              ))}
              {!loading && !rows.length ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      compact
                      description="Try clearing your search query or selecting a different activity type."
                      title="No log entries found."
                    />
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <TablePagination page={pagination.page} pageSize={pagination.pageSize} total={rows.length} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} />
      </section>
      <Modal open={Boolean(detail)} onClose={() => { if (!detailLoading) setDetail(undefined); }} size="lg" title="Audit event detail" description="Immutable request context and field snapshots recorded by the audit system.">
        {detail ? <div className="audit-detail"><dl className="resource-summary-list"><div><dt>Event ID</dt><dd>{detail.audit_log_id}</dd></div><div><dt>Timestamp</dt><dd>{formatDateTime(detail.created_at ?? "")}</dd></div><div><dt>Actor</dt><dd>{detail.user_id ?? "System"}</dd></div><div><dt>Action</dt><dd>{detail.action}</dd></div><div><dt>Record</dt><dd>{detail.table_name} · {detail.record_id ?? "Not recorded"}</dd></div><div><dt>Request</dt><dd>{detail.request_id ?? "Not recorded"}</dd></div><div><dt>IP address</dt><dd>{detail.ip_address ?? "Not recorded"}</dd></div><div><dt>User agent</dt><dd>{detail.user_agent ?? "Not recorded"}</dd></div></dl><div className="audit-snapshot-grid"><section><h3>Before</h3><pre className="code-block"><code>{JSON.stringify(detail.old_values ?? {}, null, 2)}</code></pre></section><section><h3>After</h3><pre className="code-block"><code>{JSON.stringify(detail.new_values ?? {}, null, 2)}</code></pre></section></div></div> : null}
      </Modal>
    </div>
  );
}
