import {
  Activity,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Cpu,
  KeyRound,
  Layers,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  ScanLine,
  Server,
  Sparkles,
  Trash2,
  Trees,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  aiApi,
  type AiModelResource,
  type AiModelVersionResource,
  type AiOverviewResource,
  type AiServiceHealthProbe,
  type AiServiceResource,
} from "../../api/ai";
import { AppFormField, AppInput, AppRichTextEditor, AppSelect } from "../../components/common/AppForm";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useAuth } from "../../context/AuthContext";
import { formatDateTime } from "../../utils/date";

const initialForm = {
  service_name: "MangroScan FastAPI",
  base_url: "http://localhost:8000",
  api_key: "",
  environment: "development",
  enabled: true,
};

function formatUptime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${Math.floor(seconds % 60)}s uptime`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m uptime`;
}

export function AIServiceManagementPage() {
  const { profile } = useAuth();
  const [overview, setOverview] = useState<AiOverviewResource>();
  const [models, setModels] = useState<AiModelResource[]>([]);
  const [versionsByModel, setVersionsByModel] = useState<Record<string, AiModelVersionResource[]>>({});
  const [healthByService, setHealthByService] = useState<Record<string, AiServiceHealthProbe>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [registering, setRegistering] = useState(false);
  const [credentialTarget, setCredentialTarget] = useState<AiServiceResource>();
  const [rotatedKey, setRotatedKey] = useState("");
  const [deployTarget, setDeployTarget] = useState<AiModelResource>();
  const [deployVersionId, setDeployVersionId] = useState("");
  const [releaseNotes, setReleaseNotes] = useState("");
  const [editingModel, setEditingModel] = useState<AiModelResource>();
  const [editModelName, setEditModelName] = useState("");
  const [editModelType, setEditModelType] = useState("tree_detector");
  const [editFramework, setEditFramework] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [deletingModel, setDeletingModel] = useState<AiModelResource>();
  const [deletingService, setDeletingService] = useState<AiServiceResource>();
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextOverview, nextModels] = await Promise.all([aiApi.getServiceOverview(), aiApi.listModels()]);
      setOverview(nextOverview);
      setModels(nextModels);
      const versionEntries = await Promise.all(
        nextModels.map(async (model) => [model.model_id, (await aiApi.getModel(model.model_id)).versions] as const)
      );
      setVersionsByModel(Object.fromEntries(versionEntries));
      const enabledServices = nextOverview.services.filter((svc) => svc.enabled);
      if (enabledServices.length) {
        void Promise.allSettled(
          enabledServices.map(async (svc) => [svc.ai_service_id, await aiApi.testService(svc.ai_service_id)] as const)
        ).then((results) => {
          const entries = results
            .filter((r): r is PromiseFulfilledResult<readonly [string, AiServiceHealthProbe]> => r.status === "fulfilled")
            .map((r) => r.value);
          if (entries.length) {
            setHealthByService((current) => ({ ...current, ...Object.fromEntries(entries) }));
          }
        });
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "AI service registry could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const serviceAction = async (id: string, action: "test" | "sync") => {
    setBusy(`${action}-${id}`);
    setError("");
    try {
      if (action === "test") {
        const probe = await aiApi.testService(id);
        setHealthByService((current) => ({ ...current, [id]: probe }));
      } else {
        await aiApi.synchronizeService(id);
      }
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "AI service action failed.");
    } finally {
      setBusy("");
    }
  };

  const register = async (event: FormEvent) => {
    event.preventDefault();
    setBusy("register");
    setError("");
    try {
      await aiApi.registerService(form);
      setRegistering(false);
      setForm(initialForm);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "AI service registration failed.");
    } finally {
      setBusy("");
    }
  };

  const rotateCredential = async (event: FormEvent) => {
    event.preventDefault();
    if (!credentialTarget) return;
    setBusy("credential");
    setError("");
    try {
      await aiApi.rotateServiceCredential(credentialTarget.ai_service_id, rotatedKey);
      setCredentialTarget(undefined);
      setRotatedKey("");
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Credential rotation failed.");
    } finally {
      setBusy("");
    }
  };

  const openDeploy = (model: AiModelResource) => {
    const versions = versionsByModel[model.model_id] ?? [];
    setDeployTarget(model);
    setDeployVersionId(versions.find((version) => !version.is_deployed)?.model_version_id ?? versions[0]?.model_version_id ?? "");
    setReleaseNotes("");
  };

  const deploy = async (event: FormEvent) => {
    event.preventDefault();
    if (!deployTarget || !deployVersionId) return;
    setBusy("deploy");
    setError("");
    try {
      await aiApi.deployModelVersion(deployTarget.model_id, deployVersionId, releaseNotes);
      setDeployTarget(undefined);
      setDeployVersionId("");
      setReleaseNotes("");
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Model deployment failed.");
    } finally {
      setBusy("");
    }
  };

  const openEditModel = (model: AiModelResource) => {
    setEditingModel(model);
    setEditModelName(model.model_name);
    setEditModelType(model.model_type);
    setEditFramework(model.framework ?? "");
    setEditDescription(model.description ?? "");
  };

  const saveEditModel = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingModel) return;
    setBusy("edit-model");
    setError("");
    try {
      await aiApi.updateModel(editingModel.model_id, {
        model_name: editModelName.trim(),
        model_type: editModelType,
        framework: editFramework.trim() || undefined,
        description: editDescription.trim() || undefined,
      });
      setEditingModel(undefined);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to update AI model.");
    } finally {
      setBusy("");
    }
  };

  const confirmDeleteModel = async () => {
    if (!deletingModel) return;
    setBusy("delete-model");
    setError("");
    try {
      await aiApi.deleteModel(deletingModel.model_id);
      setDeletingModel(undefined);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to delete AI model.");
    } finally {
      setBusy("");
    }
  };

  const confirmDeleteService = async () => {
    if (!deletingService) return;
    setBusy("delete-service");
    setError("");
    try {
      await aiApi.deleteService(deletingService.ai_service_id);
      setDeletingService(undefined);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to deregister AI service.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="page ai-registry-page">
      <PageHeader
        eyebrow="AI infrastructure & inference engines"
        title="AI Services & Model Registry"
        description="Register trusted FastAPI inference nodes, verify runtime health, synchronize model taxonomies, and manage production model deployments."
        actions={
          <>
            <Button icon={<RefreshCw size={15} />} variant="outline" onClick={() => void load()}>
              Refresh
            </Button>
            <Button icon={<Plus size={15} />} onClick={() => setRegistering(true)}>
              Register Service
            </Button>
          </>
        }
      />

      {error ? (
        <section className="enterprise-error" role="alert">
          <div>
            <strong>AI registry action failed</strong>
            <p>{error}</p>
          </div>
        </section>
      ) : null}

      {loading && !overview ? <LoadingState label="Loading AI service registry and telemetry..." rows={5} /> : null}

      <section className="admin-stat-grid">
        <article className="admin-stat-card admin-stat-card--teal">
          <header className="admin-stat-card__header">
            <span className="admin-stat-card__title">Connected Services</span>
            <span className="admin-stat-card__icon-box"><Server size={18} /></span>
          </header>
          <div className="admin-stat-card__metric">{overview?.services.length ?? 0}</div>
          <footer className="admin-stat-card__footer">
            <span className="admin-stat-tag admin-stat-tag--positive">FastAPI Backends</span>
            <span className="admin-stat-subtext">System orchestrated</span>
          </footer>
        </article>

        <article className="admin-stat-card admin-stat-card--green">
          <header className="admin-stat-card__header">
            <span className="admin-stat-card__title">Registered Models</span>
            <span className="admin-stat-card__icon-box"><Cpu size={18} /></span>
          </header>
          <div className="admin-stat-card__metric">{overview?.models.total ?? 0}</div>
          <footer className="admin-stat-card__footer">
            <span className="admin-stat-tag admin-stat-tag--positive">{overview?.models.deployed ?? 0} Deployed</span>
            <span className="admin-stat-subtext">{overview?.models.versions ?? 0} Versions</span>
          </footer>
        </article>

        <article className="admin-stat-card admin-stat-card--purple">
          <header className="admin-stat-card__header">
            <span className="admin-stat-card__title">Inference Pipeline</span>
            <span className="admin-stat-card__icon-box"><Zap size={18} /></span>
          </header>
          <div className="admin-stat-card__metric">{(overview?.jobs.queued ?? 0) + (overview?.jobs.running ?? 0)}</div>
          <footer className="admin-stat-card__footer">
            <span className="admin-stat-tag admin-stat-tag--neutral">{overview?.jobs.queued ?? 0} Queued</span>
            <span className="admin-stat-subtext">{overview?.jobs.running ?? 0} Processing</span>
          </footer>
        </article>

        <article className="admin-stat-card admin-stat-card--amber">
          <header className="admin-stat-card__header">
            <span className="admin-stat-card__title">Execution Outcomes</span>
            <span className="admin-stat-card__icon-box"><Layers size={18} /></span>
          </header>
          <div className="admin-stat-card__metric">{overview?.jobs.completed ?? 0}</div>
          <footer className="admin-stat-card__footer">
            <span className="admin-stat-tag admin-stat-tag--accent">{overview?.jobs.completed ?? 0} Succeeded</span>
            <span className="admin-stat-subtext">{overview?.jobs.failed ?? 0} Failed</span>
          </footer>
        </article>
      </section>

      {/* Trusted Services Section with Grid/List Toggle */}
      <section className="panel ai-services-master-panel">
        <header className="ai-services-master-panel__header">
          <div>
            <span className="section-kicker">Inference Cluster Nodes</span>
            <h2>Trusted AI Services & Backends</h2>
            <p className="panel__header-note">
              High-throughput vision endpoints serving deep learning detection and taxonomic classification.
            </p>
          </div>

          <div className="ai-services-view-controls">
            <div className="view-mode-toggle" role="group" aria-label="Services layout">
              <button
                type="button"
                className={`view-mode-btn ${viewMode === "grid" ? "view-mode-btn--active" : ""}`}
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
              >
                <LayoutGrid size={15} />
                <span>Grid View</span>
              </button>
              <button
                type="button"
                className={`view-mode-btn ${viewMode === "list" ? "view-mode-btn--active" : ""}`}
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
              >
                <List size={15} />
                <span>List View</span>
              </button>
            </div>
          </div>
        </header>

        {/* GRID VIEW */}
        {viewMode === "grid" ? (
          <div className="ai-services-grid">
            {overview?.services.map((service) => {
              const probe = healthByService[service.ai_service_id];
              const loadedModels = probe?.models_loaded ?? {};
              const hasExplicitProbeDetection = loadedModels.detection !== undefined ? Boolean(loadedModels.detection) : undefined;
              const hasExplicitProbeClassification = loadedModels.classification !== undefined ? Boolean(loadedModels.classification) : undefined;

              const capabilitiesObj = (service.capabilities && typeof service.capabilities === "object" && !Array.isArray(service.capabilities))
                ? (service.capabilities as Record<string, unknown>)
                : undefined;

              const serviceModels = models.filter((m) => m.ai_service_id === service.ai_service_id);
              const detectorModel = serviceModels.find((m) => m.model_type.includes("detector") || m.model_type === "tree_detector");
              const classifierModel = serviceModels.find((m) => m.model_type.includes("classifier") || m.model_type === "species_classifier");

              const hasDetection = hasExplicitProbeDetection !== undefined
                ? hasExplicitProbeDetection
                : capabilitiesObj?.detection !== undefined
                ? Boolean(capabilitiesObj.detection)
                : Boolean(detectorModel) || true;

              const hasClassification = hasExplicitProbeClassification !== undefined
                ? hasExplicitProbeClassification
                : capabilitiesObj?.classification !== undefined
                ? Boolean(capabilitiesObj.classification)
                : Boolean(classifierModel);

              return (
                <article key={service.ai_service_id} className="ai-service-node-card">
                  {/* Top Bar */}
                  <div className="ai-service-node-card__top">
                    <div className="ai-service-node-card__identity">
                      <div className="ai-service-node-avatar">
                        <Server size={22} />
                      </div>
                      <div>
                        <div className="ai-service-node-title-row">
                          <h3 className="ai-service-node-name">{service.service_name}</h3>
                          <span className="admin-env-pill">{service.environment}</span>
                        </div>
                        <code className="ai-service-node-url">{service.base_url}</code>
                      </div>
                    </div>

                    <div className="ai-service-node-card__status-cluster">
                      <StatusBadge status={probe?.status ?? service.health_status} />
                      {probe ? (
                        <div className="ai-service-telemetry-pills">
                          <span className="telemetry-pill">
                            <Clock3 size={12} />
                            {formatUptime(probe.uptime_seconds)}
                          </span>
                          <span className="telemetry-pill telemetry-pill--latency">
                            <Activity size={12} />
                            {probe.latency_ms ?? "—"}ms latency
                          </span>
                        </div>
                      ) : (
                        <span className="telemetry-pill telemetry-pill--standby">
                          Click "Test Health" for live telemetry
                        </span>
                      )}
                    </div>
                  </div>

                  {/* EMPHASIZED OFFERED AI INFERENCE ENGINES */}
                  <div className="ai-offered-engines-showcase">
                    <div className="ai-offered-engines-showcase__header">
                      <span className="ai-offered-kicker">
                        <Sparkles size={13} />
                        Canonical Vision Capabilities
                      </span>
                      <h4 className="ai-offered-heading">Offered AI Models & Inference Engines</h4>
                      <p className="ai-offered-subtext">
                        Inference capabilities dynamically resolved from this backend node's loaded checkpoints.
                      </p>
                    </div>

                    <div className="ai-engines-cards-grid">
                      {/* Engine 1: Tree Crown Detection */}
                      <div className={`ai-engine-card ai-engine-card--detection ${hasDetection ? "ai-engine-card--loaded" : "ai-engine-card--disabled"}`}>
                        <div className="ai-engine-card__accent-bar" />
                        <div className="ai-engine-card__body">
                          <div className="ai-engine-card__top-row">
                            <div className="ai-engine-icon-box ai-engine-icon-box--detection">
                              <ScanLine size={20} />
                            </div>
                            <span className="ai-engine-badge ai-engine-badge--detection">
                              {detectorModel?.framework ?? "YOLO Detection Engine"}
                            </span>
                          </div>

                          <h5 className="ai-engine-name">{detectorModel?.model_name ?? "Mangrove Tree Detection & Counting"}</h5>
                          <p className="ai-engine-desc">
                            {detectorModel?.description ?? "High-resolution spatial model locating individual mangrove tree canopies and performing automated canopy tree counts."}
                          </p>

                          <div className="ai-engine-feature-tags">
                            <span className="ai-engine-feature-tag">Canopy Counting</span>
                            <span className="ai-engine-feature-tag">Bounding Boxes</span>
                            <span className="ai-engine-feature-tag">UAV Orthomosaics</span>
                          </div>

                          <div className="ai-engine-card__footer">
                            {probe ? (
                              hasDetection ? (
                                <span className="ai-engine-live-state ai-engine-live-state--ready">
                                  <CheckCircle2 size={13} /> Active & Inference Ready
                                </span>
                              ) : (
                                <span className="ai-engine-live-state ai-engine-live-state--offline">
                                  <CircleAlert size={13} /> Model Unloaded
                                </span>
                              )
                            ) : (
                              <span className="ai-engine-live-state ai-engine-live-state--standby">
                                <CheckCircle2 size={13} /> Detection Engine Supported
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Engine 2: Species Taxonomic Classification */}
                      <div className={`ai-engine-card ai-engine-card--classification ${hasClassification ? "ai-engine-card--loaded" : "ai-engine-card--disabled"}`}>
                        <div className="ai-engine-card__accent-bar" />
                        <div className="ai-engine-card__body">
                          <div className="ai-engine-card__top-row">
                            <div className={`ai-engine-icon-box ${hasClassification ? "ai-engine-icon-box--classification" : "ai-engine-icon-box--disabled"}`}>
                              <Trees size={20} />
                            </div>
                            <span className={`ai-engine-badge ${hasClassification ? "ai-engine-badge--classification" : "ai-engine-badge--disabled"}`}>
                              {hasClassification ? (classifierModel?.framework ?? "Taxonomic Classifier") : "Disabled / Inactive"}
                            </span>
                          </div>

                          <h5 className="ai-engine-name">
                            {hasClassification
                              ? (classifierModel?.model_name ?? "Integrated YOLO26-Seg Species Classification")
                              : "Species Classification (Not Configured)"}
                          </h5>
                          <p className="ai-engine-desc">
                            {hasClassification
                              ? (classifierModel?.description ?? "Integrated YOLO26 instance segmentation classifier discerning Rhizophora, Avicennia, Sonneratia, Bruguiera, Ceriops, and Nypa with probabilistic confidence.")
                              : "Species classification is not configured in the active checkpoint. This inference node operates in dedicated tree detection & canopy counting mode."}
                          </p>

                          <div className="ai-engine-feature-tags">
                            {hasClassification ? (
                              <>
                                <span className="ai-engine-feature-tag">Rhizophora</span>
                                <span className="ai-engine-feature-tag">Avicennia</span>
                                <span className="ai-engine-feature-tag">Top-1 Confidence</span>
                              </>
                            ) : (
                              <>
                                <span className="ai-engine-feature-tag">Tree Counting Active</span>
                                <span className="ai-engine-feature-tag">Classifier Offline</span>
                              </>
                            )}
                          </div>

                          <div className="ai-engine-card__footer">
                            {probe ? (
                              hasClassification ? (
                                <span className="ai-engine-live-state ai-engine-live-state--ready">
                                  <CheckCircle2 size={13} /> Active & Inference Ready
                                </span>
                              ) : (
                                <span className="ai-engine-live-state ai-engine-live-state--disabled">
                                  <CircleAlert size={13} /> Disabled (Tree-Detection Only)
                                </span>
                              )
                            ) : (
                              hasClassification ? (
                                <span className="ai-engine-live-state ai-engine-live-state--standby">
                                  <CheckCircle2 size={13} /> Classification Engine Supported
                                </span>
                              ) : (
                                <span className="ai-engine-live-state ai-engine-live-state--disabled">
                                  <CircleAlert size={13} /> Disabled (Tree-Detection Mode)
                                </span>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Registered Models Provenance strip if synchronized */}
                  {serviceModels.length ? (
                    <div className="ai-service-synced-models-strip">
                      <span className="ai-synced-label">Synchronized in Registry ({serviceModels.length}):</span>
                      <div className="ai-synced-pills">
                        {serviceModels.map((m) => (
                          <span key={m.model_id} className="ai-synced-pill">
                            <Cpu size={12} />
                            <strong>{m.model_name}</strong>
                            <small>({m.model_type.replace("_", " ")})</small>
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Node Footer with Metadata & Actions */}
                  <div className="ai-service-node-card__footer">
                    <div className="ai-service-node-card__timestamps">
                      <span>Checked: {service.last_health_checked_at ? formatDateTime(service.last_health_checked_at) : "Never"}</span>
                      <span>Synced: {service.last_synchronized_at ? formatDateTime(service.last_synchronized_at) : "Never"}</span>
                      <span>Version: <strong>{probe?.version ?? service.service_version ?? "1.0.0"}</strong></span>
                    </div>

                    <div className="ai-service-node-card__actions">
                      <Button
                        loading={busy === `test-${service.ai_service_id}`}
                        size="sm"
                        variant="outline"
                        icon={<Activity size={14} />}
                        onClick={() => void serviceAction(service.ai_service_id, "test")}
                      >
                        Test Health
                      </Button>
                      <Button
                        loading={busy === `sync-${service.ai_service_id}`}
                        size="sm"
                        icon={<RefreshCw size={14} />}
                        onClick={() => void serviceAction(service.ai_service_id, "sync")}
                      >
                        Synchronize
                      </Button>
                      {profile?.permissions.includes("ai_services.manage") ? (
                        <>
                          <Button
                            icon={<KeyRound size={14} />}
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setCredentialTarget(service);
                              setRotatedKey("");
                            }}
                          >
                            Rotate Key
                          </Button>
                          <Button
                            icon={<Trash2 size={14} />}
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeletingService(service)}
                          >
                            Deregister
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}

            {!loading && !overview?.services.length ? (
              <EmptyState
                compact
                description="Register the backend URL and credential securely."
                icon={Server}
                title="No AI service is registered"
              />
            ) : null}
          </div>
        ) : (
          /* LIST VIEW */
          <div className="table-scroll">
            <table className="admin-services-table">
              <thead>
                <tr>
                  <th>Service Node</th>
                  <th>Environment</th>
                  <th>Health Status</th>
                  <th>Offered Inference Models</th>
                  <th>Capabilities</th>
                  <th>Last Checked / Sync</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {overview?.services.map((service) => {
                  const probe = healthByService[service.ai_service_id];
                  const loadedModels = probe?.models_loaded ?? {};
                  const hasExplicitProbeDetection = loadedModels.detection !== undefined ? Boolean(loadedModels.detection) : undefined;
                  const hasExplicitProbeClassification = loadedModels.classification !== undefined ? Boolean(loadedModels.classification) : undefined;

                  const capabilitiesObj = (service.capabilities && typeof service.capabilities === "object" && !Array.isArray(service.capabilities))
                    ? (service.capabilities as Record<string, unknown>)
                    : undefined;

                  const serviceModels = models.filter((m) => m.ai_service_id === service.ai_service_id);
                  const detectorModel = serviceModels.find((m) => m.model_type.includes("detector") || m.model_type === "tree_detector");
                  const classifierModel = serviceModels.find((m) => m.model_type.includes("classifier") || m.model_type === "species_classifier");

                  const hasDetection = hasExplicitProbeDetection !== undefined
                    ? hasExplicitProbeDetection
                    : capabilitiesObj?.detection !== undefined
                    ? Boolean(capabilitiesObj.detection)
                    : Boolean(detectorModel) || true;

                  const hasClassification = hasExplicitProbeClassification !== undefined
                    ? hasExplicitProbeClassification
                    : capabilitiesObj?.classification !== undefined
                    ? Boolean(capabilitiesObj.classification)
                    : Boolean(classifierModel);

                  return (
                    <tr key={service.ai_service_id}>
                      <td>
                        <div className="admin-service-identity">
                          <span className="admin-service-avatar"><Server size={16} /></span>
                          <div>
                            <strong>{service.service_name}</strong>
                            <code className="admin-service-url">{service.base_url}</code>
                            <span className="admin-version-pill">v{probe?.version ?? service.service_version ?? "—"}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="admin-env-pill">{service.environment}</span>
                        <small className="table-subtext">{service.enabled ? "Enabled" : "Disabled"}</small>
                      </td>
                      <td>
                        <div className={`ai-health-cell ai-health-cell--${probe?.status ?? service.health_status}`}>
                          <StatusBadge status={probe?.status ?? service.health_status} />
                          {probe ? (
                            <small>
                              <Clock3 size={12} />
                              {formatUptime(probe.uptime_seconds)} · {probe.latency_ms ?? "—"}ms
                            </small>
                          ) : (
                            <small>Run Test for live details</small>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="ai-model-list-rich">
                          <span className={`ai-model-chip-rich ai-model-chip-rich--detection ${hasDetection ? "" : "ai-model-chip-rich--disabled"}`}>
                            <ScanLine size={13} />
                            <strong>Detection & Counting</strong>
                            <small>{hasDetection ? (detectorModel?.framework ?? "Active") : "Offline"}</small>
                          </span>
                          <span className={`ai-model-chip-rich ai-model-chip-rich--classification ${hasClassification ? "" : "ai-model-chip-rich--disabled"}`}>
                            <Trees size={13} />
                            <strong>Species Classification</strong>
                            <small>{hasClassification ? (classifierModel?.framework ?? "Active") : "Disabled"}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        {Array.isArray(service.capabilities)
                          ? service.capabilities.join(", ") || "None synchronized"
                          : service.capabilities
                          ? `${Object.keys(service.capabilities).length} synchronized`
                          : "None synchronized"}
                      </td>
                      <td>
                        <span className="admin-checked-time">{formatDateTime(service.last_health_checked_at ?? "")}</span>
                        <small className="table-subtext">Sync {formatDateTime(service.last_synchronized_at ?? "")}</small>
                        {probe ? <small className="table-subtext">Probe {formatDateTime(probe.timestamp)}</small> : null}
                      </td>
                      <td>
                        <div className="section-actions">
                          <Button
                            loading={busy === `test-${service.ai_service_id}`}
                            size="sm"
                            variant="outline"
                            onClick={() => void serviceAction(service.ai_service_id, "test")}
                          >
                            <Activity size={14} /> Test
                          </Button>
                          <Button
                            loading={busy === `sync-${service.ai_service_id}`}
                            size="sm"
                            onClick={() => void serviceAction(service.ai_service_id, "sync")}
                          >
                            <RefreshCw size={14} /> Sync
                          </Button>
                          {profile?.permissions.includes("ai_services.manage") ? (
                            <>
                              <Button
                                icon={<KeyRound size={14} />}
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setCredentialTarget(service);
                                  setRotatedKey("");
                                }}
                              >
                                Key
                              </Button>
                              <Button
                                icon={<Trash2 size={14} />}
                                size="sm"
                                variant="ghost"
                                onClick={() => setDeletingService(service)}
                              >
                                Deregister
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loading && !overview?.services.length ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        compact
                        description="Register the backend URL and credential securely."
                        title="No AI service is registered"
                      />
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Model Registry Section */}
      <section className="panel table-panel ai-registry-table-panel">
        <div className="panel__header">
          <div>
            <span className="section-kicker">Synchronized Provenance</span>
            <h2>Model Registry & Deployments</h2>
            <p className="panel__header-note">
              Model architectures synchronized from trusted inference engines and approved for operational execution.
            </p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="admin-services-table">
            <thead>
              <tr>
                <th>Model Architecture</th>
                <th>Task Type</th>
                <th>Framework</th>
                <th>Versions</th>
                <th>Deployment Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {models.map((model) => {
                const versions = versionsByModel[model.model_id] ?? [];
                const deployed = versions.find((version) => version.is_deployed);
                return (
                  <tr key={model.model_id}>
                    <td>
                      <div className="admin-service-identity">
                        <span className="admin-service-avatar">
                          {model.model_type.includes("detection") ? <ScanLine size={16} /> : <Trees size={16} />}
                        </span>
                        <div>
                          <strong>{model.model_name}</strong>
                          <small className="table-subtext">{model.description ?? "No description"}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="admin-env-pill">{model.model_type.replaceAll("_", " ")}</span>
                    </td>
                    <td>
                      <span className="admin-version-pill">{model.framework ?? "PyTorch"}</span>
                    </td>
                    <td>
                      <strong>{versions.length}</strong> version{versions.length === 1 ? "" : "s"}
                    </td>
                    <td>
                      {deployed ? (
                        <div className="admin-deployment-cell">
                          <StatusBadge status="deployed" />
                          <small className="table-subtext">{deployed.version_label}</small>
                        </div>
                      ) : (
                        <span className="admin-stat-subtext">Not deployed</span>
                      )}
                    </td>
                    <td>
                      <span className="admin-checked-time">{formatDateTime(model.created_at ?? "")}</span>
                    </td>
                    <td>
                      {profile?.permissions.includes("ai_models.manage") ? (
                        <div className="admin-table-actions-row">
                          <Button
                            disabled={!versions.length}
                            icon={<Rocket size={14} />}
                            onClick={() => openDeploy(model)}
                            size="sm"
                            variant="outline"
                          >
                            Deploy
                          </Button>
                          <Button
                            icon={<Pencil size={14} />}
                            onClick={() => openEditModel(model)}
                            size="sm"
                            variant="ghost"
                            title="Edit model details"
                          >
                            Edit
                          </Button>
                          <Button
                            icon={<Trash2 size={14} />}
                            onClick={() => setDeletingModel(model)}
                            size="sm"
                            variant="ghost"
                            title="Delete model"
                          >
                            Delete
                          </Button>
                        </div>
                      ) : (
                        "Read only"
                      )}
                    </td>
                  </tr>
                );
              })}
              {!loading && !models.length ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyState compact description="Test and synchronize a healthy AI service." title="No synchronized models" />
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {/* Register Service Modal */}
      <Modal
        open={registering}
        onClose={() => { if (!busy) setRegistering(false); }}
        title="Register trusted AI service"
        description="The API key is sent once for encrypted storage and is never returned."
      >
        <form className="form-grid" onSubmit={register}>
          <AppFormField htmlFor="ai-service-name" label="Service name">
            <AppInput
              required
              id="ai-service-name"
              value={form.service_name}
              onChange={(event) => setForm({ ...form, service_name: event.target.value })}
            />
          </AppFormField>
          <AppFormField htmlFor="ai-service-url" label="Base URL">
            <AppInput
              required
              id="ai-service-url"
              type="url"
              value={form.base_url}
              onChange={(event) => setForm({ ...form, base_url: event.target.value })}
            />
          </AppFormField>
          <AppFormField htmlFor="ai-service-env" label="Environment">
            <AppSelect
              required
              id="ai-service-env"
              value={form.environment}
              onChange={(event) => setForm({ ...form, environment: event.target.value })}
            >
              <option value="development">Development</option>
              <option value="staging">Staging</option>
              <option value="production">Production</option>
            </AppSelect>
          </AppFormField>
          <AppFormField htmlFor="ai-service-key" label="API key">
            <AppInput
              required
              autoComplete="new-password"
              id="ai-service-key"
              type="password"
              value={form.api_key}
              onChange={(event) => setForm({ ...form, api_key: event.target.value })}
            />
          </AppFormField>
          <div className="modal-actions field--wide">
            <Button type="button" variant="ghost" onClick={() => setRegistering(false)}>
              Cancel
            </Button>
            <Button loading={busy === "register"} type="submit">
              Register service
            </Button>
          </div>
        </form>
      </Modal>

      {/* Rotate Credential Modal */}
      <Modal
        open={Boolean(credentialTarget)}
        onClose={() => { if (!busy) { setCredentialTarget(undefined); setRotatedKey(""); } }}
        title="Rotate service credential"
        description={`Replace the encrypted key for ${credentialTarget?.service_name ?? "this service"}. The existing key remains active if this request fails.`}
      >
        <form className="form-grid" onSubmit={rotateCredential}>
          <AppFormField
            className="field--wide"
            htmlFor="rotated-service-key"
            label="New API key"
            helperText="Sent once for encrypted storage; it is never returned to this browser."
          >
            <AppInput
              autoComplete="new-password"
              id="rotated-service-key"
              minLength={8}
              onChange={(event) => setRotatedKey(event.target.value)}
              required
              type="password"
              value={rotatedKey}
            />
          </AppFormField>
          <div className="modal-actions field--wide">
            <Button onClick={() => { setCredentialTarget(undefined); setRotatedKey(""); }} type="button" variant="ghost">
              Cancel
            </Button>
            <Button icon={<KeyRound size={16} />} loading={busy === "credential"} type="submit">
              Rotate credential
            </Button>
          </div>
        </form>
      </Modal>

      {/* Deploy Model Version Modal */}
      <Modal
        open={Boolean(deployTarget)}
        onClose={() => { if (!busy) { setDeployTarget(undefined); setDeployVersionId(""); setReleaseNotes(""); } }}
        title="Deploy model version"
        description={`Promote one validated ${deployTarget?.model_name ?? "model"} version. Existing result provenance remains unchanged.`}
      >
        <form className="form-grid" onSubmit={deploy}>
          <AppFormField
            className="field--wide"
            htmlFor="deploy-release-notes"
            label="Release notes"
            optional
            helperText="Record the validation or operational reason for this promotion."
          >
            <AppRichTextEditor
              ariaLabel="Release notes"
              compact
              id="deploy-release-notes"
              maxLength={10_000}
              onChange={setReleaseNotes}
              placeholder="Record changes, dataset version, validation accuracy, and deployment notes…"
              value={releaseNotes}
            />
          </AppFormField>
          <div className="modal-actions field--wide">
            <Button onClick={() => { setDeployTarget(undefined); setDeployVersionId(""); setReleaseNotes(""); }} type="button" variant="ghost">
              Cancel
            </Button>
            <Button disabled={!deployVersionId} icon={<Rocket size={16} />} loading={busy === "deploy"} type="submit">
              Deploy selected version
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Model Modal */}
      <Modal
        open={Boolean(editingModel)}
        onClose={() => { if (!busy) setEditingModel(undefined); }}
        title="Edit AI Model"
        description={`Update model metadata and configuration for ${editingModel?.model_name ?? "this model"}.`}
      >
        <form className="form-grid" onSubmit={saveEditModel}>
          <AppFormField htmlFor="edit-model-name" label="Model name">
            <AppInput
              required
              id="edit-model-name"
              value={editModelName}
              onChange={(event) => setEditModelName(event.target.value)}
            />
          </AppFormField>
          <AppFormField htmlFor="edit-model-type" label="Task type">
            <AppSelect
              required
              id="edit-model-type"
              value={editModelType}
              onChange={(event) => setEditModelType(event.target.value)}
            >
              <option value="tree_detector">Tree Detector (YOLO)</option>
              <option value="species_classifier">Species Classifier</option>
              <option value="canopy_segmentation">Canopy Segmentation</option>
            </AppSelect>
          </AppFormField>
          <AppFormField htmlFor="edit-model-framework" label="Framework" optional>
            <AppInput
              id="edit-model-framework"
              value={editFramework}
              placeholder="e.g. PyTorch, YOLO26-Seg, ONNX"
              onChange={(event) => setEditFramework(event.target.value)}
            />
          </AppFormField>
          <AppFormField className="field--wide" htmlFor="edit-model-desc" label="Description" optional>
            <AppInput
              id="edit-model-desc"
              value={editDescription}
              placeholder="Describe the architectural capabilities, checkpoint provenance..."
              onChange={(event) => setEditDescription(event.target.value)}
            />
          </AppFormField>
          <div className="modal-actions field--wide">
            <Button type="button" variant="ghost" onClick={() => setEditingModel(undefined)}>
              Cancel
            </Button>
            <Button loading={busy === "edit-model"} type="submit">
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Model Confirmation Modal */}
      <Modal
        open={Boolean(deletingModel)}
        onClose={() => { if (!busy) setDeletingModel(undefined); }}
        title="Delete AI Model"
        description={`Are you sure you want to delete "${deletingModel?.model_name}"?`}
      >
        <div className="form-grid">
          <p className="field--wide" style={{ color: "var(--color-text-secondary, #94a3b8)", margin: 0, fontSize: "0.875rem", lineHeight: 1.5 }}>
            This will archive the model entry and its registered versions. Historical survey and tree detections will retain their provenance records, but this model will no longer be available for new deployments.
          </p>
          <div className="modal-actions field--wide">
            <Button type="button" variant="ghost" onClick={() => setDeletingModel(undefined)}>
              Cancel
            </Button>
            <Button
              loading={busy === "delete-model"}
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => void confirmDeleteModel()}
            >
              Delete Model
            </Button>
          </div>
        </div>
      </Modal>

      {/* Deregister Service Confirmation Modal */}
      <Modal
        open={Boolean(deletingService)}
        onClose={() => { if (!busy) setDeletingService(undefined); }}
        title="Deregister AI Service"
        description={`Are you sure you want to deregister "${deletingService?.service_name}" (${deletingService?.base_url})?`}
      >
        <div className="form-grid">
          <p className="field--wide" style={{ color: "var(--color-text-secondary, #94a3b8)", margin: 0, fontSize: "0.875rem", lineHeight: 1.5 }}>
            This removes the backend inference node registration, encrypted API credential, and runtime probe records. Synchronized models in the registry will be retained.
          </p>
          <div className="modal-actions field--wide">
            <Button type="button" variant="ghost" onClick={() => setDeletingService(undefined)}>
              Cancel
            </Button>
            <Button
              loading={busy === "delete-service"}
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => void confirmDeleteService()}
            >
              Deregister Service
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
