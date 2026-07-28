import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { validationWorkflowService, type ValidationScopes } from "../../services/validationWorkflowService";
import { Button } from "../common/Button";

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
  defaultFlightId = "",
  flagId,
  compact = false,
  onCreated,
  onCancel,
}: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = location.pathname.startsWith("/environment") ? "/environment/validation" : "/research/validation";

  const [missionId, setMissionId] = useState(defaultMissionId);
  const [flightId, setFlightId] = useState(defaultFlightId);
  const [plotId, setPlotId] = useState("");
  const [sessionName, setSessionName] = useState("Mission ground-truth validation");
  const [method, setMethod] = useState("targeted_low_confidence_review");
  const [assignee, setAssignee] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (defaultMissionId) setMissionId(defaultMissionId);
    if (defaultFlightId) setFlightId(defaultFlightId);
  }, [defaultFlightId, defaultMissionId]);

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
        flight_session_id: flightId || null,
        plot_id: plotId || null,
        session_name: sessionName,
        validation_method: method,
        assigned_to: assignee || null,
        validation_date: date,
        notes,
        flag_id: flagId || null,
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
          : "bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6"
      }
      data-testid="validation-session-form"
      onSubmit={submit}
    >
      {!compact && (
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-semibold text-slate-900">Create Validation Session</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Establish ground-truth parameters, scope, and assign operational targets.
          </p>
        </div>
      )}

      {error && (
        <div className="flex gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm" role="alert">
          <svg className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
          </svg>
          <div>
            <strong className="font-semibold block text-red-900">Session creation failed</strong>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* SECTION 1: SCOPE */}
      <fieldset className="space-y-3">
        <legend className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
          1. Scope & Target Selection
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="form-mission" className="block text-sm font-medium text-slate-700 mb-1">
              Mission <span className="text-red-500">*</span>
            </label>
            <select
              id="form-mission"
              aria-label="Validation mission"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              required
              value={missionId}
              onChange={(event) => {
                setMissionId(event.target.value);
                setFlightId("");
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
            <label htmlFor="form-flight" className="block text-sm font-medium text-slate-700 mb-1">
              Flight
            </label>
            <select
              id="form-flight"
              aria-label="Validation flight"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
              disabled={!mission}
              value={flightId}
              onChange={(event) => setFlightId(event.target.value)}
            >
              <option value="">All mission flights</option>
              {mission?.flights.map((flight) => (
                <option key={flight.flight_session_id} value={flight.flight_session_id}>
                  {flight.flight_code} · {flight.review_status}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">Optional flight-level focus</p>
          </div>

          <div>
            <label htmlFor="form-plot" className="block text-sm font-medium text-slate-700 mb-1">
              Monitoring Plot
            </label>
            <select
              id="form-plot"
              aria-label="Validation plot"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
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
            <p className="mt-1 text-xs text-slate-500">Optional spatial boundary</p>
          </div>
        </div>
      </fieldset>

      {/* SECTION 2: PARAMETERS */}
      <fieldset className="space-y-3">
        <legend className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
          2. Session Parameters
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="form-session-name" className="block text-sm font-medium text-slate-700 mb-1">
              Session Name <span className="text-red-500">*</span>
            </label>
            <input
              id="form-session-name"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              required
              value={sessionName}
              onChange={(event) => setSessionName(event.target.value)}
            />
          </div>

          <div>
            <label htmlFor="form-method" className="block text-sm font-medium text-slate-700 mb-1">
              Validation Method <span className="text-red-500">*</span>
            </label>
            <select
              id="form-method"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              required
              value={method}
              onChange={(event) => setMethod(event.target.value)}
            >
              <option value="targeted_low_confidence_review">Targeted low-confidence review</option>
              <option value="transect_gnss_matching">Transect and GNSS matching</option>
              <option value="plot_census">Monitoring-plot census</option>
              <option value="canopy_height_measurement">Canopy-height measurement</option>
            </select>
          </div>

          <div>
            <label htmlFor="form-assignee" className="block text-sm font-medium text-slate-700 mb-1">
              Assigned Validator <span className="text-red-500">*</span>
            </label>
            <select
              id="form-assignee"
              aria-label="Assigned validator"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              required
              value={assignee}
              onChange={(event) => setAssignee(event.target.value)}
            >
              <option value="">Select researcher or specialist...</option>
              {scopes.assignees.map((person) => (
                <option key={person.user_id} value={person.user_id}>
                  {person.full_name || person.email} ({person.role_code.replaceAll("_", " ")})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="form-date" className="block text-sm font-medium text-slate-700 mb-1">
              Validation Date <span className="text-red-500">*</span>
            </label>
            <input
              id="form-date"
              type="date"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
        </div>
      </fieldset>

      {/* SECTION 3: NOTES */}
      <fieldset className="space-y-3">
        <legend className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
          3. Planning & Context
        </legend>
        <div>
          <label htmlFor="form-notes" className="block text-sm font-medium text-slate-700 mb-1">
            Field Plan & Notes
          </label>
          <textarea
            id="form-notes"
            rows={3}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 placeholder:text-slate-400"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Specify validation targets, access conditions, weather parameters, or evidence requirements..."
          />
        </div>
      </fieldset>

      {/* ACTIONS */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button disabled={saving || !missionId || !assignee} type="submit">
          {saving ? "Creating Session…" : "Create Validation Session"}
        </Button>
      </div>
    </form>
  );
}