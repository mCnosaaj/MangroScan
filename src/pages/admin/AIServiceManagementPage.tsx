import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock3,
  Cpu,
  KeyRound,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";

import {
  AppCheckbox,
  AppFormField,
  AppInput,
  AppSelect,
} from "../../components/common/AppForm";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useAuth } from "../../context/AuthContext";
import { hasPermission } from "../../lib/authz";
import {
  aiServiceRepository,
  type RegisterAiServiceInput,
} from "../../services/aiServiceRepository";
import type {
  AiEnvironment,
  AiModelMetadata,
  AiServiceConnection,
  AiServiceOverview,
} from "../../services/fastApiTypes";
import { formatDateTime } from "../../utils/date";

type ServiceAction = "test" | "sync" | "toggle";

const initialRegistration: RegisterAiServiceInput = {
  serviceName: "MangroScan FastAPI",
  baseUrl: "http://localhost:8000",
  apiKey: "",
  environment: "development",
  enabled: true,
};

const formFieldClassName = `
  space-y-2
  [&_label]:block
  [&_label]:text-sm
  [&_label]:font-semibold
  [&_label]:text-slate-800
  [&_small]:block
  [&_small]:text-xs
  [&_small]:leading-5
  [&_small]:text-slate-500

  [&_input]:h-11
  [&_input]:w-full
  [&_input]:rounded-xl
  [&_input]:border
  [&_input]:border-slate-300
  [&_input]:bg-white
  [&_input]:px-3.5
  [&_input]:text-sm
  [&_input]:text-slate-950
  [&_input]:outline-none
  [&_input]:transition
  [&_input]:placeholder:text-slate-400
  [&_input:hover]:border-slate-400
  [&_input:focus]:border-emerald-600
  [&_input:focus]:ring-4
  [&_input:focus]:ring-emerald-100
  [&_input:disabled]:cursor-not-allowed
  [&_input:disabled]:bg-slate-100
  [&_input:disabled]:text-slate-500

  [&_select]:h-11
  [&_select]:w-full
  [&_select]:rounded-xl
  [&_select]:border
  [&_select]:border-slate-300
  [&_select]:bg-white
  [&_select]:px-3.5
  [&_select]:text-sm
  [&_select]:text-slate-950
  [&_select]:outline-none
  [&_select]:transition
  [&_select:hover]:border-slate-400
  [&_select:focus]:border-emerald-600
  [&_select:focus]:ring-4
  [&_select:focus]:ring-emerald-100
  [&_select:disabled]:cursor-not-allowed
  [&_select:disabled]:bg-slate-100
  [&_select:disabled]:text-slate-500
`;

function modelFor(
  models: AiModelMetadata[],
  serviceId: string,
  type: AiModelMetadata["task_type"],
) {
  return models.find(
    (model) =>
      model.service_id === serviceId &&
      model.task_type === type,
  );
}

function formatUptime(seconds: number | null | undefined) {
  if (seconds == null) return "Unavailable";

  if (seconds < 60) {
    return `${Math.round(seconds)} sec`;
  }

  if (seconds < 3_600) {
    return `${Math.round(seconds / 60)} min`;
  }

  if (seconds < 86_400) {
    return `${Math.round(seconds / 3_600)} hr`;
  }

  return `${Math.round(seconds / 86_400)} days`;
}

function MetadataItem({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-3">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </dt>

      <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
        {value}
      </dd>
    </div>
  );
}

