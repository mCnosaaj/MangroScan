import { Plus, useState, Button, PageHeader, StatusBadge, ValidationSessionFormModal, useApp, useAuth, canManageAiResults, canManageValidation, label, pct } from "./shared";

export function FieldValidationPage() {
  const { treeObservations, validationSessions, groundTruthRecords, correctTreeValidation } = useApp();
  const [creating, setCreating] = useState(false);
  const { profile } = useAuth();
  const canCreateValidation = canManageValidation(profile?.role);
  const canReviewAi = canManageAiResults(profile?.role);

  return (
    <div className="page">
      <PageHeader
        eyebrow="validation_sessions - ground_truth_records - validation_matches"
        title="Field Validation & Ground Truth"
        description="Match field measurements with AI observations, confirm object-level labels, and record false positives, false negatives, or corrections."
        actions={canCreateValidation ? <Button icon={<Plus size={17} />} onClick={() => setCreating(true)}>Create Validation Session</Button> : undefined}
      />
      <section className="validation-session-grid">{validationSessions.map((session) => (
        <article className="panel" key={session.id}>
          <div><span className="eyebrow">{session.id} - {session.plot}</span><StatusBadge status={session.status} /></div>
          <h3>{session.site}</h3>
          <p>{session.missionCode} - {session.method}</p>
          <dl><div><dt>Ground truth</dt><dd>{session.groundTruthRecords}</dd></div><div><dt>Matched</dt><dd>{session.matched}</dd></div><div><dt>False + / -</dt><dd>{session.falsePositive} / {session.falseNegative}</dd></div><div><dt>Corrected</dt><dd>{session.corrected}</dd></div></dl>
          <small>{session.validatedBy} - {session.date}</small>
        </article>
      ))}</section>
      <section className="panel table-panel">
        <div className="panel__header"><div><span className="eyebrow">Ground-truth comparison</span><h2>AI result review queue</h2></div></div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Tree observation</th><th>AI species</th><th>Ground location</th><th>Height</th><th>Match status</th><th>Decision</th></tr></thead>
            <tbody>{treeObservations.map((tree) => (
              <tr key={tree.id}>
                <td>{tree.treeCode}</td>
                <td><em>{tree.finalSpecies}</em><small className="table-subtext">{pct(tree.classificationConfidence)} confidence</small></td>
                <td>{tree.location}</td>
                <td>{tree.finalHeight} m</td>
                <td><StatusBadge status={tree.validationStatus} /></td>
                <td>{canReviewAi ? (
                  <select aria-label={`Validation decision for ${tree.treeCode}`} value={tree.validationStatus} onChange={(event) => correctTreeValidation(tree.id, event.target.value)}>
                    <option value="unvalidated">Unvalidated</option>
                    <option value="matched">Matched</option>
                    <option value="false_positive">False positive</option>
                    <option value="false_negative">False negative</option>
                    <option value="corrected">Corrected</option>
                  </select>
                ) : label(tree.validationStatus)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      <section className="panel table-panel">
        <div className="panel__header"><div><span className="eyebrow">object-level evidence</span><h2>Ground-truth records</h2></div></div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Field code</th><th>Species</th><th>Decision</th><th>Location</th><th>Measurement</th><th>Evidence notes</th></tr></thead>
            <tbody>{groundTruthRecords.map((record) => (
              <tr key={record.id}>
                <td><strong>{record.fieldCode || record.id}</strong><small className="table-subtext">{record.validationSessionId || "No session linked"}</small></td>
                <td><em>{record.species}</em><small className="table-subtext">{record.commonName}</small></td>
                <td><StatusBadge status={record.decision} /></td>
                <td>{record.latitude != null && record.longitude != null ? `${record.latitude}, ${record.longitude}` : "Image/object linked"}</td>
                <td>{record.heightM ? `${record.heightM} m height` : "No height"}<small className="table-subtext">{record.crownDiameterM ? `${record.crownDiameterM} m crown` : ""}</small></td>
                <td>{record.evidenceNotes || "No notes"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      <ValidationSessionFormModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
