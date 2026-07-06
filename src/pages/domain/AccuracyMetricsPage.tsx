import { PageHeader, useApp, pct } from "./shared";

export function AccuracyMetricsPage() {
  const { speciesReferences, treeObservations, validationSessions } = useApp();
  const totalTrees = treeObservations.length;
  const reviewedTrees = treeObservations.filter((tree) => !["unvalidated", "needs_validation"].includes(tree.validationStatus));
  const matchedTrees = reviewedTrees.filter((tree) => tree.validationStatus === "matched").length;
  const meanDetection = totalTrees ? treeObservations.reduce((sum, tree) => sum + tree.detectionConfidence, 0) / totalTrees : 0;
  const meanClassification = totalTrees ? treeObservations.reduce((sum, tree) => sum + tree.classificationConfidence, 0) / totalTrees : 0;
  const validationTotals = validationSessions.reduce(
    (totals, session) => ({
      matched: totals.matched + session.matched,
      falsePositive: totals.falsePositive + session.falsePositive,
      falseNegative: totals.falseNegative + session.falseNegative,
      corrected: totals.corrected + session.corrected,
    }),
    { matched: 0, falsePositive: 0, falseNegative: 0, corrected: 0 },
  );
  const precisionDenominator = validationTotals.matched + validationTotals.falsePositive;
  const recallDenominator = validationTotals.matched + validationTotals.falseNegative;
  const metrics = [
    { id: "reviewed", label: "Reviewed tree observations", value: reviewedTrees.length.toString(), sampleSize: totalTrees, notes: "Rows marked matched, corrected, false positive, or false negative." },
    { id: "agreement", label: "Species agreement", value: reviewedTrees.length ? pct((matchedTrees / reviewedTrees.length) * 100) : "No samples", sampleSize: reviewedTrees.length, notes: "Matched observations divided by reviewed tree observations." },
    { id: "detection", label: "Mean detection confidence", value: pct(meanDetection), sampleSize: totalTrees, notes: "Average confidence from stored tree observations." },
    { id: "classification", label: "Mean classification confidence", value: pct(meanClassification), sampleSize: totalTrees, notes: "Average species-classification confidence from stored results." },
    { id: "precision", label: "Validation precision", value: precisionDenominator ? pct((validationTotals.matched / precisionDenominator) * 100) : "No samples", sampleSize: precisionDenominator, notes: "Ground-truth matched records over matched plus false positives." },
    { id: "recall", label: "Validation recall", value: recallDenominator ? pct((validationTotals.matched / recallDenominator) * 100) : "No samples", sampleSize: recallDenominator, notes: "Ground-truth matched records over matched plus false negatives." },
  ];
  const maxSpeciesCount = Math.max(1, ...speciesReferences.map((species) => treeObservations.filter((tree) => tree.finalSpecies === species.scientificName).length));
  return <div className="page"><PageHeader eyebrow="accuracy_metrics · validation evidence" title="Accuracy Metrics" description="Evaluate detection, classification, canopy height, and age approximation performance against field samples." /><section className="metric-grid">{metrics.map((m) => <article className="panel metric-card" key={m.id}><span>{m.label}</span><strong>{m.value}</strong><small>Sample size: {m.sampleSize}</small><p>{m.notes}</p></article>)}</section><section className="panel"><div className="panel__header"><div><span className="eyebrow">Evaluation coverage</span><h3>Validation sample composition</h3></div></div><div className="horizontal-bars">{speciesReferences.map((s) => { const count = treeObservations.filter((tree) => tree.finalSpecies === s.scientificName).length; return <div key={s.id}><span><em>{s.scientificName}</em><b>{count} samples</b></span><i><span style={{ width: `${(count / maxSpeciesCount) * 100}%` }} /></i></div>; })}</div></section></div>;
}
