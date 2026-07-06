import { useEffect, useState, PageHeader, auditService, AuditLog, Toolbar, Empty } from "./shared";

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
