import{ArrowRight}from"lucide-react";import{Link}from"react-router-dom";import type{ModelFamilySummary}from"../../services/aiManagementService";
const ROUTES:Record<string,string>={tree_detector:"tree-detection",species_classifier:"species-classification",height_estimator:"canopy-height",age_estimator:"age-approximation"};
const pct=(v:number|null)=>v==null?"Not evaluated":`${(v*100).toFixed(1)}%`;
export function ModelFamilyHealthCard({family,index}:{family:ModelFamilySummary;index:number}){const readiness=family.deployed_count?Math.max(12,100-(family.failed_runs*15)):25;return <article className={`model-family-card model-family-card--${index+1}`}>
<header><span className="section-kicker">{family.model_type.replaceAll("_"," ")}</span><span className={`status-badge ${family.deployed_count?"status-badge--active":"status-badge--pending"}`}>{family.deployed_count?"Deployed":"Needs deployment"}</span></header>
<h2>{family.label}</h2><div className="family-hero-metric"><strong>{family.result_count.toLocaleString()}</strong><span>linked analytical results</span></div>
<div className="family-metric-strip"><span><small>Models</small><strong>{family.model_count}</strong></span><span><small>Version</small><strong>{family.deployed_version??"—"}</strong></span><span><small>{family.model_type.includes("height")||family.model_type.includes("age")?"RMSE":"F1"}</small><strong>{family.rmse!=null?family.rmse.toFixed(2):pct(family.f1)}</strong></span></div>
<div className="family-health"><div><span>Pipeline readiness</span><strong>{readiness}%</strong></div><i><span style={{width:`${readiness}%`}}/></i></div>
<div className="family-sparkline" aria-label="Synthetic summary trend">{[42,58,51,73,68,82,readiness].map((v,i)=><i key={i} style={{height:`${v}%`}}/>)}</div>
<footer><span>{family.low_confidence} low-confidence · {family.failed_runs} failed runs</span><Link to={`/admin/ai-models/${ROUTES[family.model_type]}`}>Open family <ArrowRight size={14}/></Link></footer></article>}
