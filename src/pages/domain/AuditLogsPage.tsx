import { AuditLog, Empty, PageHeader, Toolbar, auditService, useEffect, useState } from "./shared";
import { formatDateTime } from "../../utils/date";

export function AuditLogsPage() {
  const [query, setQuery] = useState("");
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    auditService.list().then(setLogs).catch(() => undefined).finally(() => setLoading(false));
  }, []);

  const rows = logs.filter((log) =>
    `${log.user} ${log.action} ${log.record} ${log.entity}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="page">
      <PageHeader
        description="Trace mission, upload, AI, validation, reporting, account, and settings activity."
        eyebrow="audit_logs - immutable activity trail"
        title="Audit Logs & System Activity"
      />
      <Toolbar query={query} setQuery={setQuery} placeholder="Search user, action, record, or entity" />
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
              ) : rows.map((log) => (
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
        <Empty show={!loading && !rows.length} />
      </section>
    </div>
  );
}
