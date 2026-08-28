import { Layers3, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { dashboardApi, type MissionDashboardResource } from "../../api/dashboard";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";

const decimal = (value: string | null, suffix = "") => value === null ? "Not available" : `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}${suffix}`;

export function MissionAnalyticsPage() {
  const { missionId = "" } = useParams();
  const [data, setData] = useState<MissionDashboardResource | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await dashboardApi.mission(missionId)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Mission analytics are unavailable."); }
    finally { setLoading(false); }
  }, [missionId]);
  useEffect(() => { void load(); }, [load]);

  return <div className="page">
    <PageHeader eyebrow="Mission evidence" title="Mission analytics" description="Canonical species, measurement, accuracy, and layer evidence for this mission." actions={<Button disabled={loading} icon={<RefreshCw size={16}/>} onClick={() => void load()} variant="outline">Refresh</Button>}/>
    {error ? <section className="enterprise-error" role="alert"><div><strong>Mission analytics could not be loaded</strong><p>{error} The dashboard snapshot may need an authorized backend refresh.</p></div></section> : null}
    {loading && !data ? <LoadingState label="Loading mission analytics" rows={6}/> : null}
    {data ? <>
      <section aria-label="Mission result counts" className="enterprise-metric-grid">
        <article className="enterprise-metric-card"><span>Trees</span><strong>{data.counts.trees}</strong><p>{data.counts.validated_trees} validated · {data.counts.unvalidated_trees} unvalidated</p></article>
        <article className="enterprise-metric-card"><span>Validation sessions</span><strong>{data.counts.validation_sessions}</strong><p>{data.counts.ground_truth_records} ground-truth records</p></article>
        <article className="enterprise-metric-card"><span>Average height</span><strong>{decimal(data.height.average, " m")}</strong><p>{data.height.sample_size} measured samples</p></article>
        <article className="enterprise-metric-card"><span>Average age</span><strong>{decimal(data.age.average, " years")}</strong><p>{data.age.sample_size} estimated samples</p></article>
      </section>
      <section className="dashboard-preview-grid">
        <article className="panel table-panel"><div className="panel__header"><div><h2>Species composition</h2><p>Canonical final species distribution.</p></div></div><div className="table-scroll"><table><thead><tr><th>Species</th><th>Trees</th><th>Share</th></tr></thead><tbody>
          {data.species.map((item) => <tr key={item.species_id}><td><strong>{item.scientific_name}</strong><small className="table-subtext">{item.common_name ?? "No common name"}</small></td><td>{item.tree_count}</td><td>{decimal(item.percentage, "%")}</td></tr>)}
          {!data.species.length ? <tr><td colSpan={3}><EmptyState compact description="No canonical species results are available for this mission." title="No species evidence"/></td></tr> : null}
        </tbody></table></div></article>
        <article className="panel"><div className="panel__header"><div><h2>Accuracy evidence</h2><p>Latest verified validation metrics.</p></div></div><dl className="resource-summary-list">
          <div><dt>Species accuracy</dt><dd>{decimal(data.accuracy.species_accuracy)}</dd></div><div><dt>Count precision</dt><dd>{decimal(data.accuracy.count_precision)}</dd></div><div><dt>Count recall</dt><dd>{decimal(data.accuracy.count_recall)}</dd></div><div><dt>Count F1</dt><dd>{decimal(data.accuracy.count_f1)}</dd></div><div><dt>Height RMSE</dt><dd>{decimal(data.accuracy.height_rmse, " m")}</dd></div><div><dt>Age MAE</dt><dd>{decimal(data.accuracy.age_mae, " years")}</dd></div>
        </dl></article>
      </section>
      <section className="panel table-panel"><div className="panel__header"><div><h2>Published map layers</h2><p>Safe layer metadata; private storage keys are never exposed.</p></div><Layers3 size={18}/></div><div className="table-scroll"><table><thead><tr><th>Layer</th><th>Type</th><th>Default visibility</th><th>Updated</th></tr></thead><tbody>
        {data.layers.map((layer) => <tr key={layer.layer_id}><td><strong>{layer.layer_name}</strong></td><td>{layer.layer_type.replaceAll("_", " ")}</td><td>{layer.is_visible_default ? "Visible" : "Hidden"}</td><td>{layer.updated_at ? new Date(layer.updated_at).toLocaleString() : "—"}</td></tr>)}
        {!data.layers.length ? <tr><td colSpan={4}><EmptyState compact description="No published visualization layers are available for this mission." title="No layers published"/></td></tr> : null}
      </tbody></table></div></section>
    </> : null}
  </div>;
}
