import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { validationWorkflowService, type ValidationScopes } from "../../services/validationWorkflowService";
import { Button } from "../common/Button";
import { RichTextEditor } from "../common/RichTextEditor";

interface Props {
  scopes: ValidationScopes;
  defaultMissionId?: string;
  defaultFlightId?: string;
  flagId?: string;
  compact?: boolean;
  onCreated?: (sessionId: string) => void;
  onCancel?: () => void;
}

export function ResearcherValidationSessionForm({
  scopes,
  defaultMissionId = "",
  compact = false,
  onCreated,
  onCancel,
}: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = location.pathname.startsWith("/environment") ? "/environment/validation" : "/research/validation";

  const [missionId, setMissionId] = useState(defaultMissionId);
  const [plotId, setPlotId] = useState("");
  const [method, setMethod] = useState("ground_survey");
  const [assignee, setAssignee] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (defaultMissionId) setMissionId(defaultMissionId);
  }, [defaultMissionId]);

  const mission = useMemo(
    () => scopes.missions.find((item) => item.mission_id === missionId),
    [missionId, scopes.missions]
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const created = await validationWorkflowService.createSession({
        mission_id: missionId,
        site_id: mission?.site_id,
        plot_id: plotId || null,
        method,
        validated_by: assignee,
        validation_date: date,
        notes,
      });
      const sessionId = String(created.validation_session_id);
      onCreated?.(sessionId);
      if (!onCreated) navigate(`${basePath}/${sessionId}`);
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "Validation session could not be created.");
    } finally {
      setSaving(false);
    }
  };

  const formContent = (
    <form className={compact ? "space-y-4" : "form-grid"} onSubmit={submit} data-testid="validation-session-form">
      {error && (
        <div className="form-group form-group--full">
          <section className="enterprise-error" role="alert">
            <div>
              <strong>Session creation failed</strong>
              <p>{error}</p>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 1: SCOPE */}
      <div className="form-group form-group--full validation-section-heading">
        <span className="section-kicker">1. Scope & Target Selection</span>
      </div>

      <div className="form-group">
        <label htmlFor="form-mission">
          Survey Mission <span style={{ color: "var(--red)" }}>*</span>
        </label>
        <select
          id="form-mission"
          aria-label="Validation mission"
          required
          value={missionId}
          onChange={(event) => {
            setMissionId(event.target.value);
            setPlotId("");
          }}
        >
          <option value="">Select mission...</option>
          {scopes.missions.map((item) => (
            <option key={item.mission_id} value={item.mission_id}>
              {item.mission_code} · {item.mission_title}
            </option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <label htmlFor="form-plot">
          Monitoring Plot <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(Optional)</span>
        </label>
        <select
          id="form-plot"
          aria-label="Validation plot"
          disabled={!mission}
          value={plotId}
          onChange={(event) => setPlotId(event.target.value)}
        >
          <option value="">Whole mission / all plots</option>
          {mission?.plots.map((plot) => (
            <option key={plot.plot_id} value={plot.plot_id}>
              {plot.plot_code} · {plot.name}
            </option>
          ))}
        </select>
      </div>

      {/* SECTION 2: PARAMETERS */}
      <div className="form-group form-group--full validation-section-heading">
        <span className="section-kicker">2. Session Parameters</span>
      </div>

      <div className="form-group">
        <label htmlFor="form-method">
          Validation Method <span style={{ color: "var(--red)" }}>*</span>
        </label>
        <select
          id="form-method"
          required
          value={method}
          onChange={(event) => setMethod(event.target.value)}
        >
          <option value="ground_survey">Ground survey</option>
          <option value="expert_review">Expert review</option>
          <option value="sample_plot">Sample plot</option>
        </select>
      </div>

      <div className="form-group">
        <label htmlFor="form-assignee">
          Assigned Validator <span style={{ color: "var(--red)" }}>*</span>
        </label>
        <select
          id="form-assignee"
          required
          value={assignee}
          onChange={(event) => setAssignee(event.target.value)}
        >
          <option value="">Select accountable validator...</option>
          {scopes.assignees.map((person) => (
            <option key={person.user_id} value={person.user_id}>
              {person.full_name || person.email} ({person.role_code.replaceAll("_", " ")})
            </option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <label htmlFor="form-date">
          Field Validation Date <span style={{ color: "var(--red)" }}>*</span>
        </label>
        <input
          id="form-date"
          required
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      </div>

      {/* SECTION 3: NOTES */}
      <div className="form-group form-group--full validation-section-heading">
        <span className="section-kicker">3. Planning & Field Protocol</span>
      </div>

      <div className="form-group form-group--full">
        <label htmlFor="form-notes">Field Plan & Protocol Notes</label>
        <RichTextEditor
          ariaLabel="Field Plan & Notes"
          compact
          id="form-notes"
          maxLength={10_000}
          onChange={setNotes}
          placeholder="Specify validation targets, access conditions, weather parameters, or evidence requirements…"
          value={notes}
        />
      </div>

      {/* ACTIONS */}
      <div className="modal-actions form-group--full">
        <Button type="button" variant="outline" onClick={onCancel || (() => navigate(basePath))}>
          Cancel
        </Button>
        <Button disabled={saving || !missionId || !assignee} type="submit" loading={saving}>
          {saving ? "Creating Session…" : "Create Validation Session"}
        </Button>
      </div>
    </form>
  );

  if (compact) {
    return formContent;
  }

  return (
    <section className="panel">
      <div className="panel__header">
        <div>
          <h2>Configure Validation Session</h2>
          <p>The selected mission determines the spatial study site and canonical tree observations.</p>
        </div>
      </div>
      {formContent}
    </section>
  );
}
