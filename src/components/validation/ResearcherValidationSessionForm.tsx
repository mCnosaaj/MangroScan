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

  return (
    <form
      className={
        compact
          ? "space-y-5"
          : "panel form-panel space-y-6"
      }
      data-testid="validation-session-form"
      onSubmit={submit}
    >
      {!compact && (
        <div className="panel__header" style={{ borderBottom: "1px solid var(--border)", paddingBottom: "16px", marginBottom: "20px" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "var(--text)" }}>Create Validation Session</h2>
            <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--text-muted)" }}>
              Establish ground-truth parameters, scope, and assign operational targets.
            </p>
          </div>
        </div>
      )}

      {error && (
        <section className="enterprise-error" role="alert">
          <div>
            <strong>Session creation failed</strong>
            <p>{error}</p>
          </div>
        </section>
      )}

      {/* SECTION 1: SCOPE */}
      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", marginBottom: "12px" }}>
          1. Scope & Target Selection
        </legend>
        <div className="form-grid">
          <div style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="form-mission" style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--text)", marginBottom: "6px" }}>
              Mission <span style={{ color: "var(--red)" }}>*</span>
            </label>
            <select
              id="form-mission"
              aria-label="Validation mission"
              className="app-control"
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

          <div>
            <label htmlFor="form-plot" style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--text)", marginBottom: "6px" }}>
              Monitoring Plot
            </label>
            <select
              id="form-plot"
              aria-label="Validation plot"
              className="app-control"
              disabled={!mission}
              value={plotId}
              onChange={(event) => setPlotId(event.target.value)}
            >
              <option value="">Whole mission / no plot</option>
              {mission?.plots.map((plot) => (
                <option key={plot.plot_id} value={plot.plot_id}>
                  {plot.plot_code} · {plot.name}
                </option>
              ))}
            </select>
            <p style={{ margin: "4px 0 0", fontSize: "11px", color: "var(--text-muted)" }}>Optional spatial boundary</p>
          </div>
        </div>
      </fieldset>

      {/* SECTION 2: PARAMETERS */}
      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", marginBottom: "12px" }}>
          2. Session Parameters
        </legend>
        <div className="form-grid">
          <div>
            <label htmlFor="form-method" style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--text)", marginBottom: "6px" }}>
              Validation Method <span style={{ color: "var(--red)" }}>*</span>
            </label>
            <select
              id="form-method"
              className="app-control"
              required
              value={method}
              onChange={(event) => setMethod(event.target.value)}
            >
              <option value="ground_survey">Ground survey</option>
              <option value="expert_review">Expert review</option>
              <option value="sample_plot">Sample plot</option>
            </select>
          </div>

          <div>
            <label htmlFor="form-assignee" style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--text)", marginBottom: "6px" }}>
              Assigned Validator <span style={{ color: "var(--red)" }}>*</span>
            </label>
            <select
              id="form-assignee"
              className="app-control"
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

          <div>
            <label htmlFor="form-date" style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--text)", marginBottom: "6px" }}>
              Field Validation Date <span style={{ color: "var(--red)" }}>*</span>
            </label>
            <input
              id="form-date"
              className="app-control"
              required
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
        </div>
      </fieldset>

      {/* SECTION 3: NOTES */}
      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", marginBottom: "12px" }}>
          3. Planning & Context
        </legend>
        <div>
          <label htmlFor="form-notes" style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--text)", marginBottom: "8px" }}>
            Field Plan & Notes
          </label>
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
      </fieldset>

      {/* ACTIONS */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "10px", paddingTop: "18px", borderTop: "1px solid var(--border)" }}>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button disabled={saving || !missionId || !assignee} type="submit" loading={saving}>
          {saving ? "Creating Session…" : "Create Validation Session"}
        </Button>
      </div>
    </form>
  );
}
