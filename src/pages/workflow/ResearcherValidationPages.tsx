import type { Feature } from "geojson";
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  Trees,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";

import { ApiError } from "../../api/client";
import { resultsApi, type TreeDetailResource } from "../../api/results";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { RichTextEditor } from "../../components/common/RichTextEditor";
import { AppToolbar } from "../../components/common/AppToolbar";
import { ViewToggle, useCollectionView } from "../../components/common/ViewToggle";
import { GeometryEditorMap } from "../../components/maps/GeometryEditorMap";
import {
  SpatialWorkspaceMap,
  type SpatialLayer,
} from "../../components/maps/SpatialWorkspaceMap";
import { ResearcherValidationSessionForm } from "../../components/validation/ResearcherValidationSessionForm";
import { TreeReviewEvidence } from "../../components/validation/TreeReviewEvidence";
import { useAuth } from "../../context/AuthContext";
import type { Coordinate } from "../../services/researcherWorkflowService";
import {
  validationWorkflowService,
  type ValidationDecision,
  type ValidationScopes,
  type ValidationWorkspace,
} from "../../services/validationWorkflowService";
import "../../styles/specialist-review.css";

const inputClassName = "app-control";
const compactInputClassName = "app-control";


const metricLabel: Record<string, string> = {
  detection_precision: "Detection precision",
  detection_recall: "Detection recall",
  detection_f1: "Detection F1",
  count_precision: "Count precision",
  count_recall: "Count recall",
  count_f1: "Count F1",
  species_accuracy: "Species accuracy",
  height_rmse: "Height RMSE",
  height_mae: "Height MAE",
  age_mae: "Age MAE",
  mean_spatial_error: "Mean spatial error",
};

const pct = (
  value: number | null | undefined,
) =>
  value == null
    ? "—"
    : `${(value * 100).toFixed(1)}%`;

const measured = (
  value: number | null | undefined,
  unit: string,
) =>
  value == null
    ? "—"
    : `${Number(value).toFixed(2)} ${unit}`;

