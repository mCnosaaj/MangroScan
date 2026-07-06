import { ClassifierDisclaimer, PageHeader, StatusBadge, useApp, pct } from "./shared";

export function SpeciesClassificationPage() {
  const { treeObservations, speciesReferences } = useApp();
  const total = treeObservations.length || 1;
  const speciesStats = speciesReferences.map((s) => {
    const count = treeObservations.filter((t) => t.finalSpecies === s.scientificName).length;
    return { ...s, count, percent: Math.round((count / total) * 100) };
  });
  return <div className="page"><PageHeader eyebrow="species_classification_results · mangrove_species" title="Mangrove Species Classification" description="Review ranked species predictions, ecological references, confidence, and validation requirements." />
    <ClassifierDisclaimer />
    <section className="species-summary">{speciesStats.map((s, i) => <article className="panel" key={s.id}><span className="species-swatch" style={{ background: ["#16704d","#128ba0","#e4b75b","#8d6e63"][i % 4] }} /><div><em>{s.scientificName}</em><strong>{s.localName}</strong><small>{s.count.toLocaleString()} classified trees</small></div><b>{s.percent}%</b></article>)}</section><section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Tree</th><th>Predicted species</th><th>Common / local name</th><th>Confidence</th><th>Rank</th><th>Final classification</th><th>Review</th></tr></thead><tbody>{treeObservations.map((t) => <tr key={t.id}><td>{t.treeCode}</td><td><em>{t.finalSpecies}</em></td><td>{t.commonName}</td><td><span className={t.classificationConfidence < 75 ? "confidence-low" : ""}>{pct(t.classificationConfidence)}</span></td><td>#1</td><td>{t.validationStatus === "corrected" ? "Field-corrected" : "AI prediction"}</td><td>{t.classificationConfidence < 75 ? <StatusBadge status="needs_validation" /> : <StatusBadge status="acceptable" />}</td></tr>)}</tbody></table></div></section></div>;
}
