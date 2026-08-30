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

import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { GeometryEditorMap } from "../../components/maps/GeometryEditorMap";
import {
  SpatialWorkspaceMap,
  type SpatialLayer,
} from "../../components/maps/SpatialWorkspaceMap";
import { ResearcherValidationSessionForm } from "../../components/validation/ResearcherValidationSessionForm";
import { useAuth } from "../../context/AuthContext";
import type { Coordinate } from "../../services/researcherWorkflowService";
import {
  validationWorkflowService,
  type ValidationDecision,
  type ValidationScopes,
  type ValidationWorkspace,
} from "../../services/validationWorkflowService";

const inputClassName = [
  "block h-11 min-w-0 w-full max-w-full rounded-xl",
  "border border-slate-300 bg-white px-3.5",
  "text-sm text-slate-950 outline-none transition",
  "placeholder:text-slate-400",
  "hover:border-slate-400",
  "focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100",
  "disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500",
].join(" ");

const compactInputClassName = [
  "block h-10 min-w-0 w-full max-w-full rounded-lg",
  "border border-slate-300 bg-white px-3",
  "text-sm text-slate-950 outline-none transition",
  "placeholder:text-slate-400",
  "hover:border-slate-400",
  "focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100",
  "disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500",
].join(" ");

const textAreaClassName = [
  "block min-w-0 w-full max-w-full resize-y rounded-xl",
  "border border-slate-300 bg-white px-3.5 py-3",
  "text-sm leading-6 text-slate-950 outline-none transition",
  "placeholder:text-slate-400",
  "hover:border-slate-400",
  "focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100",
].join(" ");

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
    <section
      className={[
        "flex flex-col gap-4 rounded-2xl border border-red-200",
        "bg-red-50 px-4 py-4 sm:flex-row sm:items-start",
        "sm:justify-between",
      ].join(" ")}
      role="alert"
    >
      <div className="min-w-0">
        <strong className="block text-sm font-semibold text-red-900">
          {title}
        </strong>

        <p className="mt-1 break-words text-sm leading-6 text-red-700 [overflow-wrap:anywhere]">
          {error}
        </p>
      </div>

      <div className="shrink-0">
        <Button
          icon={<RefreshCw size={15} />}
          onClick={onRetry}
          variant="outline"
        >
          Retry
        </Button>
      </div>
    </section>
  );
}

