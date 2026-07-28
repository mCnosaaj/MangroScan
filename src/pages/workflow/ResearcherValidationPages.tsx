import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  LocateFixed,
  Plus,
  RefreshCw,
  Ruler,
  Trees,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import type { Feature } from "geojson";
import { ResearcherValidationSessionForm } from "../../components/validation/ResearcherValidationSessionForm";
import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { GeometryEditorMap } from "../../components/maps/GeometryEditorMap";
import { SpatialWorkspaceMap, type SpatialLayer } from "../../components/maps/SpatialWorkspaceMap";
import type { Coordinate } from "../../services/researcherWorkflowService";
import {
  validationWorkflowService,
  type ValidationDecision,
  type ValidationScopes,
  type ValidationWorkspace,
} from "../../services/validationWorkflowService";

const pct = (value: number | null | undefined) => (value == null ? "—" : `${(value * 100).toFixed(1)}%`);
const measured = (value: number | null | undefined, unit: string) =>
  value == null ? "—" : `${Number(value).toFixed(2)} ${unit}`;

const metricLabel: Record<string, string> = {
  detection_precision: "Detection precision",
  detection_recall: "Detection recall",
  detection_f1: "Detection F1",
  species_accuracy: "Species accuracy",
  height_rmse: "Height RMSE",
  height_mae: "Height MAE",
  age_mae: "Age MAE",
  mean_spatial_error: "Mean spatial error",
};

function useValidationScopes() {
  const [scopes, setScopes] = useState<ValidationScopes | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setScopes(await validationWorkflowService.scopes());
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "Validation sessions are unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { scopes, error, loading, load };
}

