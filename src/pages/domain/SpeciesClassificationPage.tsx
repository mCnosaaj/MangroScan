import { ClassifierDisclaimer, Empty, PageHeader, StatusBadge, useApp } from "./shared";
import { TARGET_SPECIES } from "../../data/speciesTrainingData";
import { confidencePercent, LOW_CONFIDENCE_THRESHOLD } from "../../utils/confidence";

export function SpeciesClassificationPage() {
  const { treeObservations, speciesReferences, annotationObjects, groundTruthRecords } = useApp();
  const targetSpecies = TARGET_SPECIES.map((target) => {
    const reference = speciesReferences.find((species) => species.scientificName === target.scientificName);
    return {
      id: reference?.id ?? target.scientificName,
      scientificName: target.scientificName,
      commonName: reference?.commonName ?? target.commonName,
      localName: reference?.localName ?? target.localName,
      color: target.color,
    };
  });
  const speciesStats = targetSpecies.map((species) => {
    const classifiedTrees = treeObservations.filter((tree) => tree.finalSpecies === species.scientificName).length;
    const annotatedLabels = annotationObjects.filter((object) => object.label === species.scientificName).length;
    const fieldTruth = groundTruthRecords.filter((record) => record.species === species.scientificName).length;
    const count = classifiedTrees || annotatedLabels || fieldTruth;
    return { ...species, classifiedTrees, annotatedLabels, fieldTruth, count };
  });
  const total = speciesStats.reduce((sum, species) => sum + species.count, 0) || 1;
  const annotationRows = annotationObjects
    .filter((object) => targetSpecies.some((species) => species.scientificName === object.label))
    .map((object) => ({
      id: object.id,
      treeCode: object.treeObservationId ?? object.id.slice(0, 8),
      finalSpecies: object.label,
      commonName: object.commonName,
      classificationConfidence: object.confidence,
      validationStatus: object.reviewStatus,
      source: "Annotation label",
    }));
  const observationRows = treeObservations.map((tree) => ({ ...tree, source: tree.validationStatus === "corrected" ? "Field-corrected" : "Observation label" }));
  const rows = observationRows.length ? observationRows : annotationRows;

  return (
    <div className="page">
      <PageHeader
        eyebrow="species_classification_results - mangrove_species - annotation_labels"
        title="Mangrove Species Classification"
        description="Review manual species labels, annotation-backed class coverage, ecological references, confidence, and validation requirements."
      />
      <ClassifierDisclaimer />
      <section className="species-summary">{speciesStats.map((species) => (
        <article className="panel" key={species.id}>
          <span className="species-swatch" style={{ background: species.color }} />
          <div>
            <em>{species.scientificName}</em>
            <strong>{species.localName}</strong>
            <small>{species.classifiedTrees.toLocaleString()} classified trees · {species.annotatedLabels.toLocaleString()} annotation labels · {species.fieldTruth.toLocaleString()} field truth</small>
          </div>
          <b>{Math.round((species.count / total) * 100)}%</b>
        </article>
      ))}</section>
      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead><tr><th>Tree / object</th><th>Species label</th><th>Common / local name</th><th>Confidence</th><th>Rank</th><th>Final classification</th><th>Review</th></tr></thead>
            <tbody>{rows.map((row) => (
              <tr key={row.id}>
                <td>{row.treeCode}</td>
                <td><em>{row.finalSpecies}</em></td>
                <td>{row.commonName}</td>
                <td><span className={row.classificationConfidence < LOW_CONFIDENCE_THRESHOLD ? "confidence-low" : ""}>{confidencePercent(row.classificationConfidence)}</span></td>
                <td>#1</td>
                <td>{row.source}</td>
                <td>{row.classificationConfidence < LOW_CONFIDENCE_THRESHOLD || ["draft", "review", "needs_validation"].includes(row.validationStatus) ? <StatusBadge status="needs_validation" /> : <StatusBadge status="acceptable" />}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <Empty show={!rows.length} />
      </section>
    </div>
  );
}
