import type { Feature } from "geojson";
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
import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { RichTextEditor } from "../../components/common/RichTextEditor";
import { AppToolbar } from "../../components/common/AppToolbar";
import { ViewToggle, useCollectionView } from "../../components/common/ViewToggle";
import { GeometryEditorMap } from "../../components/maps/GeometryEditorMap";
import { DetectionVisualInspector } from "../../components/evidence/DetectionVisualInspector";
import {
  SpatialWorkspaceMap,
  type SpatialLayer,
} from "../../components/maps/SpatialWorkspaceMap";
import { ResearcherValidationSessionForm } from "../../components/validation/ResearcherValidationSessionForm";
import { useAuth } from "../../context/AuthContext";
import type { Coordinate } from "../../services/researcherWorkflowService";
import {
  formatBboxCoords,
  formatVideoSegmentLabel,
  parseBoundingBoxMeta,
} from "../../utils/detectionEvidence";
import {
  validationWorkflowService,
  type ValidationDecision,
  type ValidationScopes,
  type ValidationWorkspace,
} from "../../services/validationWorkflowService";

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

const formatAgeEstimate = (
  value: number | null | undefined,
) =>
  value == null
    ? "Age estimate not available"
    : `Estimated: ${Number(value).toFixed(2)} years (Allometric Canopy-Height Model)`;

const validationConditionLabel = (status: string) =>
  ["validated", "corrected"].includes(status)
    ? "Manually verified"
    : "Not validated - field verification required";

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

