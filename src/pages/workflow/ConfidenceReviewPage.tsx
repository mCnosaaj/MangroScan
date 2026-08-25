import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileImage,
  Flag,
  MapPinned,
  RefreshCw,
  UserRoundCheck,
  XCircle,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  Link,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { TablePagination } from "../../components/common/TablePagination";
import {
  SpatialWorkspaceMap,
  type SpatialLayer,
} from "../../components/maps/SpatialWorkspaceMap";
import { ResearcherValidationSessionForm } from "../../components/validation/ResearcherValidationSessionForm";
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

const confidence = (value: number | null) =>
  value == null
    ? "Not scored"
    : `${(value * 100).toFixed(1)}%`;

const pretty = (value: unknown) => {
  if (value == null || value === "") {
    return "Not available";
  }

  if (typeof value === "object") {
    return JSON.stringify(value, null, 2);
  }

  return String(value);
};

const positive = (
  value: string | null,
  fallback: number,
) => {
  const number = Number(value);

  return Number.isFinite(number) && number > 0
    ? number
    : fallback;
};

function severityClasses(severity: string) {
  switch (severity) {
    case "critical":
      return "border-red-200 bg-red-50 text-red-700";
    case "high":
      return "border-amber-200 bg-amber-50 text-amber-700";
    case "moderate":
      return "border-sky-200 bg-sky-50 text-sky-700";
    default:
      return "border-slate-200 bg-slate-100 text-slate-600";
  }
}