function ModelMetadata({
  label,
  description,
  model,
  variant,
}: {
  label: string;
  description: string;
  model?: AiModelMetadata;
  variant: "detector" | "classifier";
}) {
  const deployed = model?.ai_model_versions.find(
    (version) => version.status === "deployed",
  );

  const isDetector = variant === "detector";

  return (
    <article
      className={[
        "relative overflow-hidden rounded-2xl border p-5",
        isDetector
          ? "border-sky-200/80 bg-sky-50/60"
          : "border-violet-200/80 bg-violet-50/60",
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className={[
          "absolute -right-12 -top-12 h-32 w-32 rounded-full blur-2xl",
          isDetector
            ? "bg-sky-200/50"
            : "bg-violet-200/50",
        ].join(" ")}
      />

      <div className="relative">
        <header className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div
              className={[
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                isDetector
                  ? "bg-sky-100 text-sky-700"
                  : "bg-violet-100 text-violet-700",
              ].join(" ")}
            >
              {isDetector ? (
                <Cpu aria-hidden="true" size={20} />
              ) : (
                <Bot aria-hidden="true" size={20} />
              )}
            </div>

            <div className="min-w-0">
              <p
                className={[
                  "text-xs font-semibold uppercase tracking-[0.14em]",
                  isDetector
                    ? "text-sky-700"
                    : "text-violet-700",
                ].join(" ")}
              >
                {label}
              </p>

              <h3 className="mt-1 truncate text-base font-semibold text-slate-950">
                {model?.external_name ?? "Not discovered"}
              </h3>

              <p className="mt-1 text-sm leading-5 text-slate-600">
                {description}
              </p>
            </div>
          </div>

          <span
            className={[
              "inline-flex shrink-0 items-center rounded-full px-2.5 py-1",
              "text-xs font-semibold capitalize",
              model?.status === "active"
                ? "bg-emerald-100 text-emerald-700"
                : "bg-slate-200 text-slate-600",
            ].join(" ")}
          >
            {model?.status ?? "Unavailable"}
          </span>
        </header>

        <dl className="mt-5 grid grid-cols-2 gap-3">
          <MetadataItem
            label="Runtime"
            value={model?.runtime ?? "—"}
          />

          <MetadataItem
            label="Version"
            value={deployed?.version ?? "—"}
          />

          <MetadataItem
            label="Input size"
            value={
              model?.input_size?.length
                ? model.input_size.join(" × ")
                : "—"
            }
          />

          <MetadataItem
            label="Deployment"
            value={deployed ? "Deployed" : "Not deployed"}
          />
        </dl>

        <div className="mt-4 rounded-xl border border-white/80 bg-white/70 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Supported classes
          </p>

          <p className="mt-1 break-words text-sm leading-6 text-slate-700">
            {model?.supported_classes?.length
              ? `${model.supported_classes.length} classes: ${model.supported_classes.join(", ")}`
              : "No supported classes reported by the service."}
          </p>
        </div>
      </div>
    </article>
  );
}

function ServiceCard({
  service,
  models,
  canManage,
  busyAction,
  onAction,
  onRotate,
}: {
  service: AiServiceConnection;
  models: AiModelMetadata[];
  canManage: boolean;
  busyAction: string;
  onAction: (
    action: ServiceAction,
    service: AiServiceConnection,
  ) => void;
  onRotate: (service: AiServiceConnection) => void;
}) {
  const detector = modelFor(
    models,
    service.id,
    "tree_detector",
  );

  const classifier = modelFor(
    models,
    service.id,
    "species_classifier",
  );

  const actionIsBusy = (action: ServiceAction) =>
    busyAction === `${service.id}:${action}`;

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-200 bg-gradient-to-br from-white via-emerald-50/50 to-teal-50/70 p-5 sm:p-6">
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 shadow-sm">
              <Server aria-hidden="true" size={23} />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/80 px-2.5 py-1 text-xs font-semibold capitalize text-slate-600 ring-1 ring-slate-200">
                  {service.environment}
                </span>

                <span className="rounded-full bg-white/80 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                  {service.authenticationType}
                </span>
              </div>

              <h2 className="mt-3 text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
                {service.name}
              </h2>

              <p className="mt-1 break-all text-sm text-slate-600">
                {service.baseUrl}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-4 xl:items-end">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge
                status={
                  service.enabled
                    ? service.healthStatus
                    : "disabled"
                }
              />

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>
                  Version{" "}
                  <strong className="font-semibold text-slate-700">
                    {service.version ?? "unknown"}
                  </strong>
                </span>

                <span aria-hidden="true">•</span>

                <span>
                  Uptime{" "}
                  <strong className="font-semibold text-slate-700">
                    {formatUptime(service.uptimeSeconds)}
                  </strong>
                </span>
              </div>
            </div>

            {canManage ? (
              <div className="flex flex-wrap gap-2 xl:justify-end">
                <Button
                  icon={<Activity size={16} />}
                  loading={actionIsBusy("test")}
                  onClick={() => onAction("test", service)}
                  variant="outline"
                >
                  Test connection
                </Button>

                <Button
                  icon={<RefreshCw size={16} />}
                  loading={actionIsBusy("sync")}
                  onClick={() => onAction("sync", service)}
                  variant="outline"
                >
                  Synchronize
                </Button>

                <Button
                  icon={<KeyRound size={16} />}
                  onClick={() => onRotate(service)}
                  variant="ghost"
                >
                  Rotate key
                </Button>

                <Button
                  loading={actionIsBusy("toggle")}
                  onClick={() => onAction("toggle", service)}
                  variant={
                    service.enabled ? "danger" : "success"
                  }
                >
                  {service.enabled
                    ? "Disable service"
                    : "Enable service"}
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="space-y-6 p-5 sm:p-6">
        <section>
          <div className="mb-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
              Deployed models
            </p>

            <h3 className="mt-1 text-lg font-semibold text-slate-950">
              Models discovered from FastAPI
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              The detector and classifier are synchronized from
              the registered service metadata.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ModelMetadata
              description="Locates and counts trees in survey imagery and video frames."
              label="ONNX detector"
              model={detector}
              variant="detector"
            />

            <ModelMetadata
              description="Classifies isolated tree crops into supported mangrove species."
              label="PyTorch classifier"
              model={classifier}
              variant="classifier"
            />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                Discovered capabilities
              </p>

              <h3 className="mt-1 text-base font-semibold text-slate-950">
                Available FastAPI endpoints
              </h3>

              <p className="mt-1 text-sm leading-6 text-slate-600">
                Enabled capabilities can be used by authorized
                processing workflows.
              </p>
            </div>

            <div className="flex max-w-3xl flex-wrap gap-2">
              {service.capabilities.length ? (
                service.capabilities.map((capability) => (
                  <span
                    className={[
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5",
                      "text-xs font-semibold ring-1",
                      capability.enabled
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-slate-100 text-slate-500 ring-slate-200",
                    ].join(" ")}
                    key={capability.code}
                  >
                    {capability.enabled ? (
                      <CheckCircle2
                        aria-hidden="true"
                        size={14}
                      />
                    ) : (
                      <Bot aria-hidden="true" size={14} />
                    )}

                    {capability.code}
                  </span>
                ))
              ) : (
                <span className="text-sm text-slate-500">
                  No capabilities reported.
                </span>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-3 border-t border-slate-200 pt-4 text-sm text-slate-600 sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <Activity
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-slate-400"
                size={16}
              />

              <div>
                <p className="font-medium text-slate-700">
                  Last health check
                </p>

                <p className="mt-0.5">
                  {service.lastHealthCheckAt
                    ? formatDateTime(
                        service.lastHealthCheckAt,
                      )
                    : "Never"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <RefreshCw
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-slate-400"
                size={16}
              />

              <div>
                <p className="font-medium text-slate-700">
                  Last model synchronization
                </p>

                <p className="mt-0.5">
                  {service.lastModelSyncAt
                    ? formatDateTime(
                        service.lastModelSyncAt,
                      )
                    : "Never"}
                </p>
              </div>
            </div>
          </div>

          {service.lastHealthError ? (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-red-600"
                size={18}
              />

              <div>
                <p className="text-sm font-semibold text-red-800">
                  Latest health-check error
                </p>

                <p className="mt-1 break-words text-sm leading-6 text-red-700">
                  {service.lastHealthError}
                </p>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </section>
  );
}

function SummaryCard({
  eyebrow,
  title,
  description,
  icon,
  tone,
}: {
  eyebrow: string;
  title: string;
  description: ReactNode;
  icon: ReactNode;
  tone: "emerald" | "amber";
}) {
  const emerald = tone === "emerald";

  return (
    <article
      className={[
        "relative overflow-hidden rounded-2xl border p-5 shadow-sm",
        emerald
          ? "border-emerald-200/80 bg-emerald-50/70"
          : "border-amber-200/80 bg-amber-50/70",
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className={[
          "absolute -right-10 -top-10 h-28 w-28 rounded-full blur-2xl",
          emerald
            ? "bg-emerald-200/60"
            : "bg-amber-200/60",
        ].join(" ")}
      />

      <div className="relative flex items-start gap-4">
        <div
          className={[
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
            emerald
              ? "bg-emerald-100 text-emerald-700"
              : "bg-amber-100 text-amber-700",
          ].join(" ")}
        >
          {icon}
        </div>

        <div className="min-w-0">
          <p
            className={[
              "text-xs font-semibold uppercase tracking-[0.14em]",
              emerald
                ? "text-emerald-700"
                : "text-amber-700",
            ].join(" ")}
          >
            {eyebrow}
          </p>

          <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-950">
            {title}
          </h2>

          <div className="mt-2 text-sm leading-6 text-slate-600">
            {description}
          </div>
        </div>
      </div>
    </article>
  );
}

export function AIServiceManagementPage() {
  const { profile } = useAuth();

  const canManage = hasPermission(
    profile?.permissions ?? [],
    "ai_services.manage",
  );

  const [overview, setOverview] =
    useState<AiServiceOverview | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState("");
  const [registerOpen, setRegisterOpen] = useState(false);

  const [registration, setRegistration] =
    useState(initialRegistration);

  const [rotateService, setRotateService] =
    useState<AiServiceConnection | null>(null);

  const [replacementKey, setReplacementKey] =
    useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      setOverview(await aiServiceRepository.overview());
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "AI service overview is unavailable.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const jobSummary = useMemo(() => {
    const jobs = overview?.jobs ?? [];

    return {
      completed: jobs.filter(
        (job) => job.job_status === "completed",
      ).length,
      running: jobs.filter(
        (job) => job.job_status === "running",
      ).length,
      failed: jobs.filter(
        (job) => job.job_status === "failed",
      ).length,
    };
  }, [overview?.jobs]);

  const recentErrors = useMemo(
    () =>
      overview?.jobs
        .filter((job) => job.job_status === "failed")
        .slice(0, 5) ?? [],
    [overview?.jobs],
  );

  const runAction = async (
    action: ServiceAction,
    service: AiServiceConnection,
  ) => {
    setBusyAction(`${service.id}:${action}`);
    setError("");
    setNotice("");

    try {
      if (action === "test") {
        const result = await aiServiceRepository.test(
          service.id,
        );

        setNotice(
          `${service.name} is ${result.health.status}; version ${result.health.version}.`,
        );
      } else if (action === "sync") {
        await aiServiceRepository.synchronize(service.id);

        setNotice(
          `Detector and classifier metadata synchronized from ${service.name}.`,
        );
      } else {
        await aiServiceRepository.setEnabled(
          service.id,
          !service.enabled,
        );

        setNotice(
          `${service.name} ${
            service.enabled ? "disabled" : "enabled"
          }.`,
        );
      }

      await load();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "AI service action failed.",
      );
    } finally {
      setBusyAction("");
    }
  };

  const register = async (event: FormEvent) => {
    event.preventDefault();

    setBusyAction("register");
    setError("");

    try {
      await aiServiceRepository.register(registration);

      setRegisterOpen(false);
      setRegistration(initialRegistration);

      setNotice(
        "FastAPI service registered, tested, and synchronized.",
      );

      await load();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "AI service registration failed.",
      );
    } finally {
      setBusyAction("");
    }
  };

  const rotate = async (event: FormEvent) => {
    event.preventDefault();

    if (!rotateService) return;

    setBusyAction("rotate");
    setError("");

    try {
      await aiServiceRepository.rotateCredential(
        rotateService.id,
        replacementKey,
      );

      setRotateService(null);
      setReplacementKey("");

      setNotice(
        "Credential rotated and validated. The original key was not returned to the browser.",
      );

      await load();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Credential rotation failed.",
      );
    } finally {
      setBusyAction("");
    }
  };

  return (
    <div className="min-h-full bg-slate-50/70">
      <div className="mx-auto max-w-7xl space-y-7 py-6 ">
        <PageHeader
          actions={
            <div className="flex flex-wrap gap-2">
              {canManage ? (
                <Button
                  icon={<Plus size={16} />}
                  onClick={() => setRegisterOpen(true)}
                >
                  Register service
                </Button>
              ) : null}

              <Link
                className={[
                  "inline-flex h-10 items-center justify-center gap-2 rounded-xl",
                  "border border-slate-300 bg-white px-4 text-sm font-semibold",
                  "text-slate-700 shadow-sm transition",
                  "hover:border-slate-400 hover:bg-slate-50",
                  "focus:outline-none focus:ring-4 focus:ring-emerald-100",
                ].join(" ")}
                to="/admin/processing-jobs"
              >
                <Workflow aria-hidden="true" size={16} />
                Processing jobs
              </Link>
            </div>
          }
          description="Register the trusted MangroScan inference backend, monitor model health, and synchronize authoritative deployment metadata."
          eyebrow="Administration · FastAPI operations"
          title="AI Services and Deployed Models"
        />

        {notice ? (
          <section
            aria-live="polite"
            className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-emerald-800"
          >
            <ShieldCheck
              aria-hidden="true"
              className="mt-0.5 shrink-0"
              size={20}
            />

            <div>
              <p className="text-sm font-semibold">
                AI service updated
              </p>

              <p className="mt-0.5 text-sm leading-6 text-emerald-700">
                {notice}
              </p>
            </div>
          </section>
        ) : null}

        {error ? (
          <section
            aria-live="assertive"
            className="flex flex-col gap-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-4 text-red-800 sm:flex-row sm:items-start sm:justify-between"
            role="alert"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 shrink-0"
                size={20}
              />

              <div>
                <p className="text-sm font-semibold">
                  AI operation could not be completed
                </p>

                <p className="mt-0.5 text-sm leading-6 text-red-700">
                  {error}
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <Button
                onClick={() => void load()}
                variant="outline"
              >
                Retry
              </Button>
            </div>
          </section>
        ) : null}

        {loading ? (
          <div
            aria-live="polite"
            className="space-y-4"
            role="status"
          >
            <span className="sr-only">
              Loading AI services and deployed model metadata
            </span>

            <div className="animate-pulse rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-start gap-4">
                <div className="h-12 w-12 rounded-2xl bg-slate-200" />

                <div className="flex-1">
                  <div className="h-4 w-32 rounded bg-slate-200" />
                  <div className="mt-3 h-7 w-64 max-w-full rounded bg-slate-200" />
                  <div className="mt-2 h-4 w-48 max-w-full rounded bg-slate-100" />
                </div>
              </div>

              <div className="mt-7 grid gap-4 lg:grid-cols-2">
                <div className="h-64 rounded-2xl bg-slate-100" />
                <div className="h-64 rounded-2xl bg-slate-100" />
              </div>
            </div>
          </div>
        ) : null}

        {!loading && !overview?.services.length ? (
          <section className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Server aria-hidden="true" size={28} />
            </div>

            <h2 className="mt-5 text-xl font-semibold text-slate-950">
              No FastAPI service registered
            </h2>

            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600">
              A System Administrator must register and validate
              the MangroScan FastAPI backend before inference can
              run.
            </p>

            {canManage ? (
              <div className="mt-6">
                <Button
                  icon={<Plus size={16} />}
                  onClick={() => setRegisterOpen(true)}
                >
                  Register the first service
                </Button>
              </div>
            ) : null}
          </section>
        ) : null}

        {overview?.services.length ? (
          <div className="space-y-6">
            {overview.services.map((service) => (
              <ServiceCard
                busyAction={busyAction}
                canManage={canManage}
                key={service.id}
                models={overview.models}
                onAction={(action, selected) =>
                  void runAction(action, selected)
                }
                onRotate={setRotateService}
                service={service}
              />
            ))}
          </div>
        ) : null}

        {!loading && overview ? (
          <section className="grid gap-4 lg:grid-cols-2">
            <SummaryCard
              description={
                <p>
                  <strong className="font-semibold text-slate-800">
                    {jobSummary.running}
                  </strong>{" "}
                  running and{" "}
                  <strong className="font-semibold text-slate-800">
                    {jobSummary.failed}
                  </strong>{" "}
                  failed in the latest {overview.jobs.length} jobs.
                </p>
              }
              eyebrow="Recent processing"
              icon={<Clock3 aria-hidden="true" size={20} />}
              title={`${jobSummary.completed} completed`}
              tone="emerald"
            />

            <SummaryCard
              description={
                recentErrors.length ? (
                  <div className="mt-3 space-y-2">
                    {recentErrors.map((job) => (
                      <div
                        className="rounded-xl border border-amber-200/80 bg-white/70 px-3 py-2.5"
                        key={job.processing_job_id}
                      >
                        <div className="flex items-start gap-2">
                          <AlertTriangle
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-amber-700"
                            size={15}
                          />

                          <div className="min-w-0">
                            <p
                              className="truncate font-mono text-xs font-semibold text-slate-700"
                              title={job.request_id}
                            >
                              {job.request_id}
                            </p>

                            <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">
                              {job.error_code}:{" "}
                              {job.error_message}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>
                    No failed processing jobs were found in the
                    latest activity.
                  </p>
                )
              }
              eyebrow="Recent errors"
              icon={
                <AlertTriangle
                  aria-hidden="true"
                  size={20}
                />
              }
              title={
                recentErrors.length
                  ? `${recentErrors.length} require attention`
                  : "No recent errors"
              }
              tone="amber"
            />
          </section>
        ) : null}
      </div>

      <Modal
        description="The API key is sent once to the trusted Edge Function, encrypted at rest, and never returned to the browser."
        onClose={() => setRegisterOpen(false)}
        open={registerOpen}
        title="Register MangroScan FastAPI service"
      >
        <form className="space-y-6" onSubmit={register}>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
            <div className="flex items-start gap-3">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-emerald-700"
                size={18}
              />

              <p className="text-sm leading-6 text-emerald-800">
                The service will be tested before registration.
                Both deployed models and their capabilities will
                then be synchronized automatically.
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <AppFormField
              className={formFieldClassName}
              htmlFor="ai-service-name"
              label="Service name"
            >
              <AppInput
                id="ai-service-name"
                required
                value={registration.serviceName}
                onChange={(event) =>
                  setRegistration({
                    ...registration,
                    serviceName: event.target.value,
                  })
                }
              />
            </AppFormField>

            <AppFormField
              className={formFieldClassName}
              htmlFor="ai-service-environment"
              label="Environment"
            >
              <AppSelect
                id="ai-service-environment"
                value={registration.environment}
                onChange={(event) =>
                  setRegistration({
                    ...registration,
                    environment:
                      event.target.value as AiEnvironment,
                  })
                }
              >
                {[
                  "development",
                  "staging",
                  "production",
                ].map((value) => (
                  <option key={value} value={value}>
                    {value[0].toUpperCase() + value.slice(1)}
                  </option>
                ))}
              </AppSelect>
            </AppFormField>

            <AppFormField
              className={formFieldClassName}
              htmlFor="ai-service-authentication"
              label="Authentication"
            >
              <AppSelect
                disabled
                id="ai-service-authentication"
                value="X-API-Key"
              >
                <option value="X-API-Key">
                  X-API-Key
                </option>
              </AppSelect>
            </AppFormField>

            <div className="hidden sm:block" />

            <AppFormField
              className={`sm:col-span-2 ${formFieldClassName}`}
              helperText="Enter the origin only, for example https://ai.example.org"
              htmlFor="ai-service-url"
              label="FastAPI base URL"
            >
              <AppInput
                id="ai-service-url"
                required
                type="url"
                value={registration.baseUrl}
                onChange={(event) =>
                  setRegistration({
                    ...registration,
                    baseUrl: event.target.value,
                  })
                }
              />
            </AppFormField>

            <AppFormField
              className={`sm:col-span-2 ${formFieldClassName}`}
              helperText="Stored only as encrypted server-side credential material."
              htmlFor="ai-service-key"
              label="X-API-Key"
            >
              <AppInput
                autoComplete="new-password"
                id="ai-service-key"
                required
                type="password"
                value={registration.apiKey}
                onChange={(event) =>
                  setRegistration({
                    ...registration,
                    apiKey: event.target.value,
                  })
                }
              />
            </AppFormField>
          </div>

          <div
            className={[
              "rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5",
              "[&_label]:flex [&_label]:items-start [&_label]:gap-3",
              "[&_label]:text-sm [&_label]:font-medium [&_label]:text-slate-700",
              "[&_input]:mt-0.5 [&_input]:h-4 [&_input]:w-4",
              "[&_input]:rounded [&_input]:border-slate-300",
              "[&_input]:text-emerald-600",
              "[&_input:focus]:ring-emerald-500",
            ].join(" ")}
          >
            <AppCheckbox
              checked={registration.enabled}
              label="Enable this service after successful validation"
              onChange={(event) =>
                setRegistration({
                  ...registration,
                  enabled: event.target.checked,
                })
              }
            />
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end">
            <Button
              onClick={() => setRegisterOpen(false)}
              type="button"
              variant="ghost"
            >
              Cancel
            </Button>

            <Button
              loading={busyAction === "register"}
              type="submit"
            >
              Test and register
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        description="Enter a replacement key. Existing credentials are never displayed."
        onClose={() => {
          setRotateService(null);
          setReplacementKey("");
        }}
        open={Boolean(rotateService)}
        title={`Rotate credentials${
          rotateService ? ` · ${rotateService.name}` : ""
        }`}
      >
        <form className="space-y-6" onSubmit={rotate}>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
            <div className="flex items-start gap-3">
              <KeyRound
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-amber-700"
                size={18}
              />

              <div>
                <p className="text-sm font-semibold text-amber-900">
                  Current credential
                </p>

                <p className="mt-0.5 text-sm text-amber-800">
                  {rotateService?.credentialState ??
                    "Configured"}
                </p>
              </div>
            </div>
          </div>

          <AppFormField
            className={formFieldClassName}
            helperText="The replacement key will be validated before the existing credential is changed."
            htmlFor="replacement-ai-key"
            label="Replacement X-API-Key"
          >
            <AppInput
              autoComplete="new-password"
              id="replacement-ai-key"
              required
              type="password"
              value={replacementKey}
              onChange={(event) =>
                setReplacementKey(event.target.value)
              }
            />
          </AppFormField>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end">
            <Button
              onClick={() => {
                setRotateService(null);
                setReplacementKey("");
              }}
              type="button"
              variant="ghost"
            >
              Cancel
            </Button>

            <Button
              loading={busyAction === "rotate"}
              type="submit"
            >
              Validate and rotate
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}