function ContextCard({
  label,
  value,
  description,
  children,
}: {
  label: string;
  value?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <article className="panel stat-card" style={{ padding: "18px 20px" }}>
      <p style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", margin: "0 0 6px" }}>
        {label}
      </p>
      {value ? (
        <div style={{ fontSize: "20px", fontWeight: 700, color: "var(--text)", lineHeight: 1.2 }}>
          {value}
        </div>
      ) : null}
      {description ? (
        <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "6px", lineHeight: 1.4 }}>
          {description}
        </div>
      ) : null}
      {children}
    </article>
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
      const [
        workspaceData,
        scopeData,
      ] = await Promise.all([
        validationWorkflowService.workspace(
          validationSessionId,
        ),
        validationWorkflowService.scopes(),
      ]);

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
          : workspaceData.ground_truth_records[0]
              ?.ground_truth_id ?? "",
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

  useEffect(() => {
    if (!observation) return;

    setAcceptedSpecies(
      observation.species_id ?? "",
    );

    setAcceptedHeight(
      observation.height_m?.toString() ?? "",
    );

    setAcceptedAge(
      observation.estimated_age_years?.toString() ??
        "",
    );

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

    if (!point[0] || !profile?.permissions.includes("validation.record_ground_truth")) return;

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
    if (!profile?.permissions.includes("validation.decide")) return;
    const heightChanged = acceptedHeight !== (observation?.height_m?.toString() ?? "");
    const ageChanged = acceptedAge !== (observation?.estimated_age_years?.toString() ?? "");
    if (
      decision === "corrected" &&
      !acceptedSpecies &&
      (!heightChanged && !ageChanged && !correctionPointEdited)
    ) {
      setError("Invalid category.");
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
          accepted_is_tree:
            decision !== "false_positive" &&
            isTree,

          corrected_geometry:
            decision === "corrected" &&
            (correctionPointEdited ||
              !Number.isFinite(observation?.longitude) ||
              !Number.isFinite(observation?.latitude)) &&
            correctionPoint[0]
              ? {
                  type: "Point",
                  coordinates:
                    correctionPoint[0],
                }
              : undefined,

          notes:
            matchNotes ||
            (decision === "false_positive" ? rejectionReason.trim() : "") ||
            `${decision.replaceAll(
              "_",
              " ",
            )} recorded in the Researcher validation workspace.`,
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
            age_limitations: ageNotes,
            ...(decision === "false_positive"
              ? { rejection_reason: rejectionReason.trim() || matchNotes.trim() }
              : {}),
          },
        },
      );

      setNotice("Detection updated.");
      if (decision === "false_positive") {
        setRejectionReason("");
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
    const completionNotes =
      window.prompt(
        "Completion notes",
        "Ground-truth review completed against the canonical AI results.",
      ) ?? "";

    if (!completionNotes.trim()) return;

    setSaving(true);
    setError("");

    try {
      await validationWorkflowService.completeTask(
        validationSessionId,
        completionNotes,
      );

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
                  saving ||
                  !profile?.permissions.includes("accuracy.recompute") ||
                  !workspace?.matches.length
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
                  workspace?.metrics.length !== 6 ||
                  workspace?.context.status ===
                    "completed"
                }
                icon={
                  <CheckCircle2 size={16} />
                }
                onClick={() =>
                  void completeValidation()
                }
                variant="success"
              >
                Complete validation
              </Button>

              <Button
                onClick={() => navigate(basePath)}
                variant="outline"
              >
                All sessions
              </Button>
            </div>
          }
          description="Compare mission AI observations with field measurements, retain original model evidence, and save accepted outcomes as separate validation records."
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
            <section className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <ContextCard
                description={
                  workspace.context.mission_title
                }
                label="Mission"
                value={
                  workspace.context.mission_code
                }
              />

              <ContextCard
                description={`${workspace.observations.length} AI observations`}
                label="Flight"
                value={
                  workspace.context.flight_code ??
                  "All flights"
                }
              />

              <ContextCard
                description={`${workspace.ground_truth_records.length} field records`}
                label="Plot"
                value={
                  workspace.context.plot_code ??
                  "Mission coverage"
                }
              />

              <ContextCard label="Status">
                <div className="mt-2">
                  <StatusBadge
                    status={
                      workspace.context.status
                    }
                  />
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  {workspace.matches.length} saved
                  decisions
                </p>
              </ContextCard>
            </section>

            <section className="grid min-w-0 items-stretch gap-6 xl:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
              <aside className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:h-[620px]">
                <header className="border-b border-slate-200 px-5 py-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
                    AI observations
                  </p>

                  <h2 className="mt-1 text-base font-semibold text-slate-950">
                    Mission tree results
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    {workspace.observations.length}{" "}
                    available observations
                  </p>
                </header>

                <div
                  className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3"
                  data-testid="validation-observation-list"
                >
                  {workspace.observations.map(
                    (item) => {
                      const active =
                        item.tree_observation_id ===
                        selectedObservationId;

                      return (
                        <button
                          aria-current={
                            active
                              ? "true"
                              : undefined
                          }
                          className={[
                            "block w-full min-w-0 overflow-hidden rounded-xl",
                            "border p-3 text-left transition",
                            "focus:outline-none focus:ring-4 focus:ring-emerald-100",
                            active
                              ? "border-emerald-400 bg-emerald-50 ring-1 ring-emerald-200"
                              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                          ].join(" ")}
                          key={
                            item.tree_observation_id
                          }
                          onClick={() =>
                            setSelectedObservationId(
                              item.tree_observation_id,
                            )
                          }
                          type="button"
                        >
                          <div className="flex min-w-0 items-start justify-between gap-3">
                            <strong
                              className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-950"
                              title={
                                item.tree_code
                              }
                            >
                              {item.tree_code}
                            </strong>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              <StatusBadge
                                status={
                                  item.match_state ??
                                  item.validation_status
                                }
                              />
                            </div>
                          </div>

                          <p
                            className="mt-2 min-w-0 truncate text-xs font-medium text-slate-700"
                            title={`${
                              (item.species_id ? speciesNameById.get(item.species_id) : null) ??
                              item.species ??
                              "Unknown species"
                            } · ${pct(
                              item.detection_confidence,
                            )}`}
                          >
                            {(item.species_id ? speciesNameById.get(item.species_id) : null) ??
                              item.species ??
                              "Unknown species"}{" "}
                            ·{" "}
                            {pct(
                              item.detection_confidence,
                            )}
                          </p>

                          <p className="mt-1 break-words text-xs leading-5 text-slate-500">
                            {measured(
                              item.height_m,
                              "m",
                            )}{" "}
                            · {formatAgeEstimate(item.estimated_age_years)}
                          </p>
                          <p className="mt-1 break-words text-[11px] font-medium text-slate-600">
                            {validationConditionLabel(item.validation_status)}
                          </p>
                          {(() => {
                            const boxMeta = parseBoundingBoxMeta(item.bounding_box);
                            const hasBox = boxMeta.x1 != null;
                            if (!item.source_file_name && !hasBox) return null;
                            return (
                              <p className="mt-1 truncate text-[11px] text-slate-500">
                                {item.source_file_type === "video" || boxMeta.frameNumber != null
                                  ? `🎬 ${formatVideoSegmentLabel(boxMeta, item.source_file_type)}`
                                  : `📷 ${item.source_file_name ?? "Still image"}`}
                                {hasBox ? ` · ${formatBboxCoords(boxMeta)}` : ""}
                              </p>
                            );
                          })()}
                        </button>
                      );
                    },
                  )}

                  {!workspace.observations.length ? (
                    <EmptyState
                      description="Process mission media before matching AI results with field evidence."
                      icon={
                        <Trees
                          aria-hidden="true"
                          size={22}
                        />
                      }
                      title="No AI observations"
                    />
                  ) : null}
                </div>
              </aside>

              <section className="relative z-0 isolate flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:h-[620px]">
                <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
                      Validation map
                    </p>

                    <h2 className="mt-1 text-base font-semibold text-slate-950">
                      AI-to-field evidence
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      Select an AI observation or field
                      record from the map.
                    </p>
                  </div>

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <LocateFixed
                      aria-hidden="true"
                      size={20}
                    />
                  </div>
                </header>

                <div className="relative z-0 min-h-[420px] flex-1 overflow-hidden">
                  <SpatialWorkspaceMap
                    height={500}
                    layers={mapLayers}
                    onFeatureClick={(feature) => {
                      const treeId = String(
                        feature.properties
                          ?.tree_observation_id ??
                          "",
                      );

                      const groundId = String(
                        feature.properties
                          ?.ground_truth_id ?? "",
                      );

                      if (treeId) {
                        setSelectedObservationId(
                          treeId,
                        );
                      }

                      if (groundId) {
                        setSelectedGroundId(
                          groundId,
                        );
                      }
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
                  <MapLegend
                    className="bg-blue-500"
                    label="AI trees"
                  />

                  <MapLegend
                    className="bg-emerald-500"
                    label="Ground truth"
                  />

                  <MapLegend
                    className="bg-indigo-500"
                    label="Matches"
                  />

                  <MapLegend
                    className="bg-amber-500"
                    label="False positive"
                  />

                  <MapLegend
                    className="bg-rose-500"
                    label="False negative"
                  />

                  <MapLegend
                    className="bg-purple-500"
                    label="Correction"
                  />
                </div>
              </section>
            </section>

            <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <header className="border-b border-slate-200 px-5 py-4 sm:px-6">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
                  Field record editor
                </p>

                <h2 className="mt-1 text-base font-semibold text-slate-950">
                  Ground truth
                </h2>

                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Record field measurements and place
                  the observation on the validation map.
                </p>
              </header>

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
                      <option value="damaged">
                        Damaged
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

                <div className="flex justify-end border-t border-slate-200 pt-5">
                  <Button
                    disabled={
                      saving || !point.length || !profile?.permissions.includes("validation.record_ground_truth")
                    }
                    icon={<Plus size={15} />}
                    type="submit"
                  >
                    Save ground-truth record
                  </Button>
                </div>
              </form>
            </section>

            <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
                    Object-level matching
                  </p>

                  <h2 className="mt-1 text-base font-semibold text-slate-950">
                    Confirm evidence and accepted values
                  </h2>
                </div>

                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                  <Ruler
                    aria-hidden="true"
                    size={20}
                  />
                </div>
              </header>

              <div className="space-y-6 p-5 sm:p-6">
                <section className="grid min-w-0 gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 md:grid-cols-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">
                      Selected AI observation
                    </p>

                    {observation ? (
                      <>
                        <strong
                          className="mt-1 block truncate text-sm font-semibold text-slate-950"
                          title={
                            observation.tree_code
                          }
                        >
                          {observation.tree_code}
                        </strong>

                        <p
                          className="mt-1 truncate text-xs text-slate-600"
                          title={`${
                            (observation.species_id ? speciesNameById.get(observation.species_id) : null) ??
                            observation.species ??
                            "Unknown"
                          } · ${pct(
                            observation.detection_confidence,
                          )}`}
                        >
                          {(observation.species_id ? speciesNameById.get(observation.species_id) : null) ??
                            observation.species ??
                            "Unknown"}{" "}
                          ·{" "}
                          {pct(
                            observation.detection_confidence,
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatAgeEstimate(observation.estimated_age_years)} · {validationConditionLabel(observation.validation_status)}
                        </p>
                      </>
                    ) : (
                      <strong className="mt-1 block text-sm text-slate-400">
                        None selected
                      </strong>
                    )}
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">
                      Selected field record
                    </p>

                    {ground ? (
                      <>
                        <strong
                          className="mt-1 block truncate text-sm font-semibold text-slate-950"
                          title={ground.field_code}
                        >
                          {ground.field_code}
                        </strong>

                        <p
                          className="mt-1 truncate text-xs text-slate-600"
                          title={`${
                            ground.species ??
                            "Unknown"
                          } · ${measured(
                            ground.height_m,
                            "m",
                          )}`}
                        >
                          {ground.species ??
                            "Unknown"}{" "}
                          ·{" "}
                          {measured(
                            ground.height_m,
                            "m",
                          )}
                        </p>
                      </>
                    ) : (
                      <strong className="mt-1 block text-sm text-slate-400">
                        None selected
                      </strong>
                    )}
                  </div>

                  <FormField
                    htmlFor="gt-select-match"
                    label="Ground-truth record"
                  >
                    <select
                      aria-label="Selected ground-truth record"
                      className={compactInputClassName}
                      id="gt-select-match"
                      value={selectedGroundId}
                      onChange={(event) =>
                        setSelectedGroundId(
                          event.target.value,
                        )
                      }
                    >
                      <option value="">
                        Select field record
                      </option>

                      {workspace.ground_truth_records.map(
                        (item) => (
                          <option
                            key={
                              item.ground_truth_id
                            }
                            value={
                              item.ground_truth_id
                            }
                          >
                            {item.field_code} ·{" "}
                            {item.species ??
                              "Unknown"}
                          </option>
                        ),
                      )}
                    </select>
                  </FormField>
                </section>

                {observation && (
                  <DetectionVisualInspector
                    aiCategory={observation.ai_category}
                    aiConfidence={observation.ai_confidence}
                    boundingBox={observation.bounding_box}
                    compact
                    confidence={observation.detection_confidence}
                    crownPolygon={observation.crown_geometry}
                    rejectionReason={observation.rejection_reason}
                    sourceFileName={observation.source_file_name}
                    sourceFileType={observation.source_file_type}
                    sourceMediaId={observation.source_media_id}
                    speciesLabel={
                      (observation.species_id ? speciesNameById.get(observation.species_id) : null) ??
                      observation.species ??
                      null
                    }
                    treeCode={observation.tree_code}
                    validationStatus={observation.validation_status}
                    verifiedAt={observation.verified_at}
                    verifiedByName={observation.verified_by_name}
                  />
                )}

                <div className="grid min-w-0 gap-5 md:grid-cols-2 xl:grid-cols-4">
                  <FormField
                    htmlFor="accepted-species"
                    label="Final accepted species"
                  >
                    <select
                      className={inputClassName}
                      id="accepted-species"
                      value={acceptedSpecies}
                      onChange={(event) =>
                        setAcceptedSpecies(
                          event.target.value,
                        )
                      }
                    >
                      <option value="">
                        No accepted species
                      </option>

                      {scopes?.species.map(
                        (item) => (
                          <option
                            key={item.species_id}
                            value={
                              item.species_id
                            }
                          >
                            {item.scientific_name}
                          </option>
                        ),
                      )}
                    </select>
                  </FormField>

                  <FormField
                    htmlFor="accepted-height"
                    label="Final accepted height"
                  >
                    <input
                      className={inputClassName}
                      id="accepted-height"
                      min="0"
                      step=".01"
                      type="number"
                      value={acceptedHeight}
                      onChange={(event) =>
                        setAcceptedHeight(
                          event.target.value,
                        )
                      }
                    />
                  </FormField>

                  <FormField
                    htmlFor="accepted-age"
                    label="Final accepted age"
                  >
                    <input
                      className={inputClassName}
                      id="accepted-age"
                      min="0"
                      step=".1"
                      type="number"
                      value={acceptedAge}
                      onChange={(event) =>
                        setAcceptedAge(
                          event.target.value,
                        )
                      }
                    />
                  </FormField>

                  <FormField
                    htmlFor="match-notes"
                    label="Validation notes"
                  >
                    <input
                      className={inputClassName}
                      id="match-notes"
                      placeholder="Decision rationale and field evidence."
                      value={matchNotes}
                      onChange={(event) =>
                        setMatchNotes(
                          event.target.value,
                        )
                      }
                    />
                  </FormField>

                  <FormField
                    htmlFor="rejection-reason"
                    label="Rejection reason (required for false positive)"
                  >
                    <input
                      className={inputClassName}
                      id="rejection-reason"
                      placeholder="Why this AI detection is rejected (e.g. shadow, drift-wood, non-mangrove)"
                      value={rejectionReason}
                      onChange={(event) =>
                        setRejectionReason(
                          event.target.value,
                        )
                      }
                    />
                  </FormField>
                </div>

                <details className="group overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50">
                    <span className="flex items-center justify-between gap-3">
                      Correction geometry

                      <span
                        aria-hidden="true"
                        className="text-xs text-slate-400 transition group-open:rotate-180"
                      >
                        ▼
                      </span>
                    </span>
                  </summary>

                  <div className="border-t border-slate-200 p-4">
                    {observation &&
                    (!Number.isFinite(
                      observation.longitude,
                    ) ||
                      !Number.isFinite(
                        observation.latitude,
                      )) ? (
                      <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800">
                        This media detection has no
                        georeferenced tree point.
                        Select a correction point on
                        the map before saving a
                        correction.
                      </p>
                    ) : null}

                    <div className="relative z-0 min-w-0 overflow-hidden rounded-xl border border-slate-200">
                      <GeometryEditorMap
                        contextFeatures={
                          contextFeatures
                        }
                        height={300}
                        label="Correction point"
                        mode="point"
                        value={correctionPoint}
                        onChange={(next) => {
                          setCorrectionPoint(next);
                          setCorrectionPointEdited(true);
                        }}
                      />
                    </div>
                  </div>
                </details>

                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-5">
                  <Button
                    disabled={
                      saving ||
                      !profile?.permissions.includes("validation.decide") ||
                      !observation ||
                      !ground
                    }
                    icon={
                      <CheckCircle2 size={15} />
                    }
                    onClick={() =>
                      void saveDecision("matched")
                    }
                  >
                    Confirm match
                  </Button>

                  <Button
                    disabled={
                      saving ||
                      !profile?.permissions.includes("validation.decide") ||
                      !observation ||
                      !ground
                    }
                    onClick={() =>
                      void saveDecision(
                        "corrected",
                      )
                    }
                    variant="outline"
                  >
                    Save correction
                  </Button>

                  <Button
                    disabled={
                      saving || !profile?.permissions.includes("validation.decide") || !observation
                    }
                    onClick={() =>
                      void saveDecision(
                        "false_positive",
                      )
                    }
                    variant="danger"
                  >
                    Record false positive
                  </Button>

                  <Button
                    disabled={saving || !profile?.permissions.includes("validation.decide") || !ground}
                    onClick={() =>
                      void saveDecision(
                        "false_negative",
                      )
                    }
                    variant="outline"
                  >
                    Record false negative
                  </Button>
                </div>

                <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">
                  <strong className="font-semibold text-slate-800">
                    Original prediction preserved:
                  </strong>{" "}
                  every decision retains a JSON
                  snapshot of the original tree,
                  species, height, age, and geometry.
                  Accepted values and corrected
                  geometry are stored separately.
                </p>
              </div>
            </section>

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

                <div className="overflow-x-auto">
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

                      {!workspace.matches.length ? (
                        <tr>
                          <td colSpan={6}>
                            <EmptyState
                              description="Select AI and field evidence to save a match or error state."
                              icon={
                                <ClipboardCheck
                                  aria-hidden="true"
                                  size={22}
                                />
                              }
                              title="No decisions recorded"
                            />
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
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
                            {[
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