export function ResearcherValidationIndexPage() {
  const location = useLocation();
  const basePath = location.pathname.startsWith("/environment")
    ? "/environment/validation"
    : "/research/validation";
  const { scopes, error, loading, load } = useValidationScopes();

  return (
    <div className="space-y-6 p-6 bg-slate-50 min-h-screen">
      <PageHeader
        eyebrow="Researcher · Field validation"
        title="Validation Sessions"
        description="Create mission-scoped field campaigns, collect ground truth, match AI observations, preserve corrections, and recompute accuracy evidence."
        actions={
          <Link
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-[var(--primary)] !text-white rounded-lg shadow-sm transition-colors"
            to={`${basePath}/new`}
          >
            <Plus size={16} /> Create validation session
          </Link>
        }
      />

      {error && (
        <section className="flex items-center justify-between gap-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-sm">
          <div>
            <strong className="font-semibold block text-red-900">Validation sessions could not be loaded</strong>
            <p className="mt-0.5">{error}</p>
          </div>
          <Button onClick={() => void load()} variant="outline">
            Retry
          </Button>
        </section>
      )}

      {loading && (
        <div className="p-12 text-center text-sm text-slate-500" role="status">
          Loading validation sessions from Supabase…
        </div>
      )}

      {!loading && (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {scopes?.sessions.map((session) => (
            <article
              className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between space-y-4 hover:border-slate-300 transition-colors"
              key={session.validation_session_id}
            >
              <div>
                <header className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    {session.site_name}
                  </span>
                  <StatusBadge status={session.status} />
                </header>
                <h2 className="text-base font-semibold text-slate-900">{session.session_name}</h2>
                <p className="text-xs text-slate-500 mt-1">
                  {session.mission_code} · {session.flight_code ?? "All mission flights"}
                </p>

                <dl className="grid grid-cols-2 gap-3 text-xs mt-4 pt-4 border-t border-slate-100">
                  <div>
                    <dt className="text-slate-500">Ground truth</dt>
                    <dd className="font-semibold text-slate-800 mt-0.5">{session.ground_truth_count}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Matches</dt>
                    <dd className="font-semibold text-slate-800 mt-0.5">{session.match_count}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Method</dt>
                    <dd className="font-semibold text-slate-800 mt-0.5 capitalize">
                      {session.validation_method.replaceAll("_", " ")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Assigned</dt>
                    <dd className="font-semibold text-slate-800 mt-0.5">{session.assigned_name}</dd>
                  </div>
                </dl>
              </div>

              <Link
                className="inline-flex items-center justify-between text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline pt-3 border-t border-slate-100"
                to={`${basePath}/${session.validation_session_id}`}
              >
                <span>Open validation workspace</span>
                <ArrowRight size={14} />
              </Link>
            </article>
          ))}

          {!scopes?.sessions.length && (
            <div className="col-span-full bg-white p-12 rounded-xl border border-slate-200 shadow-sm text-center flex flex-col items-center justify-center space-y-3">
              <ClipboardCheck className="w-10 h-10 text-slate-400" />
              <strong className="text-slate-900 font-semibold text-base">No validation sessions yet</strong>
              <p className="text-xs text-slate-500 max-w-sm">
                Create one from a mission or directly from a confidence flag.
              </p>
              <Link
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors mt-2"
                to={`${basePath}/new`}
              >
                Create first session
              </Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export function ResearcherValidationCreatePage() {
  const { scopes, error, loading, load } = useValidationScopes();

  return (
    <div className="space-y-6 p-6 bg-slate-50 min-h-screen">
      <PageHeader
        eyebrow="Researcher · Validation planning"
        title="Create Validation Session"
        description="Select one site-backed mission, an optional flight and plot, a method, assignee, and field date."
      />

      {error && (
        <section className="flex items-center justify-between gap-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-sm">
          <div>
            <strong className="font-semibold block text-red-900">Planning options could not be loaded</strong>
            <p className="mt-0.5">{error}</p>
          </div>
          <Button onClick={() => void load()} variant="outline">
            Retry
          </Button>
        </section>
      )}

      {loading && (
        <div className="p-12 text-center text-sm text-slate-500" role="status">
          Loading mission and field-team options…
        </div>
      )}

      {scopes && !loading && (
        <section className="max-w-3xl mx-auto bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <ResearcherValidationSessionForm scopes={scopes} />
        </section>
      )}
    </div>
  );
}

export function ResearcherValidationWorkspacePage() {
  const { validationSessionId = "" } = useParams();
  const location = useLocation();
  const basePath = location.pathname.startsWith("/environment")
    ? "/environment/validation"
    : "/research/validation";
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState<ValidationWorkspace | null>(null);
  const [scopes, setScopes] = useState<ValidationScopes | null>(null);
  const [selectedObservationId, setSelectedObservationId] = useState("");
  const [selectedGroundId, setSelectedGroundId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [point, setPoint] = useState<Coordinate[]>([]);
  const [fieldCode, setFieldCode] = useState("");
  const [speciesId, setSpeciesId] = useState("");
  const [height, setHeight] = useState("");
  const [age, setAge] = useState("");
  const [diameter, setDiameter] = useState("");
  const [crownDiameter, setCrownDiameter] = useState("");
  const [health, setHealth] = useState("healthy");
  const [isTree, setIsTree] = useState(true);
  const [photoPath, setPhotoPath] = useState("");
  const [notes, setNotes] = useState("");
  const [ageNotes, setAgeNotes] = useState("");

  const [matchNotes, setMatchNotes] = useState("");
  const [acceptedSpecies, setAcceptedSpecies] = useState("");
  const [acceptedHeight, setAcceptedHeight] = useState("");
  const [acceptedAge, setAcceptedAge] = useState("");
  const [correctionPoint, setCorrectionPoint] = useState<Coordinate[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [workspaceData, scopeData] = await Promise.all([
        validationWorkflowService.workspace(validationSessionId),
        validationWorkflowService.scopes(),
      ]);
      setWorkspace(workspaceData);
      setScopes(scopeData);
      setSelectedObservationId((current) =>
        workspaceData.observations.some((item) => item.tree_observation_id === current)
          ? current
          : workspaceData.observations[0]?.tree_observation_id ?? ""
      );
      setSelectedGroundId((current) =>
        workspaceData.ground_truth_records.some((item) => item.ground_truth_id === current)
          ? current
          : workspaceData.ground_truth_records[0]?.ground_truth_id ?? ""
      );
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "The validation workspace could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [validationSessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const observation =
    workspace?.observations.find((item) => item.tree_observation_id === selectedObservationId) ?? null;
  const ground =
    workspace?.ground_truth_records.find((item) => item.ground_truth_id === selectedGroundId) ?? null;

  useEffect(() => {
    if (!observation) return;
    setAcceptedSpecies(observation.species_id ?? "");
    setAcceptedHeight(observation.height_m?.toString() ?? "");
    setAcceptedAge(observation.estimated_age_years?.toString() ?? "");
    setCorrectionPoint([[observation.longitude, observation.latitude]]);
  }, [observation]);

  const contextFeatures = useMemo<Feature[]>(
    () =>
      workspace
        ? [
            ...workspace.layers.site_boundary.features,
            ...workspace.layers.plot.features,
            ...workspace.layers.ai_observations.features,
            ...workspace.layers.ground_truth.features,
          ]
        : [],
    [workspace]
  );

  const mapLayers = useMemo<SpatialLayer[]>(
    () =>
      workspace
        ? [
            { id: "main", label: "Site boundary", features: workspace.layers.site_boundary.features },
            { id: "plot", label: "Monitoring plot", features: workspace.layers.plot.features },
            { id: "tree", label: "AI observations", features: workspace.layers.ai_observations.features },
            { id: "ground_truth", label: "Ground-truth points", features: workspace.layers.ground_truth.features },
            { id: "validation", label: "Match lines", features: workspace.layers.match_lines.features },
            { id: "recapture", label: "False positives", features: workspace.layers.false_positives.features },
            { id: "capture", label: "False negatives", features: workspace.layers.false_negatives.features },
            { id: "species", label: "Corrections", features: workspace.layers.corrections.features },
          ]
        : [],
    [workspace]
  );

  const createGroundTruth = async (event: FormEvent) => {
    event.preventDefault();
    if (!point[0]) return;
    setSaving(true);
    setError("");
    try {
      const created = await validationWorkflowService.createGroundTruth({
        validation_session_id: validationSessionId,
        field_code: fieldCode,
        species_id: speciesId || null,
        longitude: point[0][0],
        latitude: point[0][1],
        height_m: height || null,
        estimated_age_years: age || null,
        diameter_cm: diameter || null,
        crown_diameter_m: crownDiameter || null,
        health_status: health,
        is_tree: isTree,
        photo_path: photoPath || null,
        notes,
        age_notes: ageNotes,
        recorded_at: new Date().toISOString(),
      });
      setSelectedGroundId(created.ground_truth_id);
      setFieldCode("");
      setPoint([]);
      setNotes("");
      await load();
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "Ground-truth record could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const saveDecision = async (decision: ValidationDecision) => {
    const treeId = decision === "false_negative" ? null : observation?.tree_observation_id ?? null;
    const groundId = decision === "false_positive" ? null : ground?.ground_truth_id ?? null;
    setSaving(true);
    setError("");
    try {
      await validationWorkflowService.saveDecision({
        validation_session_id: validationSessionId,
        tree_observation_id: treeId,
        ground_truth_id: groundId,
        decision,
        accepted_species_id: acceptedSpecies || null,
        accepted_height_m: acceptedHeight || null,
        accepted_age_years: acceptedAge || null,
        accepted_is_tree: decision !== "false_positive" && isTree,
        corrected_geometry:
          decision === "corrected" && correctionPoint[0]
            ? { type: "Point", coordinates: correctionPoint[0] }
            : undefined,
        notes: matchNotes || `${decision.replaceAll("_", " ")} recorded in the Researcher validation workspace.`,
        validation_evidence: {
          method: workspace?.context.validation_method,
          source: "researcher_validation_workspace",
          age_limitations: ageNotes,
        },
      });
      await load();
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "Validation decision could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const recompute = async () => {
    setSaving(true);
    setError("");
    try {
      await validationWorkflowService.recomputeAccuracy(validationSessionId);
      await load();
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : "Accuracy metrics could not be recomputed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 p-6 bg-slate-50 min-h-screen" data-testid="validation-workspace">
      <PageHeader
        eyebrow={
          workspace
            ? `${workspace.context.site_name} · ${workspace.context.mission_code}`
            : "Researcher · Validation"
        }
        title={workspace?.context.session_name ?? "Validation Workspace"}
        description="Compare mission AI observations with field measurements, retain original model evidence, and save accepted outcomes as separate validation records."
        actions={
          <div className="flex items-center gap-3">
            <Button
              disabled={saving || !workspace?.matches.length}
              icon={<Calculator size={16} />}
              onClick={() => void recompute()}
            >
              Recompute accuracy
            </Button>
            <Button onClick={() => navigate(basePath)} variant="outline">
              All sessions
            </Button>
          </div>
        }
      />

      {error && (
        <section className="flex items-center justify-between gap-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-sm">
          <div>
            <strong className="font-semibold block text-red-900">Validation workflow needs attention</strong>
            <p className="mt-0.5">{error}</p>
          </div>
          <Button icon={<RefreshCw size={15} />} onClick={() => void load()} variant="outline">
            Retry
          </Button>
        </section>
      )}

      {loading && (
        <div className="p-12 text-center text-sm text-slate-500" role="status">
          Loading mission observations and field evidence…
        </div>
      )}

      {workspace && !loading && (
        <>
          {/* STRIP CONTEXT */}
          <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <article className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">Mission</span>
              <strong className="text-lg font-bold text-slate-900 mt-0.5 block">{workspace.context.mission_code}</strong>
              <small className="text-xs text-slate-500 block mt-0.5">{workspace.context.mission_title}</small>
            </article>

            <article className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">Flight</span>
              <strong className="text-lg font-bold text-slate-900 mt-0.5 block">
                {workspace.context.flight_code ?? "All flights"}
              </strong>
              <small className="text-xs text-slate-500 block mt-0.5">{workspace.observations.length} AI observations</small>
            </article>

            <article className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">Plot</span>
              <strong className="text-lg font-bold text-slate-900 mt-0.5 block">
                {workspace.context.plot_code ?? "Mission coverage"}
              </strong>
              <small className="text-xs text-slate-500 block mt-0.5">{workspace.ground_truth_records.length} field records</small>
            </article>

            <article className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block mb-1">Status</span>
                <StatusBadge status={workspace.context.status} />
              </div>
              <small className="text-xs text-slate-500 block mt-1">{workspace.matches.length} saved decisions</small>
            </article>
          </section>

          {/* TOP ROW: LEFT (AI OBSERVATIONS) & CENTER (MAP) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* LEFT PANEL: AI OBSERVATIONS */}
            <aside className="lg:col-span-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col h-[600px]">
              <div className="border-b border-slate-100 pb-3 mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">AI observations</span>
                <h2 className="text-base font-semibold text-slate-900">Mission tree results</h2>
              </div>

              <div
                className="flex-1 overflow-y-auto space-y-2 pr-1"
                data-testid="validation-observation-list"
              >
                {workspace.observations.map((item) => (
                  <button
                    aria-current={item.tree_observation_id === selectedObservationId ? "true" : undefined}
                    className={`w-full text-left p-3 rounded-lg border transition-all ${
                      item.tree_observation_id === selectedObservationId
                        ? "bg-blue-50/60 border-blue-500 ring-1 ring-blue-500/20"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                    key={item.tree_observation_id}
                    onClick={() => setSelectedObservationId(item.tree_observation_id)}
                    type="button"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <strong className="text-sm font-semibold text-slate-900">{item.tree_code}</strong>
                      <StatusBadge status={item.match_state ?? item.validation_status} />
                    </div>
                    <p className="text-xs text-slate-600 font-medium">
                      {item.species ?? "Unknown species"} · {pct(item.detection_confidence)}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {measured(item.height_m, "m")} · ≈ {measured(item.estimated_age_years, "years")}
                    </p>
                  </button>
                ))}
              </div>
            </aside>

            {/* CENTER PANEL: VALIDATION MAP */}
            <section className="lg:col-span-8 bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between h-[600px]">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">Validation map</span>
                  <h2 className="text-base font-semibold text-slate-900">AI-to-field evidence</h2>
                </div>
                <LocateFixed className="w-5 h-5 text-slate-400" />
              </div>

              <div className="flex-1 rounded-lg overflow-hidden border border-slate-200">
                <SpatialWorkspaceMap
                  height={470}
                  layers={mapLayers}
                  onFeatureClick={(feature) => {
                    const treeId = String(feature.properties?.tree_observation_id ?? "");
                    const groundId = String(feature.properties?.ground_truth_id ?? "");
                    if (treeId) setSelectedObservationId(treeId);
                    if (groundId) setSelectedGroundId(groundId);
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-3 mt-2 border-t border-slate-100">
                <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block"/> AI trees</span>
                <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"/> Ground truth</span>
                <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block"/> Matches</span>
                <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"/> False positive</span>
                <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block"/> False negative</span>
                <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block"/> Correction</span>
              </div>
            </section>
          </div>

          {/* BOTTOM AREA: GROUND TRUTH CARD (FIELD RECORD EDITOR MOVED BELOW LEFT & CENTER) */}
          <aside className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">Field record editor</span>
              <h2 className="text-base font-semibold text-slate-900">Ground truth</h2>
            </div>

            <form onSubmit={createGroundTruth} data-testid="ground-truth-form" className="space-y-5">
              {/* Form Grid 1 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label htmlFor="gt-field-code" className="block text-xs font-medium text-slate-700 mb-1">
                    Field code <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="gt-field-code"
                    required
                    value={fieldCode}
                    onChange={(event) => setFieldCode(event.target.value)}
                    placeholder="GT-SIIT-025"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="gt-species" className="block text-xs font-medium text-slate-700 mb-1">
                    Species
                  </label>
                  <select
                    id="gt-species"
                    aria-label="Ground-truth species"
                    value={speciesId}
                    onChange={(event) => setSpeciesId(event.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">Unknown / not recorded</option>
                    {scopes?.species.map((item) => (
                      <option key={item.species_id} value={item.species_id}>
                        {item.scientific_name} · {item.common_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="gt-health" className="block text-xs font-medium text-slate-700 mb-1">
                    Health status
                  </label>
                  <select
                    id="gt-health"
                    value={health}
                    onChange={(event) => setHealth(event.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="healthy">Healthy</option>
                    <option value="stressed">Stressed</option>
                    <option value="damaged">Damaged</option>
                    <option value="dead">Dead</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="gt-photo" className="block text-xs font-medium text-slate-700 mb-1">
                    Field photo path
                  </label>
                  <input
                    id="gt-photo"
                    value={photoPath}
                    onChange={(event) => setPhotoPath(event.target.value)}
                    placeholder="validation-photos/mission/field-code.jpg"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              {/* Form Grid 2: Measurements */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-slate-50 rounded-lg border border-slate-100">
                <div>
                  <label htmlFor="gt-height" className="block text-xs font-medium text-slate-700 mb-1">
                    Height (m)
                  </label>
                  <input
                    id="gt-height"
                    min="0"
                    step=".01"
                    type="number"
                    value={height}
                    onChange={(event) => setHeight(event.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="gt-age" className="block text-xs font-medium text-slate-700 mb-1">
                    Reference age (years)
                  </label>
                  <input
                    id="gt-age"
                    min="0"
                    step=".1"
                    type="number"
                    value={age}
                    onChange={(event) => setAge(event.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="gt-dbh" className="block text-xs font-medium text-slate-700 mb-1">
                    DBH (cm)
                  </label>
                  <input
                    id="gt-dbh"
                    min="0"
                    step=".1"
                    type="number"
                    value={diameter}
                    onChange={(event) => setDiameter(event.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="gt-crown" className="block text-xs font-medium text-slate-700 mb-1">
                    Crown diameter (m)
                  </label>
                  <input
                    id="gt-crown"
                    min="0"
                    step=".1"
                    type="number"
                    value={crownDiameter}
                    onChange={(event) => setCrownDiameter(event.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              {/* Form Grid 3: Textareas & Checkbox */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="gt-notes" className="block text-xs font-medium text-slate-700 mb-1">
                    Field notes
                  </label>
                  <textarea
                    id="gt-notes"
                    rows={2}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="gt-age-notes" className="block text-xs font-medium text-slate-700 mb-1">
                    Age limitations
                  </label>
                  <textarea
                    id="gt-age-notes"
                    rows={2}
                    value={ageNotes}
                    onChange={(event) => setAgeNotes(event.target.value)}
                    placeholder="Method assumptions and uncertainty."
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100">
                <label htmlFor="gt-is-tree" className="text-sm font-medium text-slate-800 cursor-pointer">
                  Object is a mangrove tree
                  <span className="block text-xs font-normal text-slate-500">Uncheck for non-tree field observations.</span>
                </label>
                <input
                  id="gt-is-tree"
                  checked={isTree}
                  onChange={(event) => setIsTree(event.target.checked)}
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
              </div>

              {/* Spatial Editor */}
              <div className="space-y-2">
                <GeometryEditorMap
                  contextFeatures={contextFeatures}
                  height={240}
                  label="Ground-truth point"
                  mode="point"
                  onChange={setPoint}
                  value={point}
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button disabled={saving || !point.length} icon={<Plus size={15} />} type="submit">
                  Save ground-truth record
                </Button>
              </div>
            </form>
          </aside>

          {/* WORKBENCH & DECISIONS */}
          <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">Object-level matching</span>
                <h2 className="text-base font-semibold text-slate-900">Confirm evidence and accepted values</h2>
              </div>
              <Ruler className="w-5 h-5 text-slate-400" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-lg border border-slate-100 text-xs">
              <div>
                <span className="text-slate-500 block mb-0.5">Selected AI observation</span>
                {observation ? (
                  <>
                    <strong className="text-slate-900 block text-sm">{observation.tree_code}</strong>
                    <span className="text-slate-600">{observation.species ?? "Unknown"} · {pct(observation.detection_confidence)}</span>
                  </>
                ) : (
                  <strong className="text-slate-400 block text-sm">None selected</strong>
                )}
              </div>

              <div>
                <span className="text-slate-500 block mb-0.5">Selected field record</span>
                {ground ? (
                  <>
                    <strong className="text-slate-900 block text-sm">{ground.field_code}</strong>
                    <span className="text-slate-600">{ground.species ?? "Unknown"} · {measured(ground.height_m, "m")}</span>
                  </>
                ) : (
                  <strong className="text-slate-400 block text-sm">None selected</strong>
                )}
              </div>

              <div>
                <label htmlFor="gt-select-match" className="text-slate-500 block mb-1 font-medium">
                  Ground-truth record
                </label>
                <select
                  id="gt-select-match"
                  aria-label="Selected ground-truth record"
                  value={selectedGroundId}
                  onChange={(event) => setSelectedGroundId(event.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Select field record</option>
                  {workspace.ground_truth_records.map((item) => (
                    <option key={item.ground_truth_id} value={item.ground_truth_id}>
                      {item.field_code} · {item.species ?? "Unknown"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="accepted-species" className="block text-xs font-medium text-slate-700 mb-1">
                  Final accepted species
                </label>
                <select
                  id="accepted-species"
                  value={acceptedSpecies}
                  onChange={(event) => setAcceptedSpecies(event.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">No accepted species</option>
                  {scopes?.species.map((item) => (
                    <option key={item.species_id} value={item.species_id}>
                      {item.scientific_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="accepted-height" className="block text-xs font-medium text-slate-700 mb-1">
                  Final accepted height (m)
                </label>
                <input
                  id="accepted-height"
                  min="0"
                  step=".01"
                  type="number"
                  value={acceptedHeight}
                  onChange={(event) => setAcceptedHeight(event.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label htmlFor="accepted-age" className="block text-xs font-medium text-slate-700 mb-1">
                  Final accepted age (years)
                </label>
                <input
                  id="accepted-age"
                  min="0"
                  step=".1"
                  type="number"
                  value={acceptedAge}
                  onChange={(event) => setAcceptedAge(event.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label htmlFor="match-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Validation notes
                </label>
                <input
                  id="match-notes"
                  value={matchNotes}
                  onChange={(event) => setMatchNotes(event.target.value)}
                  placeholder="Decision rationale and field evidence."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </div>

            <details className="text-xs text-slate-600">
              <summary className="font-semibold cursor-pointer hover:text-slate-900 mb-2">
                Correction geometry (stored separately)
              </summary>
              <GeometryEditorMap
                contextFeatures={contextFeatures}
                height={280}
                label="Correction point"
                mode="point"
                onChange={setCorrectionPoint}
                value={correctionPoint}
              />
            </details>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                disabled={saving || !observation || !ground}
                icon={<CheckCircle2 size={15} />}
                onClick={() => void saveDecision("matched")}
              >
                Confirm match
              </Button>
              <Button
                disabled={saving || !observation || !ground}
                onClick={() => void saveDecision("corrected")}
                variant="outline"
              >
                Save correction
              </Button>
              <Button
                disabled={saving || !observation}
                onClick={() => void saveDecision("false_positive")}
                variant="danger"
              >
                Record false positive
              </Button>
              <Button
                disabled={saving || !ground}
                onClick={() => void saveDecision("false_negative")}
                variant="outline"
              >
                Record false negative
              </Button>
            </div>

            <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-100">
              <strong className="text-slate-700 font-medium">Original prediction preserved:</strong> each decision stores a JSON snapshot of the original tree, species, height, age, and geometry. Accepted values and corrected geometry are separate fields.
            </p>
          </section>

          {/* EVIDENCE & ACCURACY METRICS */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <article className="lg:col-span-8 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Saved decisions</span>
                <h2 className="text-base font-semibold text-slate-900 mt-0.5">Validation matches</h2>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-slate-600 font-medium text-left text-xs uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-3">AI / Field</th>
                      <th className="px-5 py-3">Decision</th>
                      <th className="px-5 py-3">Spatial error</th>
                      <th className="px-5 py-3">Height error</th>
                      <th className="px-5 py-3">Age error</th>
                      <th className="px-5 py-3">Original</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {workspace.matches.map((match) => (
                      <tr data-testid="validation-match-row" key={match.validation_match_id}>
                        <td className="px-5 py-4">
                          <strong className="block text-slate-900">{match.tree_code ?? "No AI detection"}</strong>
                          <span className="text-xs text-slate-500">{match.field_code ?? "No field match"}</span>
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={match.decision} />
                        </td>
                        <td className="px-5 py-4 text-slate-700">{measured(match.distance_error_m, "m")}</td>
                        <td className="px-5 py-4 text-slate-700">{measured(match.height_error_m, "m")}</td>
                        <td className="px-5 py-4 text-slate-700">{measured(match.age_error_years, "years")}</td>
                        <td className="px-5 py-4 text-xs text-slate-500">
                          {Object.keys(match.original_prediction ?? {}).length
                            ? "Snapshot preserved"
                            : "No AI record"}
                        </td>
                      </tr>
                    ))}
                    {!workspace.matches.length && (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                          <strong className="block text-slate-800 text-sm">No decisions recorded</strong>
                          <span className="text-xs text-slate-400 mt-0.5 block">
                            Select AI and field evidence to save a match or error state.
                          </span>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="lg:col-span-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">Computed evidence</span>
                    <h2 className="text-base font-semibold text-slate-900">Accuracy metrics</h2>
                  </div>
                  <Calculator className="w-5 h-5 text-slate-400" />
                </div>

                <div className="space-y-3" data-testid="validation-metric-list">
                  {workspace.metrics.map((metric) => (
                    <div
                      data-testid="validation-metric-row"
                      key={metric.metric_id}
                      className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-100 text-xs"
                    >
                      <span className="text-slate-600 font-medium">
                        {metricLabel[metric.metric_code] ?? metric.metric_code.replaceAll("_", " ")}
                      </span>
                      <div className="text-right">
                        <strong className="block text-slate-900 text-sm font-semibold">
                          {["detection_precision", "detection_recall", "detection_f1", "species_accuracy"].includes(
                            metric.metric_code
                          )
                            ? pct(metric.metric_value)
                            : metric.metric_value.toFixed(3)}
                        </strong>
                        <small className="text-slate-400 block text-[10px]">n = {metric.sample_size}</small>
                      </div>
                    </div>
                  ))}
                </div>

                {!workspace.metrics.length && (
                  <div className="py-8 text-center space-y-2">
                    <Trees className="w-8 h-8 text-slate-300 mx-auto" />
                    <strong className="block text-sm text-slate-700">Metrics not computed</strong>
                    <p className="text-xs text-slate-400">Save validation decisions, then recompute accuracy.</p>
                  </div>
                )}
              </div>
            </article>
          </section>
        </>
      )}
    </div>
  );
}
