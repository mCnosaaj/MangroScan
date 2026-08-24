import { Activity, Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { aiApi, type AiModelResource, type AiOverviewResource } from "../../api/ai";
import { AppFormField, AppInput, AppSelect } from "../../components/common/AppForm";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { formatDateTime } from "../../utils/date";

const initialForm = { service_name: "MangroScan FastAPI", base_url: "http://localhost:8000", api_key: "", environment: "development", enabled: true };

export function AIServiceManagementPage() {
  const [overview, setOverview] = useState<AiOverviewResource>();
  const [models, setModels] = useState<AiModelResource[]>([]);
  const [selectedVersions, setSelectedVersions] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [registering, setRegistering] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextOverview, nextModels] = await Promise.all([aiApi.getServiceOverview(), aiApi.listModels()]);
      setOverview(nextOverview);
      setModels(nextModels);
      const versionEntries = await Promise.all(nextModels.map(async (model) => [model.model_id, (await aiApi.getModel(model.model_id)).versions.length] as const));
      setSelectedVersions(Object.fromEntries(versionEntries));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "AI service registry could not be loaded.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const serviceAction = async (id: string, action: "test" | "sync") => {
    setBusy(`${action}-${id}`);
    setError("");
    try {
      if (action === "test") await aiApi.testService(id);
      else await aiApi.synchronizeService(id);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "AI service action failed.");
    } finally { setBusy(""); }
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
    } finally { setBusy(""); }
  };

  return <div className="page ai-registry-page">
    <PageHeader eyebrow="AI infrastructure" title="AI services and model registry" description="Register trusted FastAPI backends through Laravel, verify health, synchronize model metadata, and inspect deployment versions." actions={<><Button icon={<RefreshCw size={16} />} variant="outline" onClick={() => void load()}>Refresh</Button><Button icon={<Plus size={16} />} onClick={() => setRegistering(true)}>Register service</Button></>} />
    {error ? <section className="enterprise-error"><div><strong>AI registry action failed</strong><p>{error}</p></div></section> : null}
    {loading && !overview ? <LoadingState label="Loading AI service registry" rows={5}/> : null}
    <section className="enterprise-metric-grid">
      <article className="enterprise-metric-card"><span>Services</span><strong>{overview?.services.length ?? 0}</strong><p>Trusted Laravel-managed backends</p></article>
      <article className="enterprise-metric-card"><span>Models</span><strong>{overview?.models.total ?? 0}</strong><p>{overview?.models.deployed ?? 0} deployed · {overview?.models.versions ?? 0} versions</p></article>
      <article className="enterprise-metric-card"><span>Queued / running</span><strong>{(overview?.jobs.queued ?? 0) + (overview?.jobs.running ?? 0)}</strong><p>Asynchronous processing jobs</p></article>
      <article className="enterprise-metric-card"><span>Completed / failed</span><strong>{overview?.jobs.completed ?? 0} / {overview?.jobs.failed ?? 0}</strong><p>Persisted job outcomes</p></article>
    </section>
    <section className="panel table-panel"><div className="panel__header"><div><span className="section-kicker">Connection health</span><h2>Trusted services</h2></div></div><div className="table-scroll"><table><thead><tr><th>Service</th><th>Environment</th><th>Health</th><th>Capabilities</th><th>Last checked / synchronized</th><th>Actions</th></tr></thead><tbody>
      {overview?.services.map((service) => <tr key={service.ai_service_id}><td><strong>{service.service_name}</strong><small className="table-subtext">{service.base_url}</small><small className="table-subtext">Version {service.service_version ?? "—"}</small></td><td>{service.environment}<small className="table-subtext">{service.enabled ? "Enabled" : "Disabled"}</small></td><td><StatusBadge status={service.health_status} /></td><td>{Array.isArray(service.capabilities) ? service.capabilities.join(", ") || "None synchronized" : service.capabilities ? `${Object.keys(service.capabilities).length} synchronized` : "None synchronized"}</td><td>{formatDateTime(service.last_health_checked_at ?? "")}<small className="table-subtext">Sync {formatDateTime(service.last_synchronized_at ?? "")}</small></td><td><div className="section-actions"><Button loading={busy === `test-${service.ai_service_id}`} size="sm" variant="outline" onClick={() => void serviceAction(service.ai_service_id, "test")}><Activity size={15} />Test</Button><Button loading={busy === `sync-${service.ai_service_id}`} size="sm" onClick={() => void serviceAction(service.ai_service_id, "sync")}><RefreshCw size={15} />Synchronize</Button></div></td></tr>)}
      {!loading && !overview?.services.length ? <tr><td colSpan={6}><EmptyState compact description="Register the backend URL and credential through Laravel." title="No AI service is registered"/></td></tr> : null}
    </tbody></table></div></section>
    <section className="panel table-panel"><div className="panel__header"><div><span className="section-kicker">Synchronized provenance</span><h2>Model registry</h2></div></div><div className="table-scroll"><table><thead><tr><th>Model</th><th>Type</th><th>Framework</th><th>Versions</th><th>Created</th></tr></thead><tbody>{models.map((model) => <tr key={model.model_id}><td><strong>{model.model_name}</strong><small className="table-subtext">{model.description ?? "No description"}</small></td><td>{model.model_type.replaceAll("_", " ")}</td><td>{model.framework ?? "—"}</td><td>{selectedVersions[model.model_id] ?? 0}</td><td>{formatDateTime(model.created_at ?? "")}</td></tr>)}{!loading && !models.length ? <tr><td colSpan={5}><EmptyState compact description="Test and synchronize a healthy AI service." title="No synchronized models"/></td></tr> : null}</tbody></table></div></section>
    <section className="contextual-empty"><strong>Credential rotation and model deployment are not available yet</strong><p>Credentials are accepted only during registration and are never returned to the browser.</p></section>
    <Modal open={registering} onClose={() => { if (!busy) setRegistering(false); }} title="Register trusted AI service" description="The API key is sent once to Laravel for encrypted storage and is never returned.">
      <form className="form-grid" onSubmit={register}>
        <AppFormField htmlFor="ai-service-name" label="Service name"><AppInput required id="ai-service-name" value={form.service_name} onChange={(event) => setForm({ ...form, service_name: event.target.value })} /></AppFormField>
        <AppFormField htmlFor="ai-service-url" label="Base URL"><AppInput required id="ai-service-url" type="url" value={form.base_url} onChange={(event) => setForm({ ...form, base_url: event.target.value })} /></AppFormField>
        <AppFormField htmlFor="ai-service-env" label="Environment"><AppSelect required id="ai-service-env" value={form.environment} onChange={(event) => setForm({ ...form, environment: event.target.value })}><option value="development">Development</option><option value="staging">Staging</option><option value="production">Production</option></AppSelect></AppFormField>
        <AppFormField htmlFor="ai-service-key" label="API key"><AppInput required autoComplete="new-password" id="ai-service-key" type="password" value={form.api_key} onChange={(event) => setForm({ ...form, api_key: event.target.value })} /></AppFormField>
        <div className="modal-actions field--wide"><Button type="button" variant="ghost" onClick={() => setRegistering(false)}>Cancel</Button><Button loading={busy === "register"} type="submit">Register service</Button></div>
      </form>
    </Modal>
  </div>;
}