function LoadingState({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div
      className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center text-sm text-slate-500 shadow-sm"
      role="status"
    >
      {children}
    </div>
  );
}

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        {icon}
      </div>

      <strong className="mt-4 text-base font-semibold text-slate-950">
        {title}
      </strong>

      <p className="mt-1 max-w-md text-sm leading-6 text-slate-600">
        {description}
      </p>

      {action ? (
        <div className="mt-5">{action}</div>
      ) : null}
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
    <article className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
        {label}
      </p>

      {value ? (
        <div className="mt-1 max-w-full break-words text-lg font-semibold text-slate-950 [overflow-wrap:anywhere]">
          {value}
        </div>
      ) : null}

      {description ? (
        <div className="mt-1 max-w-full break-words text-xs leading-5 text-slate-500 [overflow-wrap:anywhere]">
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

  return (
    <div className="min-h-screen bg-slate-50/70">
      <div className="mx-auto max-w-7xl space-y-7 py-6 sm:px-6">
        <PageHeader
          actions={profile?.permissions.includes("validation.create") ?
            <Link
              className={[
                "inline-flex min-h-10 items-center justify-center gap-2",
                "rounded-xl bg-emerald-700 px-4 py-2",
                "text-sm font-semibold text-white shadow-sm transition",
                "hover:bg-emerald-800",
                "focus:outline-none focus:ring-4 focus:ring-emerald-100",
              ].join(" ")}
              to={`${basePath}/new`}
            >
                <Plus
                  aria-hidden="true"
                  size={16}
                  className="text-white"
                />

                <span className="text-white">Create validation session</span>
            </Link> : undefined
          }
          description="Create mission-scoped field campaigns, collect ground truth, match AI observations, preserve corrections, and recompute accuracy evidence."
          eyebrow={isEnvironmentalRoute ? "Environmental Specialist · Field validation" : "Researcher · Field validation"}
          title="Validation Sessions"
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
            Loading validation sessions from Laravel…
          </LoadingState>
        ) : null}

        {!loading ? (
          <section className="grid min-w-0 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {scopes?.sessions.map((session) => (
              <article
                className={[
                  "flex min-w-0 flex-col justify-between gap-5",
                  "overflow-hidden rounded-2xl border border-slate-200",
                  "bg-white p-5 shadow-sm transition",
                  "hover:border-emerald-200 hover:shadow-md",
                ].join(" ")}
                key={session.validation_session_id}
              >
                <div className="min-w-0">
                  <header className="mb-4 flex min-w-0 items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <span
                      className="min-w-0 flex-1 truncate text-xs font-semibold uppercase tracking-[0.12em] text-slate-500"
                      title={session.site_name}
                    >
                      {session.site_name}
                    </span>

                    <div className="shrink-0">
                      <StatusBadge
                        status={session.status}
                      />
                    </div>
                  </header>

                  <h2
                    className="max-w-full break-words text-base font-semibold leading-6 text-slate-950 [overflow-wrap:anywhere]"
                    title={session.session_name}
                  >
                    {session.session_name}
                  </h2>

                  <p className="mt-1 max-w-full break-words text-xs leading-5 text-slate-500 [overflow-wrap:anywhere]">
                    {session.mission_code} ·{" "}
                    {session.flight_code ??
                      "All mission flights"}
                  </p>

                  <dl className="mt-5 grid min-w-0 grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
                    <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5">
                      <dt className="text-slate-500">
                        Ground truth
                      </dt>

                      <dd className="mt-1 text-sm font-semibold text-slate-900">
                        {session.ground_truth_count ?? "—"}
                      </dd>
                    </div>

                    <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5">
                      <dt className="text-slate-500">
                        Matches
                      </dt>

                      <dd className="mt-1 text-sm font-semibold text-slate-900">
                        {session.match_count ?? "—"}
                      </dd>
                    </div>

                    <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5">
                      <dt className="text-slate-500">
                        Method
                      </dt>

                      <dd className="mt-1 break-words font-semibold capitalize leading-5 text-slate-800 [overflow-wrap:anywhere]">
                        {session.validation_method.replaceAll(
                          "_",
                          " ",
                        )}
                      </dd>
                    </div>

                    <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5">
                      <dt className="text-slate-500">
                        Assigned
                      </dt>

                      <dd
                        className="mt-1 truncate font-semibold text-slate-800"
                        title={
                          session.assigned_name ||
                          "Unassigned"
                        }
                      >
                        {session.assigned_name ||
                          "Unassigned"}
                      </dd>
                    </div>
                  </dl>
                </div>

                <Link
                  className={[
                    "flex min-w-0 items-center justify-between gap-3",
                    "border-t border-slate-100 pt-4",
                    "text-sm font-semibold text-emerald-700 transition",
                    "hover:text-emerald-800",
                    "focus:outline-none focus-visible:ring-4",
                    "focus-visible:ring-emerald-100",
                  ].join(" ")}
                  to={`${basePath}/${session.validation_session_id}`}
                >
                  <span className="min-w-0 truncate">
                    Open validation workspace
                  </span>

                  <ArrowRight
                    aria-hidden="true"
                    className="shrink-0"
                    size={15}
                  />
                </Link>
              </article>
            ))}

            {!scopes?.sessions.length ? (
              <section className="col-span-full overflow-hidden rounded-2xl border border-dashed border-slate-300 bg-white shadow-sm">
                <EmptyState
                  action={
                    <Link
                      className={[
                        "inline-flex min-h-10 items-center justify-center",
                        "rounded-xl bg-emerald-700 px-4 py-2",
                        "text-sm font-semibold text-white transition",
                        "hover:bg-emerald-800",
                        "focus:outline-none focus:ring-4 focus:ring-emerald-100",
                      ].join(" ")}
                      to={`${basePath}/new`}
                    >
                      Create first session
                    </Link>
                  }
                  description="Create one from a mission or directly from a confidence flag."
                  icon={
                    <ClipboardCheck
                      aria-hidden="true"
                      size={24}
                    />
                  }
                  title="No validation sessions yet"
                />
              </section>
            ) : null}
          </section>
        ) : null}
      </div>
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

  return (
    <div className="min-h-screen bg-slate-50/70">
      <div className="mx-auto max-w-5xl space-y-7 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <PageHeader
          description="Select one site-backed mission, an optional flight and plot, a method, assignee, and field date."
          eyebrow="Researcher · Validation planning"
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
          <section className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <ResearcherValidationSessionForm
              scopes={scopes}
            />
          </section>
        ) : null}
      </div>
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
            correctionPoint[0]
              ? {
                  type: "Point",
                  coordinates:
                    correctionPoint[0],
                }
              : undefined,

          notes:
            matchNotes ||
            `${decision.replaceAll(
              "_",
              " ",
            )} recorded in the Researcher validation workspace.`,

          validation_evidence: {
            method:
              workspace?.context
                .validation_method,
            source:
              "researcher_validation_workspace",
            age_limitations: ageNotes,
          },
        },
      );

      await load();
    } catch (failure: unknown) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Validation decision could not be saved.",
      );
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
      className="min-h-screen bg-slate-50/70"
      data-testid="validation-workspace"
    >
      <div className="mx-auto max-w-[1600px] space-y-7 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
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

                            <div className="shrink-0">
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
                              item.species ??
                              "Unknown species"
                            } · ${pct(
                              item.detection_confidence,
                            )}`}
                          >
                            {item.species ??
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
                            · approximately{" "}
                            {measured(
                              item.estimated_age_years,
                              "years",
                            )}
                          </p>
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
                    <textarea
                      className={textAreaClassName}
                      id="gt-notes"
                      rows={4}
                      value={notes}
                      onChange={(event) =>
                        setNotes(
                          event.target.value,
                        )
                      }
                    />
                  </FormField>

                  <FormField
                    htmlFor="gt-age-notes"
                    label="Age limitations"
                  >
                    <textarea
                      className={textAreaClassName}
                      id="gt-age-notes"
                      placeholder="Method assumptions and uncertainty."
                      rows={4}
                      value={ageNotes}
                      onChange={(event) =>
                        setAgeNotes(
                          event.target.value,
                        )
                      }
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
                            observation.species ??
                            "Unknown"
                          } · ${pct(
                            observation.detection_confidence,
                          )}`}
                        >
                          {observation.species ??
                            "Unknown"}{" "}
                          ·{" "}
                          {pct(
                            observation.detection_confidence,
                          )}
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
                        onChange={
                          setCorrectionPoint
                        }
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
                              </span>
                            </td>

                            <td className="whitespace-nowrap px-5 py-4">
                              <StatusBadge
                                status={
                                  match.decision
                                }
                              />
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

                            <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                              {match.tree_observation_id
                                ? "Original evidence retained"
                                : "No AI record"}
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