function FormField({
  htmlFor,
  label,
  required,
  helperText,
  children,
}: {
  htmlFor: string;
  label: string;
  required?: boolean;
  helperText?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label
        className="mb-1.5 block text-sm font-semibold text-slate-800"
        htmlFor={htmlFor}
      >
        {label}

        {required ? (
          <span className="ml-1 text-red-600">
            *
          </span>
        ) : null}
      </label>

      {children}

      {helperText ? (
        <p className="mt-1.5 break-words text-xs leading-5 text-slate-500">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

function ErrorNotice({
  title,
  error,
  onRetry,
}: {
  title: string;
  error: string;
  onRetry: () => void;
}) {
  return (
    <section className="enterprise-error" role="alert" style={{ marginBottom: "16px" }}>
      <div>
        <strong>{title}</strong>
        <p>{error}</p>
      </div>
      <div>
        <Button icon={<RefreshCw size={15} />} onClick={onRetry} size="sm" variant="outline">
          Retry
        </Button>
      </div>
    </section>
  );
}

function LoadingState({
  children,
}: {
  children?: ReactNode;
}) {
  return (
    <div className="panel" style={{ padding: "48px 24px", textAlign: "center" }} role="status">
      <div className="loading-spinner" style={{ margin: "0 auto 12px" }} />
      <p style={{ color: "var(--text-muted)", fontSize: "14px", margin: 0 }}>
        {children ?? "Loading data…"}
      </p>
    </div>
  );
}

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state" style={{ padding: "48px 24px", textAlign: "center", display: "grid", placeItems: "center", gap: "10px" }}>
      {icon ? <div style={{ color: "var(--text-muted)", marginBottom: "4px" }}>{icon}</div> : null}
      <strong style={{ fontSize: "16px", color: "var(--text)" }}>{title}</strong>
      <p style={{ color: "var(--text-muted)", fontSize: "14px", maxWidth: "460px", margin: 0, lineHeight: 1.5 }}>
        {description}
      </p>
      {action ? <div style={{ marginTop: "12px" }}>{action}</div> : null}
    </div>
  );
}

function useValidationScopes() {
  const [scopes, setScopes] =
    useState<ValidationScopes | null>(null);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      setScopes(
        await validationWorkflowService.scopes(),
      );
    } catch (failure: unknown) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Validation sessions are unavailable.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return {
    scopes,
    error,
    loading,
    load,
  };
}

export function ResearcherValidationIndexPage() {
  const location = useLocation();
  const { profile } = useAuth();
  const isEnvironmentalRoute = location.pathname.startsWith("/environment");

  const basePath = isEnvironmentalRoute
    ? "/environment/validation"
    : "/research/validation";

  const {
    scopes,
    error,
    loading,
    load,
  } = useValidationScopes();

  const [query, setQuery] = useState("");
  const [view, setView] = useCollectionView("validation-sessions");

  const filteredSessions = useMemo(() => {
    const items = scopes?.sessions ?? [];
    if (!query) return items;
    const q = query.toLowerCase();
    return items.filter(
      (session) =>
        session.session_name.toLowerCase().includes(q) ||
        session.mission_code.toLowerCase().includes(q) ||
        session.site_name.toLowerCase().includes(q) ||
        (session.assigned_name ?? "").toLowerCase().includes(q)
    );
  }, [scopes?.sessions, query]);

  return (
    <div className="page validation-index-page">
      <PageHeader
        actions={
          profile?.permissions.includes("validation.create") ? (
            <Link className="button button--primary" to={`${basePath}/new`}>
              <Plus aria-hidden="true" size={16} />
              <span>Create validation session</span>
            </Link>
          ) : undefined
        }
        description="Create mission-scoped field campaigns, collect ground truth, match AI observations, preserve corrections, and recompute accuracy evidence."
        eyebrow={isEnvironmentalRoute ? "Environmental Specialist · Field validation" : "Researcher · Field validation"}
        title="Validation Sessions"
      />

      <AppToolbar
        actions={<ViewToggle onChange={setView} value={view} />}
        onSearchChange={setQuery}
        searchPlaceholder="Search sessions by name, mission, site, or assignee…"
        searchValue={query}
      />

      {error ? (
        <ErrorNotice
          error={error}
          onRetry={() => void load()}
          title="Validation sessions could not be loaded"
        />
      ) : null}

      {loading ? (
        <LoadingState>
          Loading validation sessions…
        </LoadingState>
      ) : null}

      {!loading && view === "list" ? (
        <section className="panel table-panel">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Site & Mission</th>
                  <th>Method</th>
                  <th>Ground Truth</th>
                  <th>Matches</th>
                  <th>Assigned</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredSessions.map((session) => (
                  <tr key={session.validation_session_id}>
                    <td>
                      <Link to={`${basePath}/${session.validation_session_id}`}>
                        <strong>{session.session_name}</strong>
                      </Link>
                    </td>
                    <td>
                      <strong>{session.site_name}</strong>
                      <small className="table-subtext">
                        {session.mission_code} · {session.flight_code ?? "All mission flights"}
                      </small>
                    </td>
                    <td>
                      <span style={{ textTransform: "capitalize" }}>
                        {session.validation_method.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>{session.ground_truth_count ?? "—"}</td>
                    <td>{session.match_count ?? "—"}</td>
                    <td>{session.assigned_name || <span style={{ color: "var(--text-muted)" }}>Unassigned</span>}</td>
                    <td><StatusBadge status={session.status} /></td>
                    <td>
                      <Link
                        className="button button--outline button--sm"
                        to={`${basePath}/${session.validation_session_id}`}
                      >
                        Open session
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!filteredSessions.length ? (
            <EmptyState
              action={
                profile?.permissions.includes("validation.create") ? (
                  <Link className="button button--primary" to={`${basePath}/new`}>
                    Create first session
                  </Link>
                ) : undefined
              }
              description={query ? "No validation sessions match your search criteria." : "Create one from a mission or directly from a confidence flag."}
              icon={<ClipboardCheck size={28} />}
              title={query ? "No matching sessions" : "No validation sessions yet"}
            />
          ) : null}
        </section>
      ) : null}

      {!loading && view === "grid" ? (
        <section className="collection-grid" aria-label="Validation sessions grid">
          {filteredSessions.map((session) => (
            <article className="collection-card collection-card--mission" key={session.validation_session_id}>
              <div className="collection-card__header">
                <div>
                  <span className="collection-card__code">{session.site_name}</span>
                  <h2>{session.session_name}</h2>
                </div>
                <StatusBadge status={session.status} />
              </div>
              <p className="collection-card__summary">
                {session.mission_code} · {session.flight_code ?? "All mission flights"}
              </p>
              <dl className="collection-card__facts">
                <div><dt>Method</dt><dd style={{ textTransform: "capitalize" }}>{session.validation_method.replaceAll("_", " ")}</dd></div>
                <div><dt>Ground truth</dt><dd>{session.ground_truth_count ?? "—"}</dd></div>
                <div><dt>Matches</dt><dd>{session.match_count ?? "—"}</dd></div>
                <div><dt>Assigned</dt><dd>{session.assigned_name || "Unassigned"}</dd></div>
              </dl>
              <div className="collection-card__footer">
                <Link
                  className="button button--outline button--sm"
                  to={`${basePath}/${session.validation_session_id}`}
                >
                  Open session <ArrowRight size={14} style={{ marginLeft: "4px" }} />
                </Link>
              </div>
            </article>
          ))}

          {!filteredSessions.length ? (
            <div style={{ gridColumn: "1 / -1" }}>
              <EmptyState
                action={
                  profile?.permissions.includes("validation.create") ? (
                    <Link className="button button--primary" to={`${basePath}/new`}>
                      Create first session
                    </Link>
                  ) : undefined
                }
                description={query ? "No validation sessions match your search criteria." : "Create one from a mission or directly from a confidence flag."}
                icon={<ClipboardCheck size={28} />}
                title={query ? "No matching sessions" : "No validation sessions yet"}
              />
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

export function ResearcherValidationCreatePage() {
  const {
    scopes,
    error,
    loading,
    load,
  } = useValidationScopes();
  const location = useLocation();
  const navigate = useNavigate();
  const isEnvironmentalRoute = location.pathname.startsWith("/environment");
  const basePath = isEnvironmentalRoute ? "/environment/validation" : "/research/validation";

  return (
    <div className="page validation-create-page">
      <PageHeader
        actions={
          <Button onClick={() => navigate(basePath)} variant="outline">
            Cancel
          </Button>
        }
        description="Select one site-backed mission, an optional flight and plot, a method, assignee, and field date."
        eyebrow={isEnvironmentalRoute ? "Environmental Specialist · Validation planning" : "Researcher · Validation planning"}
        title="Create Validation Session"
      />

      {error ? (
        <ErrorNotice
          error={error}
          onRetry={() => void load()}
          title="Planning options could not be loaded"
        />
      ) : null}

      {loading ? (
        <LoadingState>
          Loading mission and field-team options…
        </LoadingState>
      ) : null}

      {scopes && !loading ? (
        <ResearcherValidationSessionForm scopes={scopes} />
      ) : null}
    </div>
  );
}

export function ResearcherValidationWorkspacePage() {
  const { profile } = useAuth();
  const { validationSessionId = "" } =
    useParams();

  const location = useLocation();
  const navigate = useNavigate();

  const basePath = location.pathname.startsWith(
    "/environment",
  )
    ? "/environment/validation"
    : "/research/validation";

  const [workspace, setWorkspace] =
    useState<ValidationWorkspace | null>(null);

  const [scopes, setScopes] =
    useState<ValidationScopes | null>(null);

  const [
    selectedObservationId,
    setSelectedObservationId,
  ] = useState("");

  const [
    selectedGroundId,
    setSelectedGroundId,
  ] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [treeSearch, setTreeSearch] = useState("");
  const [reviewFilter, setReviewFilter] = useState("");
  const [speciesFilter, setSpeciesFilter] = useState("");
  const [confidenceFilter, setConfidenceFilter] = useState("");
  const [discardAction, setDiscardAction] = useState<(() => void) | null>(null);
  const [completionOpen, setCompletionOpen] = useState(false);
  const [completionNotes, setCompletionNotes] = useState("");
  const [rawModelOutput, setRawModelOutput] = useState<TreeDetailResource | null>(null);
  const [modelUnavailable, setModelUnavailable] = useState(false);
  const [gtFormOpen, setGtFormOpen] = useState(false);

  const [point, setPoint] =
    useState<Coordinate[]>([]);

  const [fieldCode, setFieldCode] = useState("");
  const [speciesId, setSpeciesId] = useState("");
  const [height, setHeight] = useState("");
  const [age, setAge] = useState("");
  const [diameter, setDiameter] = useState("");
  const [crownDiameter, setCrownDiameter] =
    useState("");

  const [health, setHealth] =
    useState("healthy");

  const [isTree, setIsTree] = useState(true);
  const [photoPath, setPhotoPath] = useState("");
  const [notes, setNotes] = useState("");
  const [ageNotes, setAgeNotes] = useState("");

  const [matchNotes, setMatchNotes] =
    useState("");
  const [rejectionReason, setRejectionReason] =
    useState("");

  const [
    acceptedSpecies,
    setAcceptedSpecies,
  ] = useState("");

  const [acceptedHeight, setAcceptedHeight] =
    useState("");

  const [acceptedAge, setAcceptedAge] =
    useState("");

  const [
    correctionPoint,
    setCorrectionPoint,
  ] = useState<Coordinate[]>([]);
  const [correctionPointEdited, setCorrectionPointEdited] = useState(false);

  const speciesNameById = useMemo(
    () => new Map((scopes?.species ?? []).map((item) => [item.species_id, item.scientific_name])),
    [scopes],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const scopeData = await validationWorkflowService.scopes();
      const workspaceData = await validationWorkflowService.workspace(
        validationSessionId,
        scopeData.species,
      );

      setWorkspace(workspaceData);
      setScopes(scopeData);

      setSelectedObservationId((current) =>
        workspaceData.observations.some(
          (item) =>
            item.tree_observation_id === current,
        )
          ? current
          : workspaceData.observations[0]
              ?.tree_observation_id ?? "",
      );

      setSelectedGroundId((current) =>
        workspaceData.ground_truth_records.some(
          (item) =>
            item.ground_truth_id === current,
        )
          ? current
          : "",
      );
    } catch (failure: unknown) {
      setError(
        failure instanceof Error
          ? failure.message
          : "The validation workspace could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, [validationSessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const observation =
    workspace?.observations.find(
      (item) =>
        item.tree_observation_id ===
        selectedObservationId,
    ) ?? null;

  const ground =
    workspace?.ground_truth_records.find(
      (item) =>
        item.ground_truth_id ===
        selectedGroundId,
    ) ?? null;

  const open = workspace?.context.status === "open";
  const canDecide = Boolean(profile?.permissions.includes("validation.decide") && open);
  const dirty = Boolean(matchNotes.trim() || rejectionReason.trim() || acceptedSpecies || acceptedHeight || acceptedAge || correctionPointEdited);
  const selectedMatch = workspace?.matches.find((match) => match.tree_observation_id === selectedObservationId);
  const reviewedGround = workspace?.matches.some((match) => match.ground_truth_id === selectedGroundId);
  const visibleObservations = useMemo(() => (workspace?.observations ?? []).filter((item) => {
    const query = treeSearch.trim().toLowerCase();
    const lowConfidence = item.detection_confidence != null && item.detection_confidence < .5;
    return (!query || `${item.tree_code} ${item.source_file_name ?? ""}`.toLowerCase().includes(query))
      && (!reviewFilter || (reviewFilter === "pending" ? !item.match_state : item.match_state === reviewFilter))
      && (!speciesFilter || (speciesFilter === "unknown" ? !item.species_id : item.species_id === speciesFilter))
      && (!confidenceFilter || (confidenceFilter === "low" ? lowConfidence : item.detection_confidence != null && !lowConfidence));
  }), [confidenceFilter, reviewFilter, speciesFilter, treeSearch, workspace]);
  const visibleIndex = visibleObservations.findIndex((item) => item.tree_observation_id === selectedObservationId);
  const acceptedCount = workspace?.matches.filter((match) => match.decision === "matched").length ?? 0;
  const correctedCount = workspace?.matches.filter((match) => match.decision === "corrected").length ?? 0;
  const rejectedCount = workspace?.matches.filter((match) => match.decision === "false_positive").length ?? 0;
  const pendingCount = workspace?.observations.filter((item) => !item.match_state).length ?? 0;
  const missedCount = workspace?.matches.filter((match) => match.decision === "false_negative").length ?? 0;
  const matchedGround = new Set(workspace?.matches.map((match) => match.ground_truth_id));
  const pendingGroundCount = workspace?.ground_truth_records.filter((record) => record.is_tree && !matchedGround.has(record.ground_truth_id)).length ?? 0;
  const accuracyCurrent = workspace?.metrics.length === 6 && workspace.metrics.every((metric) =>
    workspace.matches.every((match) => Date.parse(metric.computed_at) >= Date.parse(match.matched_at)));
  const savedValues = selectedMatch?.validation_evidence.accepted_observation;
  const acceptedRecord = savedValues && typeof savedValues === "object" ? savedValues as Record<string, unknown> : null;

  const protectDraft = (action: () => void) => {
    if (dirty) setDiscardAction(() => action);
    else action();
  };
  const clearDecision = () => {
    setAcceptedSpecies(""); setAcceptedHeight(""); setAcceptedAge("");
    setMatchNotes(""); setRejectionReason(""); setCorrectionPointEdited(false);
  };
  const chooseObservation = (id: string) => {
    if (id === selectedObservationId) return;
    protectDraft(() => {
      clearDecision();
      setSelectedGroundId("");
      setSelectedObservationId(id);
    });
  };
  const moveInQueue = (direction: number) => {
    const next = visibleObservations[visibleIndex + direction];
    if (next) chooseObservation(next.tree_observation_id);
  };

  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);

  const canReadResults = Boolean(profile?.permissions.includes("results.read"));
  useEffect(() => {
    setRawModelOutput(null);
    setModelUnavailable(false);
    if (!selectedObservationId || !canReadResults) return;
    let active = true;
    void resultsApi.getTree(selectedObservationId).then((result) => {
      if (active) setRawModelOutput(result);
    }).catch(() => { if (active) setModelUnavailable(true); });
    return () => { active = false; };
  }, [canReadResults, selectedObservationId]);

  useEffect(() => {
    if (!observation) return;

    setCorrectionPoint(
      Number.isFinite(observation.longitude) &&
        Number.isFinite(observation.latitude)
        ? [
            [
              observation.longitude as number,
              observation.latitude as number,
            ],
          ]
        : [],
    );
    setCorrectionPointEdited(false);
  }, [observation]);

  const contextFeatures = useMemo<Feature[]>(
    () =>
      workspace
        ? [
            ...workspace.layers.site_boundary
              .features,
            ...workspace.layers.plot.features,
            ...workspace.layers.ai_observations
              .features,
            ...workspace.layers.ground_truth
              .features,
          ]
        : [],
    [workspace],
  );

  const mapLayers = useMemo<SpatialLayer[]>(
    () =>
      workspace
        ? [
            {
              id: "main",
              label: "Site boundary",
              features:
                workspace.layers.site_boundary
                  .features,
            },
            {
              id: "plot",
              label: "Monitoring plot",
              features:
                workspace.layers.plot.features,
            },
            {
              id: "tree",
              label: "AI observations",
              features:
                workspace.layers.ai_observations
                  .features,
            },
            {
              id: "ground_truth",
              label: "Ground-truth points",
              features:
                workspace.layers.ground_truth
                  .features,
            },
            {
              id: "validation",
              label: "Match lines",
              features:
                workspace.layers.match_lines
                  .features,
            },
            {
              id: "recapture",
              label: "False positives",
              features:
                workspace.layers.false_positives
                  .features,
            },
            {
              id: "capture",
              label: "False negatives",
              features:
                workspace.layers.false_negatives
                  .features,
            },
            {
              id: "species",
              label: "Corrections",
              features:
                workspace.layers.corrections
                  .features,
            },
          ]
        : [],
    [workspace],
  );

  const createGroundTruth = async (
    event: FormEvent,
  ) => {
    event.preventDefault();

    if (!profile?.permissions.includes("validation.record_ground_truth")) return;
    if (!point[0]) {
      setError("Select a ground-truth location point on the map (or reuse the selected observation coordinates) before saving.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const created =
        await validationWorkflowService.createGroundTruth(
          {
            validation_session_id:
              validationSessionId,
            field_code: fieldCode,
            species_id: speciesId || null,
            longitude: point[0][0],
            latitude: point[0][1],
            height_m: height || null,
            estimated_age_years: age || null,
            diameter_cm: diameter || null,
            crown_diameter_m:
              crownDiameter || null,
            health_status: health,
            is_tree: isTree,
            photo_path: photoPath || null,
            notes,
            age_notes: ageNotes,
            recorded_at:
              new Date().toISOString(),
          },
        );

      setSelectedGroundId(
        created.ground_truth_id,
      );

      setFieldCode("");
      setPoint([]);
      setNotes("");

      await load();
    } catch (failure: unknown) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Ground-truth record could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  const saveDecision = async (
    decision: ValidationDecision,
  ) => {
    if (!canDecide || saving || (decision !== "false_negative" && (!observation || selectedMatch))) return;
    if (decision !== "false_positive" && (!ground?.is_tree || reviewedGround)) return;
    if (
      decision === "corrected" &&
      !acceptedSpecies &&
      !acceptedHeight && !acceptedAge && !correctionPointEdited
    ) {
      setError("Enter at least one correction before saving.");
      return;
    }

    if (
      decision === "false_positive" &&
      !rejectionReason.trim() &&
      !matchNotes.trim()
    ) {
      setError("A rejection reason is required when marking a detection as false positive / rejected.");
      return;
    }

    const treeId =
      decision === "false_negative"
        ? null
        : observation?.tree_observation_id ??
          null;

    const groundId =
      decision === "false_positive"
        ? null
        : ground?.ground_truth_id ?? null;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await validationWorkflowService.saveDecision(
        {
          validation_session_id:
            validationSessionId,
          tree_observation_id: treeId,
          ground_truth_id: groundId,
          decision,
          accepted_species_id:
            acceptedSpecies || null,
          accepted_height_m:
            acceptedHeight || null,
          accepted_age_years:
            acceptedAge || null,
          corrected_geometry:
            decision === "corrected" &&
            correctionPointEdited &&
            correctionPoint[0]
              ? {
                  type: "Point",
                  coordinates:
                    correctionPoint[0],
                }
              : undefined,

          notes: matchNotes.trim() || null,
          rejection_reason:
            decision === "false_positive"
              ? rejectionReason.trim() || matchNotes.trim()
              : undefined,

          validation_evidence: {
            method:
              workspace?.context
                .validation_method,
            source:
              "researcher_validation_workspace",
            ...(decision === "false_positive"
              ? { rejection_reason: rejectionReason.trim() || matchNotes.trim() }
              : {}),
          },
        },
      );

      setNotice("Decision saved.");
      clearDecision();
      setSelectedGroundId("");
      if (treeId) {
        const queue = workspace?.observations ?? [];
        const index = queue.findIndex((item) => item.tree_observation_id === treeId);
        const next = [...queue.slice(index + 1), ...queue.slice(0, index)].find((item) => !item.match_state);
        if (next) setSelectedObservationId(next.tree_observation_id);
      }
          await load();
    } catch (failure: unknown) {
      if (failure instanceof ApiError) {
        const firstFieldError = Object.values(failure.fieldErrors).flat().find((msg) => msg.trim().length > 0);
        setError(firstFieldError || failure.message);
      } else {
        setError(
          failure instanceof Error
            ? failure.message
            : "Validation decision could not be saved.",
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const recompute = async () => {
    if (!profile?.permissions.includes("accuracy.recompute")) return;
    setSaving(true);
    setError("");

    try {
      await validationWorkflowService.recomputeAccuracy(
        validationSessionId,
      );

      await load();
    } catch (failure: unknown) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Accuracy metrics could not be recomputed.",
      );
    } finally {
      setSaving(false);
    }
  };

  const completeValidation = async () => {
    if (!profile?.permissions.includes("validation.complete")) return;
    if (!completionNotes.trim()) return;

    setSaving(true);
    setError("");

    try {
      await validationWorkflowService.completeTask(
        validationSessionId,
        completionNotes,
      );
      setCompletionOpen(false);
      setNotice("Validation session completed.");

      await load();
    } catch (failure: unknown) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Validation task could not be completed.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="page validation-workspace-page"
      data-testid="validation-workspace"
    >
        <PageHeader
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                disabled={
                  saving || dirty ||
                  !profile?.permissions.includes("accuracy.recompute") ||
                  !open || !workspace?.matches.length
                }
                icon={<Calculator size={16} />}
                onClick={() => void recompute()}
              >
                Recompute accuracy
              </Button>

              <Button
                disabled={
                  saving ||
                  !profile?.permissions.includes("validation.complete") ||
                  (!workspace?.matches.length &&
                    !workspace
                      ?.ground_truth_records
                      .length) ||
                  !accuracyCurrent ||
                  !open || pendingCount > 0 || pendingGroundCount > 0 || dirty
                }
                icon={
                  <CheckCircle2 size={16} />
                }
                onClick={() => { setCompletionNotes(""); setCompletionOpen(true); }}
                variant="success"
              >
                Complete validation
              </Button>

              <Button
                onClick={() => protectDraft(() => navigate(basePath))}
                variant="outline"
              >
                All sessions
              </Button>
            </div>
          }
          description={workspace ? `${workspace.context.mission_title} · ${workspace.context.assigned_name || "Unassigned"}` : undefined}
          eyebrow={
            workspace
              ? `${workspace.context.site_name} · ${workspace.context.mission_code}`
              : "Researcher · Validation"
          }
          title={
            workspace?.context.session_name ??
            "Validation Workspace"
          }
        />

        {error ? (
          <ErrorNotice
            error={error}
            onRetry={() => void load()}
            title="Validation workflow needs attention"
          />
        ) : null}

        {notice ? (
          <section className="success-message" role="status" aria-live="polite">
            {notice}
          </section>
        ) : null}

        {loading ? (
          <LoadingState>
            Loading mission observations and field
            evidence…
          </LoadingState>
        ) : null}

        {workspace && !loading ? (
          <>
            <section className="specialist-review__context" aria-label="Session progress">
              <div>
                <strong>{workspace.context.mission_code}</strong>
                <span>{workspace.context.site_name} · {workspace.context.plot_code ?? "Mission coverage"}</span>
              </div>
              <dl>
                <div><dt>Pending</dt><dd>{pendingCount}</dd></div>
                <div><dt>Accepted</dt><dd>{acceptedCount}</dd></div>
                <div><dt>Corrected</dt><dd>{correctedCount}</dd></div>
                <div><dt>Rejected</dt><dd>{rejectedCount}</dd></div>
                <div><dt>Unmatched field trees</dt><dd>{pendingGroundCount}</dd></div>
              </dl>
              <StatusBadge status={workspace.context.status} />
            </section>
            {open && pendingCount === 0 && pendingGroundCount === 0 && workspace.matches.length > 0 && !accuracyCurrent &&
              <p className="specialist-review__muted">Recompute accuracy from the saved decisions before completing this session.</p>}

            <div className="specialist-review__layout">
              <aside className="specialist-review__queue" aria-labelledby="review-queue-heading">
                <h2 id="review-queue-heading">Observation queue</h2>
                <input aria-label="Search trees" className={inputClassName} placeholder="Search trees or source files"
                  value={treeSearch} onChange={(event) => setTreeSearch(event.target.value)} />
                <div className="specialist-review__filters">
                  <select aria-label="Review status" className={inputClassName} value={reviewFilter} onChange={(event) => setReviewFilter(event.target.value)}>
                    <option value="">All statuses</option><option value="pending">Pending</option>
                    <option value="matched">Accepted</option><option value="corrected">Corrected</option>
                    <option value="false_positive">Rejected</option>
                  </select>
                  <select aria-label="Filter by species" className={inputClassName} value={speciesFilter} onChange={(event) => setSpeciesFilter(event.target.value)}>
                    <option value="">All species</option><option value="unknown">Unknown species</option>
                    {scopes?.species.map((item) => <option key={item.species_id} value={item.species_id}>{item.scientific_name}</option>)}
                  </select>
                  <select aria-label="Filter by confidence" className={inputClassName} value={confidenceFilter} onChange={(event) => setConfidenceFilter(event.target.value)}>
                    <option value="">Any confidence</option><option value="low">Below 50%</option>
                    <option value="high">50% or higher</option>
                  </select>
                </div>
                <div className="specialist-review__queue-nav">
                  <Button disabled={visibleIndex <= 0} onClick={() => moveInQueue(-1)} size="sm" variant="outline">Previous</Button>
                  <span>{visibleObservations.length} shown</span>
                  <Button disabled={visibleIndex + 1 >= visibleObservations.length} onClick={() => moveInQueue(1)} size="sm" variant="outline">Next</Button>
                </div>
                <ul className="specialist-review__tree-list" data-testid="validation-observation-list">
                  {visibleObservations.map((item) => <li key={item.tree_observation_id}>
                    <button aria-pressed={item.tree_observation_id === selectedObservationId}
                      type="button" onClick={() => chooseObservation(item.tree_observation_id)}
                      onKeyDown={(event) => {
                        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                        event.preventDefault();
                        const row = event.currentTarget.closest("li");
                        const sibling = event.key === "ArrowDown" ? row?.nextElementSibling : row?.previousElementSibling;
                        sibling?.querySelector("button")?.focus();
                      }}>
                      <strong>{item.tree_code}</strong>
                      <span>{item.match_state === "matched" ? "Accepted" : item.match_state === "corrected" ? "Corrected" : item.match_state === "false_positive" ? "Rejected" : "Pending"}</span>
                      <small>{(item.species_id && speciesNameById.get(item.species_id)) || item.species || "Unknown species"} · {pct(item.detection_confidence)}</small>
                    </button>
                  </li>)}
                </ul>
                {!visibleObservations.length && <p className="specialist-review__muted">{workspace.observations.length ? "No trees match these filters." : "No processed tree observations are available."}</p>}
              </aside>

              <section className="specialist-review__selected" aria-labelledby="selected-evidence-heading">
                <h2 id="selected-evidence-heading">{observation?.tree_code ?? "Tree evidence"}</h2>
                {observation && <TreeReviewEvidence observation={observation}
                  detail={rawModelOutput?.tree.tree_observation_id === observation.tree_observation_id ? rawModelOutput : null} match={selectedMatch}
                  spatialPrefix={basePath.startsWith("/environment") ? "environment" : "research"}
                  canReadMedia={Boolean(profile?.permissions.includes("media.read"))} modelUnavailable={modelUnavailable} />}
                {observation && <section className="tree-review-values" aria-label={acceptedRecord ? "Accepted values in this review" : "Current observation values"}>
                  <h3>{acceptedRecord ? "Accepted values in this review" : "Current observation values"}</h3>
                  <dl>
                    <dt>Review status</dt><dd><StatusBadge status={observation.validation_status} /></dd>
                    <dt>Species</dt><dd>{acceptedRecord
                      ? (typeof acceptedRecord.species_id === "string" && speciesNameById.get(acceptedRecord.species_id)) || "Unknown"
                      : (observation.species_id && speciesNameById.get(observation.species_id)) || observation.species || "Unknown"}</dd>
                    <dt>Height</dt><dd>{measured(acceptedRecord ? (acceptedRecord.height_m == null ? null : Number(acceptedRecord.height_m)) : observation.height_m, "m")}</dd>
                    <dt>Estimated age</dt><dd>{measured(acceptedRecord ? (acceptedRecord.estimated_age_years == null ? null : Number(acceptedRecord.estimated_age_years)) : observation.estimated_age_years, "years")}</dd>
                    {selectedMatch?.notes && <><dt>Review notes</dt><dd>{selectedMatch.notes}</dd></>}
                  </dl>
                </section>}
                {canDecide && <fieldset className="specialist-review__decision" disabled={saving}>
                  <legend>Record a decision</legend>
                  <FormField htmlFor="gt-select-match" label="Selected ground-truth record">
                    <select className={inputClassName} id="gt-select-match" value={selectedGroundId}
                      disabled={loading}
                      onChange={(event) => setSelectedGroundId(event.target.value)}>
                      <option value="">
                        {loading
                          ? "Loading ground-truth records..."
                          : workspace.ground_truth_records.length
                            ? "Select field record"
                            : "No ground-truth records available"}
                      </option>
                      {workspace.ground_truth_records.map((item) => {
                        const speciesLabel =
                          item.species ??
                          (item.species_id ? speciesNameById.get(item.species_id) : undefined) ??
                          "Species unrecorded";
                        const siteOrPlot = workspace.context.plot_code ?? workspace.context.site_code ?? workspace.context.site_name;
                        const metrics = [
                          item.height_m != null ? `H ${item.height_m}m` : null,
                          item.diameter_cm != null ? `DBH ${item.diameter_cm}cm` : null,
                        ].filter(Boolean).join(", ");
                        const recordedDate = item.recorded_at ? item.recorded_at.slice(0, 10) : "";
                        const shortId = item.ground_truth_id.slice(0, 8);
                        const statusNote = !item.is_tree
                          ? "Non-tree"
                          : matchedGround.has(item.ground_truth_id)
                            ? "Already matched"
                            : "";
                        const optionLabel = [
                          `${item.field_code} (#${shortId})`,
                          speciesLabel,
                          siteOrPlot,
                          metrics || null,
                          recordedDate || null,
                          statusNote || null,
                        ].filter(Boolean).join(" · ");

                        return (
                          <option
                            key={item.ground_truth_id}
                            disabled={!item.is_tree || matchedGround.has(item.ground_truth_id)}
                            value={item.ground_truth_id}
                          >
                            {optionLabel}
                          </option>
                        );
                      })}
                    </select>
                  </FormField>
                  {!workspace.ground_truth_records.length ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-5 text-slate-600">
                      <p>No ground-truth field records exist in this validation session yet.</p>
                      {open && profile?.permissions.includes("validation.record_ground_truth") ? (
                        <Button
                          className="mt-2"
                          size="sm"
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setGtFormOpen(true);
                            window.setTimeout(() => {
                              document.getElementById("gt-field-code")?.scrollIntoView({ behavior: "smooth", block: "center" });
                              document.getElementById("gt-field-code")?.focus();
                            }, 60);
                          }}
                        >
                          Add ground-truth record
                        </Button>
                      ) : null}
                    </div>
                  ) : workspace.ground_truth_records.every((item) => !item.is_tree || matchedGround.has(item.ground_truth_id)) ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-5 text-slate-600">
                      <p>All recorded ground-truth entries in this session are either already matched or marked non-tree.</p>
                      {open && profile?.permissions.includes("validation.record_ground_truth") ? (
                        <Button
                          className="mt-2"
                          size="sm"
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setGtFormOpen(true);
                            window.setTimeout(() => {
                              document.getElementById("gt-field-code")?.scrollIntoView({ behavior: "smooth", block: "center" });
                              document.getElementById("gt-field-code")?.focus();
                            }, 60);
                          }}
                        >
                          Record another tree
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                  {ground && <section className="tree-review-values" aria-label="Field measurements">
                    <h3>Field measurements</h3>
                    <dl>
                      <dt>Height</dt><dd>{measured(ground.height_m, "m")}</dd>
                      <dt>Estimated age</dt><dd>{measured(ground.estimated_age_years, "years")}</dd>
                      <dt>Trunk diameter</dt><dd>{measured(ground.diameter_cm, "cm")}</dd>
                      {ground.notes && <><dt>Field notes</dt><dd>{ground.notes}</dd></>}
                    </dl>
                  </section>}
                  {observation && !selectedMatch && <div>
                    <div className="specialist-review__corrections">
                      <FormField htmlFor="accepted-species" label="Final accepted species">
                        <select className={inputClassName} id="accepted-species" value={acceptedSpecies} onChange={(event) => setAcceptedSpecies(event.target.value)}>
                          <option value="">No change</option>
                          {scopes?.species.map((item) => <option key={item.species_id} value={item.species_id}>{item.scientific_name}</option>)}
                        </select>
                      </FormField>
                      <FormField htmlFor="accepted-height" label="Final accepted height" helperText="Meters">
                        <input className={inputClassName} id="accepted-height" min="0" step=".01" type="number"
                          value={acceptedHeight} onChange={(event) => setAcceptedHeight(event.target.value)} />
                      </FormField>
                      <FormField htmlFor="accepted-age" label="Final accepted age estimate" helperText="Years">
                        <input className={inputClassName} id="accepted-age" min="0" step=".1" type="number"
                          value={acceptedAge} onChange={(event) => setAcceptedAge(event.target.value)} />
                      </FormField>
                    </div>
                    <details className="specialist-review__disclosure">
                      <summary>Set a corrected location</summary>
                      <GeometryEditorMap contextFeatures={contextFeatures} height={300} label="Correction point" mode="point"
                        value={correctionPoint} onChange={(next) => { setCorrectionPoint(next); setCorrectionPointEdited(true); }} />
                    </details>
                  </div>}
                  <FormField htmlFor="match-notes" label="Validation notes">
                    <textarea className={inputClassName} id="match-notes" rows={2} value={matchNotes}
                      onChange={(event) => setMatchNotes(event.target.value)} />
                  </FormField>
                  {observation && !selectedMatch && <FormField htmlFor="rejection-reason" label="False-positive reason">
                    <input className={inputClassName} id="rejection-reason" value={rejectionReason}
                      onChange={(event) => setRejectionReason(event.target.value)} />
                  </FormField>}
                  <div className="specialist-review__actions">
                    {observation && !selectedMatch && <>
                      <Button disabled={!ground || reviewedGround || !ground.is_tree} onClick={() => void saveDecision("matched")}>Accept match and continue</Button>
                      <Button disabled={!ground || reviewedGround || !ground.is_tree} onClick={() => void saveDecision("corrected")} variant="outline">Save correction and continue</Button>
                      <Button onClick={() => void saveDecision("false_positive")} variant="danger">Record false positive</Button>
                    </>}
                    <Button disabled={!ground || reviewedGround || !ground.is_tree} onClick={() => void saveDecision("false_negative")} variant="outline">Record missed tree</Button>
                  </div>
                </fieldset>}
              </section>
            </div>

            <details className="specialist-review__disclosure">
              <summary>Spatial context map</summary>
              <SpatialWorkspaceMap height={440} layers={mapLayers} onFeatureClick={(feature) => {
                const treeId = feature.properties?.tree_observation_id;
                const groundId = feature.properties?.ground_truth_id;
                if (typeof treeId === "string") chooseObservation(treeId);
                if (typeof groundId === "string") setSelectedGroundId(groundId);
              }} />
              <div className="specialist-review__actions">
                <MapLegend className="bg-blue-500" label="Tree observations" />
                <MapLegend className="bg-emerald-500" label="Ground truth" />
                <MapLegend className="bg-indigo-500" label="Matches" />
                <MapLegend className="bg-amber-500" label="False positive" />
                <MapLegend className="bg-rose-500" label="Missed tree" />
                <MapLegend className="bg-purple-500" label="Correction" />
              </div>
            </details>

            {open && profile?.permissions.includes("validation.record_ground_truth") && <details
              className="specialist-review__disclosure"
              open={gtFormOpen}
              onToggle={(event) => setGtFormOpen(event.currentTarget.open)}
            >
              <summary>Add a ground-truth record</summary>
              <form
                className="space-y-6 p-5 sm:p-6"
                data-testid="ground-truth-form"
                onSubmit={createGroundTruth}
              >
                <div className="grid min-w-0 gap-5 md:grid-cols-2 xl:grid-cols-4">
                  <FormField
                    htmlFor="gt-field-code"
                    label="Field code"
                    required
                  >
                    <input
                      className={inputClassName}
                      id="gt-field-code"
                      placeholder="GT-SIIT-025"
                      required
                      value={fieldCode}
                      onChange={(event) =>
                        setFieldCode(
                          event.target.value,
                        )
                      }
                    />
                  </FormField>

                  <FormField
                    htmlFor="gt-species"
                    label="Species"
                  >
                    <select
                      aria-label="Ground-truth species"
                      className={inputClassName}
                      id="gt-species"
                      value={speciesId}
                      onChange={(event) =>
                        setSpeciesId(
                          event.target.value,
                        )
                      }
                    >
                      <option value="">
                        Unknown or not recorded
                      </option>

                      {scopes?.species.map(
                        (item) => (
                          <option
                            key={item.species_id}
                            value={
                              item.species_id
                            }
                          >
                            {item.scientific_name} ·{" "}
                            {item.common_name}
                          </option>
                        ),
                      )}
                    </select>
                  </FormField>

                  <FormField
                    htmlFor="gt-health"
                    label="Health status"
                  >
                    <select
                      className={inputClassName}
                      id="gt-health"
                      value={health}
                      onChange={(event) =>
                        setHealth(
                          event.target.value,
                        )
                      }
                    >
                      <option value="healthy">
                        Healthy
                      </option>
                      <option value="stressed">
                        Stressed
                      </option>
                      <option value="unknown">
                        Unknown
                      </option>
                      <option value="dead">
                        Dead
                      </option>
                    </select>
                  </FormField>

                  <FormField
                    helperText="Long storage paths will wrap below without expanding the card."
                    htmlFor="gt-photo"
                    label="Field photo path"
                  >
                    <input
                      className={inputClassName}
                      id="gt-photo"
                      placeholder="validation-photos/mission/field-code.jpg"
                      title={photoPath}
                      value={photoPath}
                      onChange={(event) =>
                        setPhotoPath(
                          event.target.value,
                        )
                      }
                    />

                    {photoPath ? (
                      <p
                        className={[
                          "mt-2 max-w-full break-all rounded-lg",
                          "border border-slate-200 bg-slate-50 px-3 py-2",
                          "font-mono text-[11px] leading-5 text-slate-500",
                        ].join(" ")}
                        title={photoPath}
                      >
                        {photoPath}
                      </p>
                    ) : null}
                  </FormField>
                </div>

                <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
                  <div className="mb-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      Measurements
                    </p>
                  </div>

                  <div className="grid min-w-0 grid-cols-2 gap-4 lg:grid-cols-4">
                    <FormField
                      htmlFor="gt-height"
                      label="Height (m)"
                    >
                      <input
                        className={compactInputClassName}
                        id="gt-height"
                        min="0"
                        step=".01"
                        type="number"
                        value={height}
                        onChange={(event) =>
                          setHeight(
                            event.target.value,
                          )
                        }
                      />
                    </FormField>

                    <FormField
                      htmlFor="gt-age"
                      label="Reference age"
                    >
                      <input
                        className={compactInputClassName}
                        id="gt-age"
                        min="0"
                        step=".1"
                        type="number"
                        value={age}
                        onChange={(event) =>
                          setAge(
                            event.target.value,
                          )
                        }
                      />
                    </FormField>

                    <FormField
                      htmlFor="gt-dbh"
                      label="DBH (cm)"
                    >
                      <input
                        className={compactInputClassName}
                        id="gt-dbh"
                        min="0"
                        step=".1"
                        type="number"
                        value={diameter}
                        onChange={(event) =>
                          setDiameter(
                            event.target.value,
                          )
                        }
                      />
                    </FormField>

                    <FormField
                      htmlFor="gt-crown"
                      label="Crown diameter (m)"
                    >
                      <input
                        className={compactInputClassName}
                        id="gt-crown"
                        min="0"
                        step=".1"
                        type="number"
                        value={crownDiameter}
                        onChange={(event) =>
                          setCrownDiameter(
                            event.target.value,
                          )
                        }
                      />
                    </FormField>
                  </div>
                </section>

                <div className="grid min-w-0 gap-5 lg:grid-cols-2">
                  <FormField
                    htmlFor="gt-notes"
                    label="Field notes"
                  >
                    <RichTextEditor
                      ariaLabel="Field notes"
                      compact
                      id="gt-notes"
                      maxLength={10_000}
                      onChange={setNotes}
                      placeholder="Ground truth observations, species indicators, crown measurements…"
                      value={notes}
                    />
                  </FormField>

                  <FormField
                    htmlFor="gt-age-notes"
                    label="Age limitations"
                  >
                    <RichTextEditor
                      ariaLabel="Age limitations"
                      compact
                      id="gt-age-notes"
                      maxLength={10_000}
                      onChange={setAgeNotes}
                      placeholder="Method assumptions, allometric model uncertainty, plot conditions…"
                      value={ageNotes}
                    />
                  </FormField>
                </div>

                <label
                  className={[
                    "flex cursor-pointer items-start justify-between gap-4",
                    "rounded-2xl border border-slate-200 bg-slate-50",
                    "px-4 py-3.5",
                  ].join(" ")}
                  htmlFor="gt-is-tree"
                >
                  <span className="min-w-0">
                    <strong className="block text-sm font-semibold text-slate-800">
                      Object is a mangrove tree
                    </strong>

                    <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                      Uncheck for non-tree field
                      observations.
                    </span>
                  </span>

                  <input
                    checked={isTree}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    id="gt-is-tree"
                    type="checkbox"
                    onChange={(event) =>
                      setIsTree(
                        event.target.checked,
                      )
                    }
                  />
                </label>

                <div className="space-y-2">
                  {observation?.longitude != null && observation?.latitude != null ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span>Set the surveyed coordinate on the map or snap to the selected tree.</span>
                      <Button
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={() => setPoint([[observation.longitude as number, observation.latitude as number]])}
                      >
                        Use {observation.tree_code} coordinates
                      </Button>
                    </div>
                  ) : null}
                  <div className="relative z-0 min-w-0 overflow-hidden rounded-2xl border border-slate-200">
                    <GeometryEditorMap
                      contextFeatures={
                        contextFeatures
                      }
                      height={300}
                      label="Ground-truth point"
                      mode="point"
                      value={point}
                      onChange={setPoint}
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-slate-200 pt-5">
                  <Button
                    disabled={
                      saving || dirty || !point.length || !profile?.permissions.includes("validation.record_ground_truth")
                    }
                    icon={<Plus size={15} />}
                    type="submit"
                  >
                    Save ground-truth record
                  </Button>
                </div>
              </form>
            </details>}

            <section className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(300px,400px)]">
              <article className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <header className="border-b border-slate-200 px-5 py-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
                    Saved decisions
                  </p>

                  <h2 className="mt-1 text-base font-semibold text-slate-950">
                    Validation matches
                  </h2>
                </header>

                {workspace.matches.length ? <div className="overflow-x-auto" role="region" aria-label="Saved validation decisions" tabIndex={0}>
                  <table className="min-w-full border-collapse text-left text-sm">
                    <thead className="bg-slate-50">
                      <tr className="border-b border-slate-200">
                        <th className="whitespace-nowrap px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          AI / Field
                        </th>

                        <th className="whitespace-nowrap px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Decision
                        </th>

                        <th className="whitespace-nowrap px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Spatial error
                        </th>

                        <th className="whitespace-nowrap px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Height error
                        </th>

                        <th className="whitespace-nowrap px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Age error
                        </th>

                        <th className="whitespace-nowrap px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Original
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-200">
                      {workspace.matches.map(
                        (match) => (
                          <tr
                            className="transition hover:bg-slate-50/70"
                            data-testid="validation-match-row"
                            key={
                              match.validation_match_id
                            }
                          >
                            <td className="max-w-[240px] px-5 py-4">
                              <strong
                                className="block truncate text-sm font-semibold text-slate-950"
                                title={
                                  match.tree_code ??
                                  "No AI detection"
                                }
                              >
                                {match.tree_code ??
                                  "No AI detection"}
                              </strong>

                              <span
                                className="mt-0.5 block truncate text-xs text-slate-500"
                                title={
                                  match.field_code ??
                                  "No field match"
                                }
                              >
                                {match.field_code ??
                                  "No field match"}
                                {match.accepted_species_id
                                  ? ` · Verified: ${speciesNameById.get(match.accepted_species_id) ?? match.accepted_species_id}`
                                  : ""}
                              </span>
                            </td>

                            <td className="whitespace-nowrap px-5 py-4">
                              <div className="flex flex-col items-start gap-1">
                                <StatusBadge
                                  status={
                                    match.decision
                                  }
                                />
                                {["matched", "corrected"].includes(match.decision) ? (
                                  <span className="text-[11px] font-medium text-emerald-700">
                                    Manually verified
                                  </span>
                                ) : match.decision === "false_positive" ? (
                                  <span className="text-[11px] font-medium text-rose-700">
                                    Rejected (excluded from active totals)
                                  </span>
                                ) : null}
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                              {measured(
                                match.distance_error_m,
                                "m",
                              )}
                            </td>

                            <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                              {measured(
                                match.height_error_m,
                                "m",
                              )}
                            </td>

                            <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                              {measured(
                                match.age_error_years,
                                "years",
                              )}
                            </td>

                            <td className="px-5 py-4 text-xs text-slate-600">
                              {match.tree_observation_id ? (() => {
                                const orig = match.original_prediction;
                                const origSpeciesId = typeof orig.species_id === "string" ? orig.species_id : null;
                                const origSpeciesName = origSpeciesId
                                  ? (speciesNameById.get(origSpeciesId) ?? origSpeciesId)
                                  : "Unclassified";
                                const origConf = orig.detection_confidence != null ? pct(Number(orig.detection_confidence)) : null;
                                return (
                                  <div className="flex flex-col gap-0.5">
                                    <span>
                                      AI: {origSpeciesName}{origConf ? ` · ${origConf}` : ""}
                                    </span>
                                    <span className="text-[11px] text-slate-400">
                                      Original evidence retained
                                    </span>
                                  </div>
                                );
                              })() : "No AI record"}
                            </td>
                          </tr>
                        ),
                      )}

                    </tbody>
                  </table>
                </div> : <EmptyState title="No decisions recorded" description="Select evidence and record a decision."
                  icon={<ClipboardCheck aria-hidden="true" size={22} />} />}
              </article>

              <article className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
                      Computed evidence
                    </p>

                    <h2 className="mt-1 text-base font-semibold text-slate-950">
                      Accuracy metrics
                    </h2>
                  </div>

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <Calculator
                      aria-hidden="true"
                      size={20}
                    />
                  </div>
                </header>

                <div
                  className="space-y-3 p-5"
                  data-testid="validation-metric-list"
                >
                  {workspace.metrics.map(
                    (metric) => (
                      <div
                        className="flex min-w-0 items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3"
                        data-testid="validation-metric-row"
                        key={metric.metric_id}
                      >
                        <span className="min-w-0 break-words text-sm font-medium text-slate-700 [overflow-wrap:anywhere]">
                          {metricLabel[
                            metric.metric_code
                          ] ??
                            metric.metric_code.replaceAll(
                              "_",
                              " ",
                            )}
                        </span>

                        <div className="shrink-0 text-right">
                          <strong className="block text-sm font-semibold text-slate-950">
                            {metric.sample_size === 0 ? "Unavailable" : [
                              "detection_precision",
                              "detection_recall",
                              "detection_f1",
                              "count_precision",
                              "count_recall",
                              "count_f1",
                              "species_accuracy",
                            ].includes(
                              metric.metric_code,
                            )
                              ? pct(
                                  metric.metric_value,
                                )
                              : metric.metric_value.toFixed(
                                  3,
                                )}
                          </strong>

                          <small className="mt-0.5 block text-[10px] text-slate-400">
                            n = {metric.sample_size}
                          </small>
                        </div>
                      </div>
                    ),
                  )}

                  {!workspace.metrics.length ? (
                    <EmptyState
                      description="Save validation decisions, then recompute accuracy."
                      icon={
                        <Trees
                          aria-hidden="true"
                          size={22}
                        />
                      }
                      title="Metrics not computed"
                    />
                  ) : null}
                </div>
              </article>
            </section>
          </>
        ) : null}
      <Modal open={Boolean(discardAction)} title="Discard unsaved decision?" eyebrow="Tree review"
        description="The current decision has edits that have not been saved." onClose={() => setDiscardAction(null)}
        footer={<>
          <Button variant="outline" onClick={() => setDiscardAction(null)}>Keep editing</Button>
          <Button variant="danger" onClick={() => { clearDecision(); discardAction?.(); setDiscardAction(null); }}>Discard changes</Button>
        </>} />
      <Modal open={completionOpen} title="Complete validation session" eyebrow="Review summary"
        description={`${acceptedCount} accepted, ${correctedCount} corrected, ${rejectedCount} rejected and ${missedCount} missed trees.`}
        onClose={() => { if (!saving) setCompletionOpen(false); }}
        footer={<>
          <Button variant="outline" disabled={saving} onClick={() => setCompletionOpen(false)}>Keep reviewing</Button>
          <Button variant="success" loading={saving} disabled={!completionNotes.trim()} onClick={() => void completeValidation()}>Complete session</Button>
        </>}>
        <FormField htmlFor="completion-notes" label="Completion notes" required>
          <textarea id="completion-notes" rows={3} className={inputClassName} value={completionNotes}
            onChange={(event) => setCompletionNotes(event.target.value)} />
        </FormField>
        {error && <p role="alert">{error}</p>}
      </Modal>
    </div>
  );
}

function MapLegend({
  className,
  label,
}: {
  className: string;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        aria-hidden="true"
        className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${className}`}
      />

      {label}
    </span>
  );
}
