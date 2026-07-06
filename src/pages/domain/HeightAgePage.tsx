import { AlertTriangle, PageHeader, useApp, pct, Empty } from "./shared";

export function HeightAgePage() {
  const { treeObservations, growthModels } = useApp();
  const estimates = treeObservations.map((tree) => {
    const model = growthModels.find((item) => item.name.toLowerCase().includes(tree.finalSpecies.split(" ")[0]?.toLowerCase() ?? ""));
    return {
      ...tree,
      confidence: (tree.detectionConfidence + tree.classificationConfidence) / 2,
      growthModel: model?.name ?? `${tree.finalSpecies || "Species"} height-growth reference`,
      sourceDataset: tree.sourceImage || tree.flightCode,
    };
  });
  return <div className="page"><PageHeader eyebrow="canopy_height_estimations · age_estimations" title="Canopy Height & Age Estimates" description="Review height measurements and species-specific age approximations. Age values are estimates, not exact biological ages." /><section className="notice notice--warning"><AlertTriangle size={20} /><div><strong>Interpretation guidance</strong><p>Estimated Age and Age Range depend on canopy height, predicted species, regional growth models, and recorded assumptions.</p></div></section><section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Tree / species</th><th>Canopy height</th><th>Method / source</th><th>Height confidence</th><th>Estimated age</th><th>Age range</th><th>Growth model used</th><th>Confidence</th></tr></thead><tbody>{estimates.map((e) => <tr key={e.id}><td><strong>{e.treeCode}</strong><small className="table-subtext"><em>{e.finalSpecies}</em></small></td><td>{e.finalHeight} m</td><td>Recorded observation<small className="table-subtext">{e.sourceDataset}</small></td><td>{pct(e.detectionConfidence)}</td><td>Approx. {e.estimatedAge} years</td><td>{e.ageRange}</td><td>{e.growthModel}<small className="table-subtext">Basis: current tree observation</small></td><td className={e.confidence < 70 ? "confidence-low" : ""}>{pct(e.confidence)}</td></tr>)}</tbody></table></div><Empty show={!estimates.length} /></section><section className="panel"><div className="panel__header"><div><span className="eyebrow">Approximation basis</span><h3>Model assumptions</h3></div></div><p>{estimates.length ? "Values are derived from stored tree observations and configured growth references." : "No tree observations have been recorded yet."}</p></section></div>;
}
