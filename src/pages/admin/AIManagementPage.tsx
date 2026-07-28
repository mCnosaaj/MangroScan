import { Bot, Filter, Plus, Workflow } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "../../components/common/PageHeader";
import { ModelFamilyHealthCard } from "../../components/visualizations/ModelFamilyHealthCard";
import { getAIManagementOverview, type AIManagementSnapshot } from "../../services/aiManagementService";

const ORDER = ["tree_detector", "species_classifier", "height_estimator", "age_estimator"];

export function AIManagementPage() {
  const [data, setData] = useState<AIManagementSnapshot | null>(null);
  const [error, setError] = useState("");
  const [family, setFamily] = useState("all");
  useEffect(() => {
    void getAIManagementOverview().then(setData)
      .catch((failure: unknown) => setError(failure instanceof Error ? failure.message : "AI health unavailable"));
  }, []);
  const families = useMemo(() => (data?.families ?? [])
    .filter((item) => family === "all" || item.model_type === family)
    .sort((a, b) => ORDER.indexOf(a.model_type) - ORDER.indexOf(b.model_type)), [data, family]);

  return <div className="page ai-management-page">
    <PageHeader
      eyebrow="Administration · AI operations"
      title="AI Models and Processing"
      description="MangroScan uses separate, traceable model families for detection, species, canopy height, and approximate age."
      actions={<div className="page-header__actions">
        <Link className="button button--primary" to="/admin/ai-models/registry?create=1"><Plus size={16}/>Register AI Model</Link>
        <Link className="button button--outline" to="/admin/processing-jobs"><Workflow size={16}/>View Processing Jobs</Link>
      </div>}
    />
    <section className="ai-global-filters" aria-label="AI management filters">
      <Filter size={17}/>
      <label><span>Survey site</span><select><option>All sites</option></select></label>
      <label><span>Mission</span><select><option>All missions</option></select></label>
      <label><span>Model family</span><select value={family} onChange={(event) => setFamily(event.target.value)}>
        <option value="all">All families</option>
        {data?.families.map((item) => <option key={item.model_type} value={item.model_type}>{item.label}</option>)}
      </select></label>
      <label><span>Deployment</span><select><option>All states</option><option>Deployed</option><option>Needs deployment</option></select></label>
      <label><span>Date range</span><select><option>All time</option><option>Last 30 days</option></select></label>
    </section>
    {error && <section className="enterprise-error"><Bot/><div><strong>AI management data could not be loaded</strong><p>{error}. Confirm your AI administration permission and retry.</p></div></section>}
    <section className="model-family-grid">
      {families.map((item, index) => <ModelFamilyHealthCard family={item} index={index} key={item.model_type}/>)}
      {!error && !data && [1, 2, 3, 4].map((index) => <div className="model-family-card loading-card" key={index}/>)}
    </section>
    <section className="ai-pipeline-summary">
      <article className="panel"><span className="section-kicker">Processing health</span><h2>{data?.jobs.completed ?? 0} completed jobs</h2>
        <div className="pipeline-segments"><i style={{ flex: data?.jobs.completed || 1 }}/><i className="running" style={{ flex: data?.jobs.running || .1 }}/><i className="failed" style={{ flex: data?.jobs.failed || .1 }}/></div>
        <p>{data?.jobs.running ?? 0} running · {data?.jobs.failed ?? 0} failed · {data?.jobs.total ?? 0} total</p>
      </article>
      <article className="panel"><span className="section-kicker">Training readiness</span><h2>{data?.datasets.filter((item) => item.status === "ready").length ?? 0} ready datasets</h2>
        <div className="dataset-readiness-bars">{data?.datasets.slice(0, 5).map((item) => <div key={item.id}><span>{item.name}</span><i><b style={{ width: `${item.total ? item.approved / item.total * 100 : 0}%` }}/></i><strong>{item.approved}/{item.total}</strong></div>)}</div>
      </article>
    </section>
  </div>;
}
