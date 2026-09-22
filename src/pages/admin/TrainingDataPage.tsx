import { Braces, Database, FileUp, Plus, RefreshCw, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { trainingDataApi, type AnnotationObjectInput, type AnnotationProjectResource, type TrainingDatasetResource } from "../../api/trainingData";
import { operationsApi, type MissionResource } from "../../api/operations";
import { AppFormField, AppInput, AppRichTextEditor, AppSelect, AppTextarea } from "../../components/common/AppForm";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useAuth } from "../../context/AuthContext";
import { formatDateTime } from "../../utils/date";

const emptyDataset = { dataset_name: "", dataset_type: "", source: "", description: "", version_label: "" };
const emptyProject = { name: "", dataset_type: "", mission_id: "", status: "draft" };
const emptyItem = { dataset_id: "", media_id: "", label_file_path: "", label_format: "", species_id: "", annotation_status: "draft" };

function optional(value: string) { return value.trim() || undefined; }

export function TrainingDataPage() {
  const { datasetId = "" } = useParams();
  const { profile } = useAuth();
  const canManage = Boolean(profile?.permissions.includes("ai_models.manage"));
  const [datasets, setDatasets] = useState<TrainingDatasetResource[]>([]);
  const [projects, setProjects] = useState<AnnotationProjectResource[]>([]);
  const [missionOptions, setMissionOptions] = useState<MissionResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [datasetModal, setDatasetModal] = useState(false);
  const [projectModal, setProjectModal] = useState(false);
  const [datasetForm, setDatasetForm] = useState(emptyDataset);
  const [projectForm, setProjectForm] = useState(emptyProject);
  const [itemForm, setItemForm] = useState({ ...emptyItem, dataset_id: datasetId });
  const [annotationItemId, setAnnotationItemId] = useState("");
  const [objectsJson, setObjectsJson] = useState("[]");
  const [exportProjectId, setExportProjectId] = useState("");
  const [exportFormat, setExportFormat] = useState<"coco" | "yolo" | "csv" | "geojson">("coco");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextDatasets, nextProjects, missionsResult] = await Promise.all([
        trainingDataApi.listDatasets({ per_page: 100 }),
        trainingDataApi.listAnnotationProjects({ per_page: 100 }),
        operationsApi.listMissions({ per_page: 100 }).catch(() => [] as MissionResource[]),
      ]);
      setDatasets(nextDatasets);
      setProjects(nextProjects);
      setMissionOptions(missionsResult);
      setItemForm((current) => ({ ...current, dataset_id: current.dataset_id || datasetId || nextDatasets[0]?.training_dataset_id || "" }));
      setExportProjectId((current) => current || nextProjects[0]?.annotation_project_id || "");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Training data could not be loaded."); }
    finally { setLoading(false); }
  }, [datasetId]);
  useEffect(() => { void load(); }, [load]);

  const createDataset = async (event: FormEvent) => {
    event.preventDefault();
    setBusy("dataset"); setError(""); setNotice("");
    try {
      const created = await trainingDataApi.createDataset({ ...datasetForm, description: optional(datasetForm.description), version_label: optional(datasetForm.version_label) });
      setDatasetModal(false); setDatasetForm(emptyDataset); setNotice(`${created.dataset_name} was added to the dataset registry.`); await load();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The dataset could not be created."); }
    finally { setBusy(""); }
  };

  const createProject = async (event: FormEvent) => {
    event.preventDefault();
    setBusy("project"); setError(""); setNotice("");
    try {
      const created = await trainingDataApi.createAnnotationProject({ ...projectForm, mission_id: optional(projectForm.mission_id) });
      setProjectModal(false); setProjectForm(emptyProject); setNotice(`${created.name} was added to the annotation queue.`); await load();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The annotation project could not be created."); }
    finally { setBusy(""); }
  };

  const attachItem = async (event: FormEvent) => {
    event.preventDefault();
    if (!itemForm.dataset_id) return;
    setBusy("item"); setError(""); setNotice("");
    try {
      const item = await trainingDataApi.attachDatasetItem(itemForm.dataset_id, { media_id: optional(itemForm.media_id), label_file_path: itemForm.label_file_path, label_format: itemForm.label_format, species_id: optional(itemForm.species_id), annotation_status: itemForm.annotation_status });
      setAnnotationItemId(item.dataset_item_id);
      setItemForm((current) => ({ ...emptyItem, dataset_id: current.dataset_id }));
      setNotice(`Dataset item ${item.dataset_item_id} was attached and is ready for annotation.`);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The labeled item could not be attached."); }
    finally { setBusy(""); }
  };

  const replaceObjects = async (event: FormEvent) => {
    event.preventDefault();
    setBusy("objects"); setError(""); setNotice("");
    try {
      const parsed: unknown = JSON.parse(objectsJson);
      if (!Array.isArray(parsed) || parsed.some((item) => !item || typeof item !== "object" || !("class_id" in item))) throw new Error("Objects must be a JSON array and every object must include class_id.");
      const result = await trainingDataApi.replaceAnnotationObjects(annotationItemId, parsed as AnnotationObjectInput[]);
      setNotice(`${result.count} annotation object${result.count === 1 ? "" : "s"} saved transactionally for this item.`);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Annotation objects could not be saved."); }
    finally { setBusy(""); }
  };

  const createExport = async (event: FormEvent) => {
    event.preventDefault();
    if (!exportProjectId) return;
    setBusy("export"); setError(""); setNotice("");
    try {
      const result = await trainingDataApi.createAnnotationExport(exportProjectId, exportFormat);
      setNotice(`${result.file_name || "Annotation export"} was created as export ${result.export_id}. The private storage path remains server-side.`);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The annotation export could not be created."); }
    finally { setBusy(""); }
  };

  const totalItems = useMemo(() => datasets.reduce((sum, item) => sum + Number(item.item_count ?? 0), 0), [datasets]);
  const totalObjects = useMemo(() => projects.reduce((sum, item) => sum + Number(item.object_count ?? 0), 0), [projects]);

  return <div className="page training-data-page">
    <PageHeader eyebrow="AI training operations" title="Training data and annotations" description="Register traceable datasets, attach labeled mission media, replace item annotations transactionally, and generate private exports through Laravel." actions={<><Button icon={<RefreshCw size={16}/>} onClick={() => void load()} variant="outline">Refresh</Button>{canManage ? <><Button icon={<Database size={16}/>} onClick={() => setDatasetModal(true)} variant="outline">New dataset</Button><Button icon={<Plus size={16}/>} onClick={() => setProjectModal(true)}>New project</Button></> : null}</>}/>
    {error ? <section className="enterprise-error" role="alert"><div><strong>Training data workflow needs attention</strong><p>{error}</p></div></section> : null}
    {notice ? <section className="success-message" aria-live="polite">{notice}</section> : null}
    {loading && !datasets.length && !projects.length ? <LoadingState label="Loading dataset and annotation registries" rows={5}/> : null}
    <section className="enterprise-metric-grid"><article className="enterprise-metric-card"><span>Datasets</span><strong>{datasets.length}</strong><p>Training and validation registries</p></article><article className="enterprise-metric-card"><span>Dataset items</span><strong>{totalItems}</strong><p>Server-reported labeled samples</p></article><article className="enterprise-metric-card"><span>Annotation projects</span><strong>{projects.length}</strong><p>Scoped labeling workspaces</p></article><article className="enterprise-metric-card"><span>Objects</span><strong>{totalObjects}</strong><p>Server-reported annotations</p></article></section>

    <section className="training-data-registry-grid">
      <section className="panel table-panel"><div className="panel__header"><div><h2>Dataset registry</h2><p>Versioned metadata and labeled sample intake.</p></div><span>{datasets.length} records</span></div><div className="table-scroll"><table><thead><tr><th>Dataset</th><th>Type / source</th><th>Version</th><th>Items</th><th>Created</th><th>Action</th></tr></thead><tbody>{datasets.map((item) => <tr key={item.training_dataset_id} data-clickable="true" onClick={() => setItemForm((current) => ({ ...current, dataset_id: item.training_dataset_id }))}><td><strong>{item.dataset_name}</strong><small className="table-subtext">{item.description || "No description"}</small></td><td>{item.dataset_type}<small className="table-subtext">{item.source}</small></td><td>{item.version_label || "Unversioned"}</td><td>{item.item_count ?? "—"}</td><td>{formatDateTime(item.created_at ?? "")}</td><td onClick={(e) => e.stopPropagation()}>{canManage ? <Button onClick={() => setItemForm((current) => ({ ...current, dataset_id: item.training_dataset_id }))} size="sm" variant="outline">Select for intake</Button> : "Read only"}</td></tr>)}{!loading && !datasets.length ? <tr><td colSpan={6}><EmptyState compact title="No training datasets" description="Create dataset metadata before attaching labeled media."/></td></tr> : null}</tbody></table></div></section>
      <section className="panel table-panel"><div className="panel__header"><div><h2>Annotation projects</h2><p>Mission-scoped projects and export readiness.</p></div><span>{projects.length} records</span></div><div className="table-scroll"><table><thead><tr><th>Project</th><th>Dataset type</th><th>Status</th><th>Items / objects</th><th>Action</th></tr></thead><tbody>{projects.map((item) => <tr key={item.annotation_project_id} data-clickable="true" onClick={() => setExportProjectId(item.annotation_project_id)}><td><strong>{item.name}</strong><small className="table-subtext">{item.mission_id ? `Mission ${item.mission_id}` : "Cross-mission"}</small></td><td>{item.dataset_type}</td><td><StatusBadge status={item.status}/></td><td>{item.item_count ?? "—"} / {item.object_count ?? "—"}</td><td onClick={(e) => e.stopPropagation()}>{canManage ? <Button onClick={() => setExportProjectId(item.annotation_project_id)} size="sm" variant="outline">Select for export</Button> : "Read only"}</td></tr>)}{!loading && !projects.length ? <tr><td colSpan={5}><EmptyState compact title="No annotation projects" description="Create a project to organize item-level labeling."/></td></tr> : null}</tbody></table></div></section>
    </section>

    {canManage ? <section className="training-data-action-grid">
      <form className="panel training-data-action" onSubmit={attachItem}><header><Upload size={18}/><div><h2>Attach labeled sample</h2><p>Add one media or label-file reference to a dataset.</p></div></header><AppFormField htmlFor="intake-dataset" label="Dataset"><AppSelect id="intake-dataset" onChange={(event) => setItemForm({ ...itemForm, dataset_id: event.target.value })} required value={itemForm.dataset_id}><option value="">Select dataset</option>{datasets.map((item) => <option key={item.training_dataset_id} value={item.training_dataset_id}>{item.dataset_name}</option>)}</AppSelect></AppFormField><AppFormField htmlFor="intake-media" label="Media ID" optional><AppInput id="intake-media" onChange={(event) => setItemForm({ ...itemForm, media_id: event.target.value })} value={itemForm.media_id}/></AppFormField><AppFormField htmlFor="intake-path" label="Label file path"><AppInput id="intake-path" onChange={(event) => setItemForm({ ...itemForm, label_file_path: event.target.value })} required value={itemForm.label_file_path}/></AppFormField><div className="app-form-grid app-form-grid--2"><AppFormField htmlFor="intake-format" label="Label format"><AppInput id="intake-format" onChange={(event) => setItemForm({ ...itemForm, label_format: event.target.value })} required value={itemForm.label_format}/></AppFormField><AppFormField htmlFor="intake-status" label="Annotation status"><AppInput id="intake-status" onChange={(event) => setItemForm({ ...itemForm, annotation_status: event.target.value })} required value={itemForm.annotation_status}/></AppFormField></div><AppFormField htmlFor="intake-species" label="Species ID" optional><AppInput id="intake-species" onChange={(event) => setItemForm({ ...itemForm, species_id: event.target.value })} value={itemForm.species_id}/></AppFormField><Button icon={<Upload size={16}/>} loading={busy === "item"} type="submit">Attach sample</Button></form>
      <form className="panel training-data-action" onSubmit={replaceObjects}><header><Braces size={18}/><div><h2>Replace item objects</h2><p>Save the complete object array as one transaction.</p></div></header><AppFormField htmlFor="annotation-item-id" label="Dataset item ID"><AppInput id="annotation-item-id" onChange={(event) => setAnnotationItemId(event.target.value)} required value={annotationItemId}/></AppFormField><AppFormField htmlFor="annotation-objects" label="Objects JSON" helperText='Array entries require class_id and may include bbox, polygon, and attributes.'><AppTextarea className="code-input" id="annotation-objects" onChange={(event) => setObjectsJson(event.target.value)} required rows={9} spellCheck={false} value={objectsJson}/></AppFormField><Button icon={<Braces size={16}/>} loading={busy === "objects"} type="submit">Replace objects</Button></form>
      <form className="panel training-data-action" onSubmit={createExport}><header><FileUp size={18}/><div><h2>Create annotation export</h2><p>Generate a private label artifact without exposing its storage key.</p></div></header><AppFormField htmlFor="export-project" label="Annotation project"><AppSelect id="export-project" onChange={(event) => setExportProjectId(event.target.value)} required value={exportProjectId}><option value="">Select project</option>{projects.map((item) => <option key={item.annotation_project_id} value={item.annotation_project_id}>{item.name}</option>)}</AppSelect></AppFormField><AppFormField htmlFor="export-format" label="Format"><AppSelect id="export-format" onChange={(event) => setExportFormat(event.target.value as typeof exportFormat)} value={exportFormat}><option value="coco">COCO</option><option value="yolo">YOLO</option><option value="csv">CSV</option><option value="geojson">GeoJSON</option></AppSelect></AppFormField><Button icon={<FileUp size={16}/>} loading={busy === "export"} type="submit">Create private export</Button></form>
    </section> : <section className="contextual-empty"><strong>Dataset registry is read only</strong><p>Your current permissions allow inspection but not dataset or annotation mutations.</p></section>}

    <Modal open={datasetModal} onClose={() => { if (!busy) setDatasetModal(false); }} title="Create training dataset" description="Register metadata first; attach mission-linked labeled samples after creation."><form className="form-grid" onSubmit={createDataset}><AppFormField htmlFor="dataset-name" label="Dataset name"><AppInput id="dataset-name" maxLength={150} onChange={(event) => setDatasetForm({ ...datasetForm, dataset_name: event.target.value })} required value={datasetForm.dataset_name}/></AppFormField><AppFormField htmlFor="dataset-type" label="Dataset type"><AppInput id="dataset-type" onChange={(event) => setDatasetForm({ ...datasetForm, dataset_type: event.target.value })} required value={datasetForm.dataset_type}/></AppFormField><AppFormField htmlFor="dataset-source" label="Source"><AppInput id="dataset-source" onChange={(event) => setDatasetForm({ ...datasetForm, source: event.target.value })} required value={datasetForm.source}/></AppFormField><AppFormField htmlFor="dataset-version" label="Version label" optional><AppInput id="dataset-version" onChange={(event) => setDatasetForm({ ...datasetForm, version_label: event.target.value })} value={datasetForm.version_label}/></AppFormField><AppFormField className="field--wide" htmlFor="dataset-description" label="Description" optional><AppRichTextEditor ariaLabel="Dataset description" compact id="dataset-description" maxLength={10000} onChange={(value) => setDatasetForm({ ...datasetForm, description: value })} placeholder="Dataset provenance, labeling guidelines, target features…" value={datasetForm.description}/></AppFormField><div className="modal-actions field--wide"><Button onClick={() => setDatasetModal(false)} type="button" variant="ghost">Cancel</Button><Button loading={busy === "dataset"} type="submit">Create dataset</Button></div></form></Modal>
    <Modal open={projectModal} onClose={() => { if (!busy) setProjectModal(false); }} title="Create annotation project" description="Define the project scope without duplicating mission evidence."><form className="form-grid" onSubmit={createProject}><AppFormField htmlFor="project-name" label="Project name"><AppInput id="project-name" maxLength={150} onChange={(event) => setProjectForm({ ...projectForm, name: event.target.value })} required value={projectForm.name}/></AppFormField><AppFormField htmlFor="project-type" label="Dataset type"><AppInput id="project-type" onChange={(event) => setProjectForm({ ...projectForm, dataset_type: event.target.value })} required value={projectForm.dataset_type}/></AppFormField><AppFormField htmlFor="project-mission" label="Mission" optional><AppSelect id="project-mission" onChange={(event) => setProjectForm({ ...projectForm, mission_id: event.target.value })} value={projectForm.mission_id}><option value="">Cross-mission (No specific mission)</option>{missionOptions.map((m) => <option key={m.mission_id} value={m.mission_id}>{m.mission_code} · {m.mission_title}</option>)}</AppSelect></AppFormField><AppFormField htmlFor="project-status" label="Status"><AppSelect id="project-status" onChange={(event) => setProjectForm({ ...projectForm, status: event.target.value })} required value={projectForm.status}><option value="draft">Draft</option><option value="in_progress">In Progress</option><option value="review">Under Review</option><option value="completed">Completed</option><option value="archived">Archived</option></AppSelect></AppFormField><div className="modal-actions field--wide"><Button onClick={() => setProjectModal(false)} type="button" variant="ghost">Cancel</Button><Button loading={busy === "project"} type="submit">Create project</Button></div></form></Modal>
  </div>;
}
