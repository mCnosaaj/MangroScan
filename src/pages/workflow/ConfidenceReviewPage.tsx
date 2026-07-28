import { AlertTriangle, CheckCircle2, ClipboardCheck, FileImage, Flag, MapPinned, RefreshCw, UserRoundCheck, XCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ResearcherValidationSessionForm } from "../../components/validation/ResearcherValidationSessionForm";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { TablePagination } from "../../components/common/TablePagination";
import { SpatialWorkspaceMap, type SpatialLayer } from "../../components/maps/SpatialWorkspaceMap";
import {
  validationWorkflowService,
  type ConfidenceQueue,
  type ConfidenceReviewRecord,
  type ConfidenceStatus,
  type ValidationScopes,
} from "../../services/validationWorkflowService";

const RESULT_LABELS: Record<string, string> = {
  detection: "Tree Detection",
  species: "Species Classification",
  height: "Canopy Height",
  age: "Age Approximation",
  count: "Tree Count",
};

const confidence = (value: number | null) => value == null ? "Not scored" : `${(value * 100).toFixed(1)}%`;
const pretty = (value: unknown) => {
  if (value == null || value === "") return "Not available";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
};
const positive = (value: string | null, fallback: number) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

export function ConfidenceReviewPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [scopes, setScopes] = useState<ValidationScopes | null>(null);
  const [queue, setQueue] = useState<ConfidenceQueue | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [note, setNote] = useState("");
  const [assignee, setAssignee] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creatingSession, setCreatingSession] = useState(false);

  const missionId = params.get("mission") ?? "";
  const flightId = params.get("flight") ?? "";
  const resultType = params.get("type") ?? "";
  const status = params.get("status") ?? "";
  const severity = params.get("severity") ?? "";
  const page = positive(params.get("page"), 1);
  const pageSize = positive(params.get("pageSize"), 25);
  const mission = scopes?.missions.find((item) => item.mission_id === missionId);

  const updateParams = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    if (!Object.prototype.hasOwnProperty.call(changes, "page")) next.delete("page");
    setParams(next);
  };

  const loadScopes = useCallback(async () => {
    try {
      setScopes(await validationWorkflowService.scopes());
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "Validation scopes are unavailable.");
    }
  }, []);

  const loadQueue = useCallback(async () => {
    if (!missionId) {
      setQueue(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const payload = await validationWorkflowService.confidenceQueue({
        missionId,
        flightId: flightId || undefined,
        resultType: resultType || undefined,
        status: status || undefined,
        severity: severity || undefined,
        page,
        pageSize,
      });
      setQueue(payload);
      setSelectedId((current) => payload.records.some((record) => record.result_id === current)
        ? current
        : payload.records[0]?.result_id ?? "");
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "The confidence queue could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [flightId, missionId, page, pageSize, resultType, severity, status]);

  useEffect(() => { void loadScopes(); }, [loadScopes]);
  useEffect(() => { void loadQueue(); }, [loadQueue]);

  const selected = queue?.records.find((record) => record.result_id === selectedId) ?? null;
  useEffect(() => {
    setNote(selected?.review_note ?? selected?.reason ?? "");
    setAssignee(selected?.assigned_to ?? "");
  }, [selected]);

  const layers = useMemo<SpatialLayer[]>(() => queue ? [{
    id: "tree",
    label: "Low-confidence result locations",
    features: queue.map.features,
  }] : [], [queue]);

  const saveAction = async (nextStatus: ConfidenceStatus, extras: Record<string, unknown> = {}) => {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      await validationWorkflowService.saveConfidenceFlag({
        mission_id: selected.mission_id,
        flight_session_id: selected.flight_session_id,
        tree_observation_id: selected.tree_observation_id,
        source_result_id: selected.result_id,
        result_type: selected.result_type,
        status: nextStatus,
        review_note: note,
        assigned_to: assignee || null,
        reason: nextStatus === "awaiting_field_validation" ? note || "Field verification required." : undefined,
        dismissed_reason: nextStatus === "dismissed" ? note : undefined,
        resolution_notes: nextStatus === "resolved" ? note || "Reviewed and accepted." : undefined,
        ...extras,
      });
      await loadQueue();
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "Review action could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return <div className="page confidence-review-page">
    <PageHeader
      eyebrow="Researcher · Confidence review"
      title="Mission-Aware Confidence Review"
      description="Triage low-confidence detection, species, height, age, and count results without changing model confidence scores or original predictions."
    />

    {error && <section className="enterprise-error"><div><strong>Confidence workflow needs attention</strong><p>{error}</p></div><Button icon={<RefreshCw size={15}/>} onClick={() => void loadQueue()} variant="outline">Retry</Button></section>}

    <section className="panel validation-scope-panel" aria-label="Confidence review filters">
      <div><span className="section-kicker">Review scope</span><h2>Choose mission evidence</h2></div>
      <div className="validation-filter-grid">
        <label><span>Mission <b>*</b></span><select aria-label="Confidence mission" value={missionId} onChange={(event) => updateParams({ mission: event.target.value, flight: null })}>
          <option value="">Select mission</option>
          {scopes?.missions.map((item) => <option key={item.mission_id} value={item.mission_id}>{item.mission_code} · {item.mission_title}</option>)}
        </select></label>
        <label><span>Flight</span><select aria-label="Confidence flight" disabled={!mission} value={flightId} onChange={(event) => updateParams({ flight: event.target.value })}>
          <option value="">All mission flights</option>
          {mission?.flights.map((item) => <option key={item.flight_session_id} value={item.flight_session_id}>{item.flight_code}</option>)}
        </select></label>
        <label><span>Result type</span><select aria-label="Confidence result type" value={resultType} onChange={(event) => updateParams({ type: event.target.value })}>
          <option value="">All five result families</option>
          {Object.entries(RESULT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label><span>Severity</span><select aria-label="Confidence severity" value={severity} onChange={(event) => updateParams({ severity: event.target.value })}>
          <option value="">All severities</option><option value="critical">Critical</option><option value="high">High</option><option value="moderate">Moderate</option>
        </select></label>
        <label><span>Review status</span><select aria-label="Confidence status" value={status} onChange={(event) => updateParams({ status: event.target.value })}>
          <option value="">All statuses</option>
          {["open","assigned","in_review","awaiting_field_validation","resolved","dismissed"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
        </select></label>
      </div>
    </section>

    {!missionId && <section className="analysis-mission-selection">
      <div className="analysis-selection-copy"><AlertTriangle/><div><span className="section-kicker">Mission required</span><h2>Select a mission to review</h2><p>The queue never combines unrelated organizations or missions.</p></div></div>
      <div className="analysis-mission-grid">{scopes?.missions.map((item) => <article className="panel analysis-mission-card" key={item.mission_id}>
        <header><span>{item.site_name}</span><StatusBadge status={item.mission_status}/></header>
        <h3>{item.mission_title}</h3><p>{item.mission_code} · {item.flights.length} flights</p>
        <Button onClick={() => updateParams({ mission: item.mission_id })}>Review mission</Button>
      </article>)}</div>
    </section>}

    {missionId && <>
      {loading && <div className="analysis-loading" role="status">Loading confidence evidence from Supabase…</div>}
      {queue && !loading && <>
        <section className="confidence-summary-grid">
          <article><span>Review candidates</span><strong>{queue.summary.total}</strong><small>Below 80% or explicitly flagged</small></article>
          <article className="is-critical"><span>Critical</span><strong>{queue.summary.critical}</strong><small>Below 50% or unscored</small></article>
          <article className="is-high"><span>High priority</span><strong>{queue.summary.high}</strong><small>50–64.9%</small></article>
          <article><span>Awaiting field work</span><strong>{queue.summary.awaiting_field_validation}</strong><small>Linked to validation</small></article>
        </section>

        <section className="confidence-group-strip" aria-label="Queue groups">
          {queue.groups.map((group) => <button key={`${group.result_type}-${group.severity}-${group.review_status}`} type="button" onClick={() => updateParams({ type: group.result_type, severity: group.severity, status: group.review_status })}>
            <span>{RESULT_LABELS[group.result_type]}</span><strong>{group.count}</strong><small>{group.severity} · {group.review_status.replaceAll("_", " ")}</small>
          </button>)}
        </section>

        <section className="confidence-workspace">
          <div className="panel confidence-queue-panel">
            <div className="panel__header"><div><span className="section-kicker">Grouped queue</span><h2>{queue.context.mission_code} results</h2></div></div>
            <div className="confidence-result-list" data-testid="confidence-result-list">
              {queue.records.map((record) => <button
                aria-current={selectedId === record.result_id ? "true" : undefined}
                className={selectedId === record.result_id ? "active" : ""}
                data-result-id={record.result_id}
                key={record.result_id}
                onClick={() => setSelectedId(record.result_id)}
                type="button"
              >
                <span className={`confidence-severity confidence-severity--${record.severity}`}>{record.severity}</span>
                <strong>{record.tree_code ?? RESULT_LABELS[record.result_type]}</strong>
                <small>{RESULT_LABELS[record.result_type]} · {record.flight_code ?? "Mission summary"}</small>
                <b>{confidence(record.confidence)}</b>
                <StatusBadge status={record.review_status}/>
              </button>)}
              {!queue.records.length && <div className="contextual-empty"><CheckCircle2/><strong>No results match these filters</strong><p>Change the queue filters or select another flight.</p></div>}
            </div>
            <TablePagination page={page} pageSize={pageSize} total={queue.total_count} onPageChange={(next) => updateParams({ page: String(next) })} onPageSizeChange={(next) => updateParams({ pageSize: String(next), page: null })}/>
          </div>

          <div className="confidence-map-column">
            <section className="panel"><div className="panel__header"><div><span className="section-kicker">Spatial triage</span><h2>Result locations</h2></div><MapPinned/></div>
              <SpatialWorkspaceMap height={480} layers={layers} onFeatureClick={(feature) => setSelectedId(String(feature.properties?.result_id ?? ""))}/>
            </section>
          </div>

          <div className="panel confidence-inspector" data-testid="confidence-inspector">
            {selected ? <ConfidenceInspector
              assignee={assignee}
              note={note}
              record={selected}
              saving={saving}
              scopes={scopes}
              onAssignee={setAssignee}
              onNote={setNote}
              onAction={saveAction}
              onStartValidation={() => setCreatingSession(true)}
            /> : <div className="contextual-empty"><Flag/><strong>Select a review candidate</strong><p>Its source, model provenance, AI output, and related validation records appear here.</p></div>}
          </div>
        </section>
      </>}
    </>}

    <Modal description="Create mission-scoped field work directly from the selected confidence flag." onClose={() => setCreatingSession(false)} open={creatingSession && Boolean(selected && scopes)} size="lg" title="Start Field Validation">
      {selected && scopes && <ResearcherValidationSessionForm
        compact
        defaultFlightId={selected.flight_session_id ?? ""}
        defaultMissionId={selected.mission_id}
        flagId={selected.flag_id ?? undefined}
        onCreated={(sessionId) => navigate(`/research/validation/${sessionId}`)}
        scopes={scopes}
      />}
    </Modal>
  </div>;
}

function ConfidenceInspector({
  record,
  note,
  assignee,
  scopes,
  saving,
  onNote,
  onAssignee,
  onAction,
  onStartValidation,
}: {
  record: ConfidenceReviewRecord;
  note: string;
  assignee: string;
  scopes: ValidationScopes | null;
  saving: boolean;
  onNote: (value: string) => void;
  onAssignee: (value: string) => void;
  onAction: (status: ConfidenceStatus) => Promise<void>;
  onStartValidation: () => void;
}) {
  return <>
    <header className="confidence-inspector__header">
      <div><span className={`confidence-severity confidence-severity--${record.severity}`}>{record.severity}</span><h2>{record.tree_code ?? RESULT_LABELS[record.result_type]}</h2><p>{record.mission_code} · {record.flight_code ?? "Mission-wide"}</p></div>
      <strong>{confidence(record.confidence)}</strong>
    </header>
    <section className="confidence-source-card"><FileImage/><div><span>Source image</span><strong>{record.source_file_name ?? "No source media linked"}</strong><small>{record.source_storage_path ?? "Complete media ingestion to expose the source image."}</small></div></section>
    <dl className="confidence-provenance">
      <div><dt>Result family</dt><dd>{RESULT_LABELS[record.result_type]}</dd></div>
      <div><dt>Model</dt><dd>{record.model_name ?? "Not linked"}</dd></div>
      <div><dt>Model version</dt><dd>{record.version_label ?? "Not linked"}</dd></div>
      <div><dt>Model run</dt><dd>{record.model_run_id ?? "Not linked"}</dd></div>
      <div><dt>Processing job</dt><dd>{record.processing_job_id ?? "Not linked"}</dd></div>
      <div><dt>Current status</dt><dd><StatusBadge status={record.review_status}/></dd></div>
    </dl>
    <details open><summary>AI output</summary><pre>{pretty(record.ai_output)}</pre></details>
    <details><summary>Alternative and related outputs</summary><pre>{pretty(record.related_outputs)}</pre></details>
    <details><summary>Geometry evidence</summary><pre>{pretty({ bounding_box: record.bounding_box, crown_geometry: record.crown_geometry, location: record.location })}</pre></details>
    <label className="field"><span>Review note / dismissal reason</span><textarea rows={4} value={note} onChange={(event) => onNote(event.target.value)} placeholder="Explain the scientific or workflow decision."/></label>
    <label className="field"><span>Assign to Environmental Specialist or Researcher</span><select value={assignee} onChange={(event) => onAssignee(event.target.value)}>
      <option value="">Unassigned</option>
      {scopes?.assignees.map((person) => <option key={person.user_id} value={person.user_id}>{person.full_name || person.email} · {person.role_code.replaceAll("_", " ")}</option>)}
    </select></label>
    <div className="confidence-actions">
      <Button disabled={saving} icon={<CheckCircle2 size={15}/>} onClick={() => void onAction("resolved")}>Mark reviewed</Button>
      <Button disabled={saving} icon={<Flag size={15}/>} onClick={() => void onAction("awaiting_field_validation")} variant="outline">Flag for validation</Button>
      <Button disabled={saving || !note.trim()} onClick={() => void onAction("in_review")} variant="outline">Save note</Button>
      <Button disabled={saving || !assignee} icon={<UserRoundCheck size={15}/>} onClick={() => void onAction("assigned")} variant="outline">Assign</Button>
      <Button disabled={saving} icon={<ClipboardCheck size={15}/>} onClick={onStartValidation} variant="outline">Start validation</Button>
      <Button disabled={saving || !note.trim()} icon={<XCircle size={15}/>} onClick={() => void onAction("dismissed")} variant="danger">Dismiss with reason</Button>
      {record.tree_observation_id && <Link className="button button--ghost button--md" to={`/results/trees/${record.tree_observation_id}?tab=validation`}>Open tree detail</Link>}
    </div>
    <p className="immutable-evidence-note"><strong>Immutable evidence:</strong> confidence and original model outputs cannot be edited here. Corrections are recorded in validation evidence.</p>
  </>;
}