function SummaryCard({
  label,
  value,
  description,
  tone = "neutral",
}: {
  label: string;
  value: number;
  description: string;
  tone?: "neutral" | "critical" | "warning" | "info";
}) {
  const toneClasses = {
    neutral:
      "border-emerald-200/80 bg-emerald-50/70 text-emerald-800",
    critical:
      "border-red-200/80 bg-red-50/70 text-red-800",
    warning:
      "border-amber-200/80 bg-amber-50/70 text-amber-800",
    info:
      "border-sky-200/80 bg-sky-50/70 text-sky-800",
  };

  return (
    <article
      className={[
        "relative overflow-hidden rounded-2xl border p-4 shadow-sm sm:p-5",
        toneClasses[tone],
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-white/40 blur-2xl"
      />

      <div className="relative">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] opacity-80">
          {label}
        </p>

        <strong className="mt-2 block text-3xl font-semibold tracking-tight text-slate-950">
          {value}
        </strong>

        <p className="mt-1 text-sm leading-5 text-slate-600">
          {description}
        </p>
      </div>
    </article>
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
    <div className="flex min-h-52 flex-col items-center justify-center px-5 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
        {icon}
      </div>

      <strong className="mt-4 text-base font-semibold text-slate-950">
        {title}
      </strong>

      <p className="mt-1 max-w-md text-sm leading-6 text-slate-600">
        {description}
      </p>

      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

function FilterField({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-2 block text-sm font-semibold text-slate-800">
        {label}

        {required ? (
          <span className="ml-1 text-red-600">*</span>
        ) : null}
      </span>

      {children}
    </label>
  );
}

const selectClassName = [
  "h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5",
  "text-sm text-slate-900 outline-none transition",
  "hover:border-slate-400",
  "focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100",
  "disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500",
].join(" ");

export function ConfidenceReviewPage() {
  const navigate = useNavigate();

  const [params, setParams] = useSearchParams();
  const [scopes, setScopes] =
    useState<ValidationScopes | null>(null);

  const [queue, setQueue] =
    useState<ConfidenceQueue | null>(null);

  const [selectedId, setSelectedId] = useState("");
  const [note, setNote] = useState("");
  const [assignee, setAssignee] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [creatingSession, setCreatingSession] =
    useState(false);

  const missionId = params.get("mission") ?? "";
  const flightId = params.get("flight") ?? "";
  const resultType = params.get("type") ?? "";
  const status = params.get("status") ?? "";
  const severity = params.get("severity") ?? "";

  const page = positive(params.get("page"), 1);
  const pageSize = positive(
    params.get("pageSize"),
    25,
  );

  const mission = scopes?.missions.find(
    (item) => item.mission_id === missionId,
  );

  const updateParams = (
    changes: Record<string, string | null>,
  ) => {
    const next = new URLSearchParams(params);

    Object.entries(changes).forEach(
      ([key, value]) => {
        if (value) {
          next.set(key, value);
        } else {
          next.delete(key);
        }
      },
    );

    if (
      !Object.prototype.hasOwnProperty.call(
        changes,
        "page",
      )
    ) {
      next.delete("page");
    }

    setParams(next);
  };

  const loadScopes = useCallback(async () => {
    try {
      setScopes(
        await validationWorkflowService.scopes(),
      );
    } catch (failure: unknown) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Validation scopes are unavailable.",
      );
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
      const payload =
        await validationWorkflowService.confidenceQueue(
          {
            missionId,
            flightId: flightId || undefined,
            resultType: resultType || undefined,
            status: status || undefined,
            severity: severity || undefined,
            page,
            pageSize,
          },
        );

      setQueue(payload);

      setSelectedId((current) =>
        payload.records.some(
          (record) =>
            record.result_id === current,
        )
          ? current
          : payload.records[0]?.result_id ?? "",
      );
    } catch (failure: unknown) {
      setError(
        failure instanceof Error
          ? failure.message
          : "The confidence queue could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, [
    flightId,
    missionId,
    page,
    pageSize,
    resultType,
    severity,
    status,
  ]);

  useEffect(() => {
    void loadScopes();
  }, [loadScopes]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const selected =
    queue?.records.find(
      (record) =>
        record.result_id === selectedId,
    ) ?? null;

  useEffect(() => {
    setNote(
      selected?.review_note ??
        selected?.reason ??
        "",
    );

    setAssignee(selected?.assigned_to ?? "");
  }, [selected]);

  const layers = useMemo<SpatialLayer[]>(
    () =>
      queue
        ? [
            {
              id: "tree",
              label:
                "Low-confidence result locations",
              features: queue.map.features,
            },
          ]
        : [],
    [queue],
  );

  const saveAction = async (
    nextStatus: ConfidenceStatus,
    extras: Record<string, unknown> = {},
  ) => {
    if (!selected) return;

    setSaving(true);
    setError("");

    try {
      await validationWorkflowService.saveConfidenceFlag(
        {
          mission_id: selected.mission_id,
          flight_session_id:
            selected.flight_session_id,
          tree_observation_id:
            selected.tree_observation_id,
          source_result_id: selected.result_id,
          result_type: selected.result_type,
          status: nextStatus,
          review_note: note,
          assigned_to: assignee || null,

          reason:
            nextStatus ===
            "awaiting_field_validation"
              ? note || "Field verification required."
              : undefined,

          dismissed_reason:
            nextStatus === "dismissed"
              ? note
              : undefined,

          resolution_notes:
            nextStatus === "resolved"
              ? note || "Reviewed and accepted."
              : undefined,

          ...extras,
        },
      );

      await loadQueue();
    } catch (failure: unknown) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Review action could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-full bg-slate-50/70">
      <div className="mx-auto max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <PageHeader
          description="Triage low-confidence detection, species, height, age, and count results without changing model confidence scores or original predictions."
          eyebrow="Researcher · Confidence review"
          title="Mission-Aware Confidence Review"
        />

        {error ? (
          <section
            aria-live="assertive"
            className="flex flex-col gap-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-4 sm:flex-row sm:items-start sm:justify-between"
            role="alert"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-red-600"
                size={20}
              />

              <div>
                <strong className="text-sm font-semibold text-red-900">
                  Confidence workflow needs attention
                </strong>

                <p className="mt-1 text-sm leading-6 text-red-700">
                  {error}
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <Button
                icon={<RefreshCw size={15} />}
                onClick={() => void loadQueue()}
                variant="outline"
              >
                Retry
              </Button>
            </div>
          </section>
        ) : null}

        <section
          aria-label="Confidence review filters"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
              Review scope
            </p>

            <h2 className="mt-1 text-lg font-semibold text-slate-950">
              Choose mission evidence
            </h2>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              Narrow the review queue using mission,
              flight, result type, severity, and status.
            </p>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 2xl:grid-cols-5">
            <FilterField label="Mission" required>
              <select
                aria-label="Confidence mission"
                className={selectClassName}
                value={missionId}
                onChange={(event) =>
                  updateParams({
                    mission: event.target.value,
                    flight: null,
                  })
                }
              >
                <option value="">
                  Select mission
                </option>

                {scopes?.missions.map((item) => (
                  <option
                    key={item.mission_id}
                    value={item.mission_id}
                  >
                    {item.mission_code} ·{" "}
                    {item.mission_title}
                  </option>
                ))}
              </select>
            </FilterField>

            <FilterField label="Flight">
              <select
                aria-label="Confidence flight"
                className={selectClassName}
                disabled={!mission}
                value={flightId}
                onChange={(event) =>
                  updateParams({
                    flight: event.target.value,
                  })
                }
              >
                <option value="">
                  All mission flights
                </option>

                {mission?.flights.map((item) => (
                  <option
                    key={item.flight_session_id}
                    value={item.flight_session_id}
                  >
                    {item.flight_code}
                  </option>
                ))}
              </select>
            </FilterField>

            <FilterField label="Result type">
              <select
                aria-label="Confidence result type"
                className={selectClassName}
                value={resultType}
                onChange={(event) =>
                  updateParams({
                    type: event.target.value,
                  })
                }
              >
                <option value="">
                  All result families
                </option>

                {Object.entries(RESULT_LABELS).map(
                  ([value, label]) => (
                    <option
                      key={value}
                      value={value}
                    >
                      {label}
                    </option>
                  ),
                )}
              </select>
            </FilterField>

            <FilterField label="Severity">
              <select
                aria-label="Confidence severity"
                className={selectClassName}
                value={severity}
                onChange={(event) =>
                  updateParams({
                    severity: event.target.value,
                  })
                }
              >
                <option value="">
                  All severities
                </option>
                <option value="critical">
                  Critical
                </option>
                <option value="high">High</option>
                <option value="moderate">
                  Moderate
                </option>
              </select>
            </FilterField>

            <FilterField label="Review status">
              <select
                aria-label="Confidence status"
                className={selectClassName}
                value={status}
                onChange={(event) =>
                  updateParams({
                    status: event.target.value,
                  })
                }
              >
                <option value="">
                  All statuses
                </option>

                {[
                  "open",
                  "assigned",
                  "in_review",
                  "awaiting_field_validation",
                  "resolved",
                  "dismissed",
                ].map((item) => (
                  <option key={item} value={item}>
                    {item.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </FilterField>
          </div>
        </section>

        {!missionId ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertTriangle
                  aria-hidden="true"
                  size={21}
                />
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
                  Mission required
                </p>

                <h2 className="mt-1 text-lg font-semibold text-slate-950">
                  Select a mission to review
                </h2>

                <p className="mt-1 text-sm leading-6 text-slate-600">
                  The queue never combines unrelated
                  organizations or missions.
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {scopes?.missions.map((item) => (
                <article
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
                  key={item.mission_id}
                >
                  <header className="flex items-start justify-between gap-3">
                    <span className="text-sm font-medium text-slate-600">
                      {item.site_name}
                    </span>

                    <StatusBadge
                      status={item.mission_status}
                    />
                  </header>

                  <h3 className="mt-4 text-base font-semibold text-slate-950">
                    {item.mission_title}
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    {item.mission_code} ·{" "}
                    {item.flights.length} flights
                  </p>

                  <div className="mt-5">
                    <Button
                      onClick={() =>
                        updateParams({
                          mission: item.mission_id,
                        })
                      }
                    >
                      Review mission
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {missionId && loading ? (
          <div
            className="space-y-4"
            role="status"
          >
            <span className="sr-only">
              Loading confidence evidence from
              the MangroScan API
            </span>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map(
                (_, index) => (
                  <div
                    className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white"
                    key={index}
                  />
                ),
              )}
            </div>

            <div className="grid gap-6 xl:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
              <div className="h-[520px] animate-pulse rounded-2xl border border-slate-200 bg-white" />
              <div className="space-y-6">
                <div className="h-[440px] animate-pulse rounded-2xl border border-slate-200 bg-white" />
                <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
              </div>
            </div>
          </div>
        ) : null}

        {queue && !loading ? (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard
                description="Below 80% or explicitly flagged"
                label="Review candidates"
                value={queue.summary.total}
              />

              <SummaryCard
                description="Below 50% or unscored"
                label="Critical"
                tone="critical"
                value={queue.summary.critical}
              />

              <SummaryCard
                description="Confidence between 50–64.9%"
                label="High priority"
                tone="warning"
                value={queue.summary.high}
              />

              <SummaryCard
                description="Linked to field validation work"
                label="Awaiting field work"
                tone="info"
                value={
                  queue.summary
                    .awaiting_field_validation
                }
              />
            </section>

            {queue.groups.length ? (
              <section
                aria-label="Queue groups"
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="border-b border-slate-200 px-5 py-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                    Queue groups
                  </p>

                  <p className="mt-1 text-sm text-slate-600">
                    Select a group to apply its result,
                    severity, and review filters.
                  </p>
                </div>

                <div className="flex gap-3 overflow-x-auto px-5 py-4">
                  {queue.groups.map((group) => (
                    <button
                      className={[
                        "min-w-[190px] shrink-0 rounded-xl border p-3 text-left",
                        "transition hover:border-emerald-300 hover:bg-emerald-50/50",
                        "focus:outline-none focus:ring-4 focus:ring-emerald-100",
                        "border-slate-200 bg-slate-50",
                      ].join(" ")}
                      key={`${group.result_type}-${group.severity}-${group.review_status}`}
                      onClick={() =>
                        updateParams({
                          type: group.result_type,
                          severity: group.severity,
                          status:
                            group.review_status,
                        })
                      }
                      type="button"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-sm font-semibold text-slate-800">
                          {
                            RESULT_LABELS[
                              group.result_type
                            ]
                          }
                        </span>

                        <strong className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 ring-1 ring-slate-200">
                          {group.count}
                        </strong>
                      </div>

                      <small className="mt-2 block text-xs capitalize leading-5 text-slate-500">
                        {group.severity} ·{" "}
                        {group.review_status.replaceAll(
                          "_",
                          " ",
                        )}
                      </small>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            {/*
             * Two-column master-detail layout:
             *
             * Left: compact queue
             * Right: map and full-width inspector
             *
             * This replaces the cramped queue + map +
             * inspector three-column layout.
             */}
            <section className="grid items-start gap-6 xl:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
              <aside className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:sticky xl:top-24">
                <header className="border-b border-slate-200 px-4 py-4 sm:px-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                    Grouped queue
                  </p>

                  <h2 className="mt-1 text-base font-semibold text-slate-950">
                    {queue.context.mission_code} results
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    {queue.total_count} total candidates
                  </p>
                </header>

                <div
                  className="max-h-[620px] overflow-y-auto p-2"
                  data-testid="confidence-result-list"
                >
                  {queue.records.map((record) => {
                    const active =
                      selectedId === record.result_id;

                    return (
                      <button
                        aria-current={
                          active ? "true" : undefined
                        }
                        aria-pressed={active}
                        className={[
                          "mb-2 block w-full rounded-xl border p-3 text-left transition",
                          "focus:outline-none focus:ring-4 focus:ring-emerald-100",
                          active
                            ? "border-emerald-300 bg-emerald-50 shadow-sm"
                            : "border-transparent bg-white hover:border-slate-200 hover:bg-slate-50",
                        ].join(" ")}
                        data-result-id={
                          record.result_id
                        }
                        key={record.result_id}
                        onClick={() =>
                          setSelectedId(
                            record.result_id,
                          )
                        }
                        type="button"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span
                            className={[
                              "inline-flex rounded-full border px-2 py-0.5",
                              "text-[11px] font-semibold capitalize",
                              severityClasses(
                                record.severity,
                              ),
                            ].join(" ")}
                          >
                            {record.severity}
                          </span>

                          <strong className="text-sm font-semibold text-slate-950">
                            {confidence(
                              record.confidence,
                            )}
                          </strong>
                        </div>

                        <strong className="mt-2 block truncate text-sm font-semibold text-slate-900">
                          {record.tree_code ??
                            RESULT_LABELS[
                              record.result_type
                            ]}
                        </strong>

                        <small className="mt-1 block truncate text-xs leading-5 text-slate-500">
                          {
                            RESULT_LABELS[
                              record.result_type
                            ]
                          }{" "}
                          ·{" "}
                          {record.flight_code ??
                            "Mission summary"}
                        </small>

                        <div className="mt-3">
                          <StatusBadge
                            status={
                              record.review_status
                            }
                          />
                        </div>
                      </button>
                    );
                  })}

                  {!queue.records.length ? (
                    <EmptyState
                      description="Change the queue filters or select another flight."
                      icon={
                        <CheckCircle2
                          aria-hidden="true"
                          size={22}
                        />
                      }
                      title="No results match these filters"
                    />
                  ) : null}
                </div>

                <div className="border-t border-slate-200 px-3 py-3">
                  <TablePagination
                    page={page}
                    pageSize={pageSize}
                    total={queue.total_count}
                    onPageChange={(next) =>
                      updateParams({
                        page: String(next),
                      })
                    }
                    onPageSizeChange={(next) =>
                      updateParams({
                        pageSize: String(next),
                        page: null,
                      })
                    }
                  />
                </div>
              </aside>

              <div className="min-w-0 space-y-6">
                <section className="relative z-0 isolate overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                        Spatial triage
                      </p>

                      <h2 className="mt-1 text-base font-semibold text-slate-950">
                        Result locations
                      </h2>

                      <p className="mt-1 text-sm text-slate-500">
                        Select a map feature to open its
                        confidence evidence.
                      </p>
                    </div>

                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                      <MapPinned
                        aria-hidden="true"
                        size={20}
                      />
                    </div>
                  </header>

                  <div className="relative z-0 overflow-hidden">
                    <SpatialWorkspaceMap
                      height={430}
                      layers={layers}
                      onFeatureClick={(feature) =>
                        setSelectedId(
                          String(
                            feature.properties
                              ?.result_id ?? "",
                          ),
                        )
                      }
                    />
                  </div>
                </section>

                <section
                  className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                  data-testid="confidence-inspector"
                >
                  {selected ? (
                    <ConfidenceInspector
                      assignee={assignee}
                      note={note}
                      record={selected}
                      saving={saving}
                      scopes={scopes}
                      onAction={saveAction}
                      onAssignee={setAssignee}
                      onNote={setNote}
                      onStartValidation={() =>
                        setCreatingSession(true)
                      }
                    />
                  ) : (
                    <EmptyState
                      description="Its source, model provenance, AI output, and related validation records will appear here."
                      icon={
                        <Flag
                          aria-hidden="true"
                          size={22}
                        />
                      }
                      title="Select a review candidate"
                    />
                  )}
                </section>
              </div>
            </section>
          </>
        ) : null}

        <Modal
          description="Create mission-scoped field work directly from the selected confidence flag."
          onClose={() =>
            setCreatingSession(false)
          }
          open={
            creatingSession &&
            Boolean(selected && scopes)
          }
          size="lg"
          title="Start Field Validation"
        >
          {selected && scopes ? (
            <ResearcherValidationSessionForm
              compact
              defaultFlightId={
                selected.flight_session_id ?? ""
              }
              defaultMissionId={
                selected.mission_id
              }
              flagId={
                selected.flag_id ?? undefined
              }
              onCreated={(sessionId) =>
                navigate(
                  `/research/validation/${sessionId}`,
                )
              }
              scopes={scopes}
            />
          ) : null}
        </Modal>
      </div>
    </div>
  );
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
  onAction: (
    status: ConfidenceStatus,
  ) => Promise<void>;
  onStartValidation: () => void;
}) {
  return (
    <>
      <header className="border-b border-slate-200 bg-gradient-to-br from-white via-slate-50 to-emerald-50/60 px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <span
              className={[
                "inline-flex rounded-full border px-2.5 py-1",
                "text-xs font-semibold capitalize",
                severityClasses(record.severity),
              ].join(" ")}
            >
              {record.severity}
            </span>

            <h2 className="mt-3 text-xl font-semibold tracking-tight text-slate-950">
              {record.tree_code ??
                RESULT_LABELS[record.result_type]}
            </h2>

            <p className="mt-1 text-sm text-slate-600">
              {record.mission_code} ·{" "}
              {record.flight_code ?? "Mission-wide"}
            </p>
          </div>

          <div className="shrink-0 rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-left sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Model confidence
            </p>

            <strong className="mt-1 block text-2xl font-semibold text-slate-950">
              {confidence(record.confidence)}
            </strong>
          </div>
        </div>
      </header>

      <div className="space-y-6 p-5 sm:p-6">
        <section className="flex items-start gap-4 rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
            <FileImage
              aria-hidden="true"
              size={20}
            />
          </div>

          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-sky-700">
              Source image
            </p>

            <strong className="mt-1 block truncate text-sm font-semibold text-slate-950">
              {record.source_file_name ??
                "No source media linked"}
            </strong>

            <p className="mt-1 break-all text-xs leading-5 text-slate-600">
              {record.source_storage_path ??
                "Complete media ingestion to expose the source image."}
            </p>
          </div>
        </section>

        <section>
          <div className="mb-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
              Model provenance
            </p>

            <h3 className="mt-1 text-base font-semibold text-slate-950">
              Processing and result metadata
            </h3>
          </div>

          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <ProvenanceItem
              label="Result family"
              value={
                RESULT_LABELS[record.result_type]
              }
            />

            <ProvenanceItem
              label="Model"
              value={
                record.model_name ?? "Not linked"
              }
            />

            <ProvenanceItem
              label="Model version"
              value={
                record.version_label ?? "Not linked"
              }
            />

            <ProvenanceItem
              label="Model run"
              monospace
              value={
                record.model_run_id ?? "Not linked"
              }
            />

            <ProvenanceItem
              label="Processing job"
              monospace
              value={
                record.processing_job_id ??
                "Not linked"
              }
            />

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Current status
              </dt>

              <dd className="mt-2">
                <StatusBadge
                  status={record.review_status}
                />
              </dd>
            </div>
          </dl>
        </section>

        <section className="grid gap-3 xl:grid-cols-2">
          <EvidenceDetails
            defaultOpen
            label="AI output"
            value={record.ai_output}
          />

          <EvidenceDetails
            label="Alternative and related outputs"
            value={record.related_outputs}
          />

          <div className="xl:col-span-2">
            <EvidenceDetails
              label="Geometry evidence"
              value={{
                bounding_box: record.bounding_box,
                crown_geometry:
                  record.crown_geometry,
                location: record.location,
              }}
            />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
              Review decision
            </p>

            <h3 className="mt-1 text-base font-semibold text-slate-950">
              Add review evidence
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              Notes and assignments do not modify
              the original model prediction.
            </p>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-800">
                Review note or dismissal reason
              </span>

              <textarea
                className={[
                  "min-h-32 w-full resize-y rounded-xl border border-slate-300",
                  "bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition",
                  "placeholder:text-slate-400 hover:border-slate-400",
                  "focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100",
                ].join(" ")}
                placeholder="Explain the scientific or workflow decision."
                rows={5}
                value={note}
                onChange={(event) =>
                  onNote(event.target.value)
                }
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-800">
                Assign to Environmental Specialist
                or Researcher
              </span>

              <select
                className={[
                  selectClassName,
                  "min-h-11",
                ].join(" ")}
                value={assignee}
                onChange={(event) =>
                  onAssignee(event.target.value)
                }
              >
                <option value="">
                  Unassigned
                </option>

                {scopes?.assignees.map(
                  (person) => (
                    <option
                      key={person.user_id}
                      value={person.user_id}
                    >
                      {person.full_name ||
                        person.email}{" "}
                      ·{" "}
                      {person.role_code.replaceAll(
                        "_",
                        " ",
                      )}
                    </option>
                  ),
                )}
              </select>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                Assignment and status changes are
                stored as review workflow evidence.
              </p>
            </label>
          </div>
        </section>

        <section>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
            Review actions
          </p>

          <div className="flex flex-wrap gap-2">
            <Button
              disabled={saving}
              icon={<CheckCircle2 size={15} />}
              onClick={() =>
                void onAction("resolved")
              }
            >
              Mark reviewed
            </Button>

            <Button
              disabled={saving}
              icon={<Flag size={15} />}
              onClick={() =>
                void onAction(
                  "awaiting_field_validation",
                )
              }
              variant="outline"
            >
              Flag for validation
            </Button>

            <Button
              disabled={
                saving || !note.trim()
              }
              onClick={() =>
                void onAction("in_review")
              }
              variant="outline"
            >
              Save note
            </Button>

            <Button
              disabled={saving || !assignee}
              icon={
                <UserRoundCheck size={15} />
              }
              onClick={() =>
                void onAction("assigned")
              }
              variant="outline"
            >
              Assign
            </Button>

            <Button
              disabled={saving}
              icon={
                <ClipboardCheck size={15} />
              }
              onClick={onStartValidation}
              variant="outline"
            >
              Start validation
            </Button>

            <Button
              disabled={
                saving || !note.trim()
              }
              icon={<XCircle size={15} />}
              onClick={() =>
                void onAction("dismissed")
              }
              variant="danger"
            >
              Dismiss with reason
            </Button>

            {record.tree_observation_id ? (
              <Link
                className={[
                  "inline-flex h-10 items-center justify-center rounded-xl",
                  "px-4 text-sm font-semibold text-slate-600 transition",
                  "hover:bg-slate-100 hover:text-slate-900",
                  "focus:outline-none focus:ring-4 focus:ring-emerald-100",
                ].join(" ")}
                to={`/results/trees/${record.tree_observation_id}?tab=validation`}
              >
                Open tree detail
              </Link>
            ) : null}
          </div>
        </section>

        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800">
          <strong>Immutable evidence:</strong>{" "}
          confidence and original model outputs cannot
          be edited here. Corrections are recorded in
          validation evidence.
        </p>
      </div>
    </>
  );
}

function ProvenanceItem({
  label,
  value,
  monospace = false,
}: {
  label: string;
  value: ReactNode;
  monospace?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </dt>

      <dd
        className={[
          "mt-1 break-words text-sm font-semibold text-slate-900",
          monospace ? "font-mono text-xs" : "",
        ].join(" ")}
      >
        {value}
      </dd>
    </div>
  );
}

function EvidenceDetails({
  label,
  value,
  defaultOpen = false,
}: {
  label: string;
  value: unknown;
  defaultOpen?: boolean;
}) {
  return (
    <details
      className="group overflow-hidden rounded-xl border border-slate-200 bg-white"
      open={defaultOpen}
    >
      <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50">
        <span className="flex items-center justify-between gap-3">
          {label}

          <span
            aria-hidden="true"
            className="text-xs text-slate-400 transition group-open:rotate-180"
          >
            ▼
          </span>
        </span>
      </summary>

      <pre className="max-h-80 overflow-auto border-t border-slate-200 bg-slate-950 p-4 text-xs leading-6 text-slate-100">
        {pretty(value)}
      </pre>
    </details>
  );
}
