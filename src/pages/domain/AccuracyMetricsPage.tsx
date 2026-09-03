import { PageHeader, useApp, pct } from "./shared";
import { confidencePercent } from "../../utils/confidence";

export function AccuracyMetricsPage() {
  const { speciesReferences, treeObservations, validationSessions, annotationObjects, groundTruthRecords } = useApp();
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
  const approvedAnnotations = annotationObjects.filter((object) => ["approved", "corrected"].includes(object.reviewStatus)).length;
  const reviewQueue = annotationObjects.filter((object) => ["draft", "review"].includes(object.reviewStatus)).length;
  const groundTruthMatched = groundTruthRecords.filter((record) => record.decision === "matched").length;
  const precisionDenominator = validationTotals.matched + validationTotals.falsePositive;
  const recallDenominator = validationTotals.matched + validationTotals.falseNegative;
  const annotationApprovalRate = annotationObjects.length ? (approvedAnnotations / annotationObjects.length) * 100 : 0;
  const groundTruthAgreement = groundTruthRecords.length ? (groundTruthMatched / groundTruthRecords.length) * 100 : 0;
  const metrics = [
    { id: "reviewed", label: "Reviewed tree observations", value: reviewedTrees.length.toString(), sampleSize: totalTrees, notes: "Rows marked matched, corrected, false positive, or false negative." },
    { id: "agreement", label: "Species agreement", value: reviewedTrees.length ? pct((matchedTrees / reviewedTrees.length) * 100) : "No samples", sampleSize: reviewedTrees.length, notes: "Matched observations divided by reviewed tree observations." },
    { id: "annotation-approval", label: "Approved annotation labels", value: annotationObjects.length ? pct(annotationApprovalRate) : "No labels", sampleSize: annotationObjects.length, notes: `${reviewQueue} labels remain in draft or review state.` },
    { id: "ground-truth", label: "Object-level ground truth", value: groundTruthRecords.length ? pct(groundTruthAgreement) : "No records", sampleSize: groundTruthRecords.length, notes: "Per-object field truth records linked to annotation objects." },
    { id: "detection", label: "Mean detection confidence", value: confidencePercent(meanDetection), sampleSize: totalTrees, notes: "Average confidence from stored tree observations." },
    { id: "classification", label: "Mean classification confidence", value: confidencePercent(meanClassification), sampleSize: totalTrees, notes: "Average species-classification confidence from stored results." },
    { id: "precision", label: "Validation precision", value: precisionDenominator ? pct((validationTotals.matched / precisionDenominator) * 100) : "No samples", sampleSize: precisionDenominator, notes: "Ground-truth matched records over matched plus false positives." },
    { id: "recall", label: "Validation recall", value: recallDenominator ? pct((validationTotals.matched / recallDenominator) * 100) : "No samples", sampleSize: recallDenominator, notes: "Ground-truth matched records over matched plus false negatives." },
  ];
  const maxSpeciesCount = Math.max(1, ...speciesReferences.map((species) => annotationObjects.filter((object) => object.label === species.scientificName).length || treeObservations.filter((tree) => tree.finalSpecies === species.scientificName).length));
  return (
    <div className="page">
      <PageHeader
        eyebrow="accuracy_metrics - validation evidence - annotation quality"
        title="Accuracy Metrics"
        description="Evaluate detection, classification, annotation review, field validation, canopy height, and age approximation performance against field samples."
      />
      <section className="metric-grid">{metrics.map((metric) => (
        <article className="panel metric-card" key={metric.id}>
          <span>{metric.label}</span>
          <strong>{metric.value}</strong>
          <small>Sample size: {metric.sampleSize}</small>
          <p>{metric.notes}</p>
        </article>
      ))}</section>
      <section className="panel">
        <div className="panel__header"><div><span className="eyebrow">Evaluation coverage</span><h2>Validation and annotation sample composition</h2></div></div>
        <div className="horizontal-bars">{speciesReferences.map((species) => {
          const annotationCount = annotationObjects.filter((object) => object.label === species.scientificName).length;
          const observationCount = treeObservations.filter((tree) => tree.finalSpecies === species.scientificName).length;
          const count = annotationCount || observationCount;
          return <div key={species.id}><span><em>{species.scientificName}</em><b>{count} samples</b></span><i><span style={{ width: `${(count / maxSpeciesCount) * 100}%` }} /></i></div>;
        })}</div>
      </section>
    </div>
  );
}
