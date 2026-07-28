import { BarChart3, Check, ClipboardCheck, RotateCcw, ScanSearch, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { RowActionsMenu } from "../../components/common/RowActionsMenu";
import { getRoleDashboardSummary, type RoleDashboardSummary } from "../../services/dashboardSummaryService";
import { supabase } from "../../services/supabaseClient";
import { workflowService } from "../../services/workflowService";

const value = (record: Record<string, unknown>, key: string) => String(record[key] ?? "—");

export function ValidationDashboardPage() {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [summary, setSummary] = useState<RoleDashboardSummary | null>(null);
  const [metrics, setMetrics] = useState<Record<string, number>>({});
  const [confidence, setConfidence] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const [queue, dashboard, accuracy, flags] = await Promise.all([
        workflowService.pendingFlights(),
        getRoleDashboardSummary(),
        supabase.from("accuracy_metrics").select("metric_code,metric_value").order("computed_at", { ascending: false }).limit(40),
        supabase.from("confidence_review_flags").select("result_type,status").in("status", ["open", "in_review"]),
      ]);
      if (accuracy.error) throw accuracy.error;
      if (flags.error) throw flags.error;
      setRows(queue); setSummary(dashboard);
      setMetrics(Object.fromEntries((accuracy.data ?? []).map((item) => [item.metric_code, Number(item.metric_value)])));
      setConfidence((flags.data ?? []).reduce<Record<string, number>>((totals, item) => {
        totals[item.result_type] = (totals[item.result_type] ?? 0) + 1; return totals;
      }, {}));
      setError("");
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "Validation evidence unavailable");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const decide = async (id: string, decision: string) => {
    const reason = decision === "approved_for_processing" ? "Operational data quality accepted." : window.prompt("Reason required") ?? "";
    if (!reason) return;
    try { await workflowService.reviewFlight(id, decision, reason); await load(); }
    catch (failure: unknown) { setError(failure instanceof Error ? failure.message : "Review failed"); }
  };
  const metric = (...keys: string[]) => {
    const found = keys.map((key) => metrics[key]).find((item) => item !== undefined);
    return found === undefined ? "Not evaluated" : found < 1 ? `${(found * 100).toFixed(1)}%` : found.toFixed(2);
  };

  return <div className="page validation-dashboard-page">
    <PageHeader eyebrow="Environmental Specialist" title="Validation Dashboard" description="Flight-quality review, confidence queues, ground-truth matching, accuracy evidence, species references, and validation reports."/>
    {error && <section className="enterprise-error"><div><strong>Validation workspace could not be fully loaded</strong><p>{error}</p></div><Button onClick={() => void load()} variant="outline">Retry</Button></section>}
    <section className="enterprise-metric-grid">
      <article className="enterprise-metric-card"><span>Pending flight approvals</span><strong>{rows.length}</strong><p>Review and recapture decisions</p></article>
      <article className="enterprise-metric-card"><span>Open confidence review</span><strong>{Object.values(confidence).reduce((sum, count) => sum + count, 0)}</strong><p>Detection, species, height, and age</p></article>
      <article className="enterprise-metric-card"><span>Validation matches</span><strong>{summary?.validation.matches ?? "—"}</strong><p>{summary?.validation.sessions ?? 0} active/visible sessions</p></article>
      <article className="enterprise-metric-card"><span>Validated tree records</span><strong>{summary?.results.validated ?? "—"}</strong><p>{summary?.results.low_confidence ?? 0} low-confidence detections</p></article>
    </section>

    <section className="validation-insight-grid">
      <article className="panel"><header><span className="section-kicker">Confidence review</span><ScanSearch/></header>
        <div className="dashboard-pipeline-bars">{["detection", "species", "height", "age"].map((kind) => <div key={kind}><span>{kind}</span><i><b style={{ width: `${Math.min(100, (confidence[kind] ?? 0) * 12)}%` }}/></i><strong>{confidence[kind] ?? 0}</strong></div>)}</div>
        <Link to="/environment/confidence">Open confidence queue</Link>
      </article>
      <article className="panel"><header><span className="section-kicker">Accuracy evidence</span><BarChart3/></header>
        <dl className="accuracy-metric-list"><div><dt>Detection precision</dt><dd>{metric("detection_precision", "precision")}</dd></div><div><dt>Detection recall</dt><dd>{metric("detection_recall", "recall")}</dd></div><div><dt>Species accuracy</dt><dd>{metric("species_accuracy", "accuracy")}</dd></div><div><dt>Height RMSE</dt><dd>{metric("height_rmse", "rmse")}</dd></div><div><dt>Age MAE</dt><dd>{metric("age_mae", "mae")}</dd></div></dl>
      </article>
      <article className="panel"><header><span className="section-kicker">Ground truth and reports</span><ClipboardCheck/></header>
        <strong className="validation-total">{summary?.validation.sessions ?? 0}</strong><p>validation sessions linked to visible mission work</p>
        <div className="validation-links"><Link to="/environment/validation">Ground-truth records</Link><Link to="/environment/species">Species and growth models</Link><Link to="/environment/reports">Validation reports ({summary?.reports ?? 0})</Link></div>
      </article>
    </section>

    <section className="panel table-panel"><div className="panel__header"><div><span className="section-kicker">Separation of duties enforced</span><h3>Flight review work queue</h3></div></div>
      <div className="table-scroll"><table><thead><tr><th>Flight</th><th>Mission/site</th><th>Pilot</th><th>Review status</th><th>Actions</th></tr></thead><tbody>
        {rows.map((row) => { const flight = row.flight as Record<string, unknown>; const flightId = value(flight, "flight_session_id"); const sortie = value(flight, "sortie_code"); return <tr key={flightId}><td><strong>{sortie}</strong></td><td>{value(row, "mission_code")}<small className="table-subtext">{value(row, "site_name")}</small></td><td>{value(row, "pilot_name")}</td><td>{value(flight, "review_status")}</td><td><RowActionsMenu label={`Actions for ${sortie}`} actions={[
          { icon: Check, label: "Approve for processing", onSelect: () => decide(flightId, "approved_for_processing"), tone: "success" },
          { icon: RotateCcw, label: "Request recapture", onSelect: () => decide(flightId, "needs_recapture") },
          { icon: X, label: "Reject flight", onSelect: () => decide(flightId, "rejected"), tone: "danger" },
        ]}/></td></tr>; })}
        {!rows.length && <tr><td colSpan={5}><div className="table-empty"><strong>No flights await review</strong><span>Submitted flights and recapture decisions will appear here.</span></div></td></tr>}
      </tbody></table></div>
    </section>
  </div>;
}
