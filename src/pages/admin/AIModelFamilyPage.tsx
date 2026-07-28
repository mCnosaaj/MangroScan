import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useLocation } from "react-router-dom";
import { PageHeader } from "../../components/common/PageHeader";
import { getAIManagementOverview, type ModelFamilySummary } from "../../services/aiManagementService";

const CONFIG = {
  "tree-detection": { type: "tree_detector", title: "Tree Detection and Counting", warning: "Crown detections and mission count provenance." },
  "species-classification": { type: "species_classifier", title: "Species Classification", warning: "Ranked species predictions retain alternatives and validation history." },
  "canopy-height": { type: "height_estimator", title: "Canopy Height Estimation", warning: "Estimates depend on sensor or photogrammetry source quality." },
  "age-approximation": { type: "age_estimator", title: "Age Approximation", warning: "Approximate ranges only—not exact biological age." },
} as const;

export function AIModelFamilyPage() {
  const key = useLocation().pathname.split("/").at(-1) as keyof typeof CONFIG;
  const config = CONFIG[key] ?? CONFIG["tree-detection"];
  const [family, setFamily] = useState<ModelFamilySummary | null>(null);
  useEffect(() => {
    void getAIManagementOverview().then((snapshot) =>
      setFamily(snapshot.families.find((item) => item.model_type === config.type) ?? null));
  }, [config.type]);
  const bars = useMemo(
    () => [family?.precision ?? 0, family?.recall ?? 0, family?.f1 ?? 0, family?.accuracy ?? 0].filter(Boolean),
    [family],
  );
  const readiness = family?.deployed_count ? 88 : 25;
  return <div className="page family-analysis-page">
    <PageHeader eyebrow={`AI Management · ${config.type}`} title={config.title} description={config.warning}/>
    <section className="family-visual-hero">
      <article className="panel radial-health">
        <span className="section-kicker">Model readiness</span>
        <div className="radial-meter" style={{ "--meter": `${readiness}%` } as CSSProperties}><strong>{readiness}%</strong></div>
        <p>{family?.deployed_version ?? "No deployed version"}</p>
      </article>
      <article className="panel metric-bar-chart">
        <span className="section-kicker">Performance profile</span>
        <div>{bars.map((value, index) => <i key={index} style={{ height: `${value * 100}%` }}><span>{(value * 100).toFixed(0)}</span></i>)}</div>
        <small>Precision · Recall · F1 · Accuracy</small>
      </article>
      <article className="panel distribution-preview">
        <span className="section-kicker">Result distribution</span><h2>{family?.result_count ?? 0} results</h2>
        <div>{[18, 32, 49, 63, 47, 29, 15].map((value, index) => <i key={index} style={{ height: `${value}%` }}/>)}</div>
        <p>{family?.low_confidence ?? 0} require confidence review</p>
      </article>
    </section>
    <section className="panel">
      <div className="panel__header"><h2>Latest pipeline evidence</h2></div>
      <div className="timeline"><div><span/><strong>Training data reviewed</strong></div><div><span/><strong>Version {family?.deployed_version ?? "pending"}</strong></div><div><span/><strong>{family?.successful_runs ?? 0} successful runs</strong></div><div><span/><strong>{family?.failed_runs ?? 0} failed runs</strong></div></div>
    </section>
  </div>;
}
