import { useEffect } from "react";
import { platformApi } from "../../api/platform";
import { queryClient } from "../../lib/queryClient";
import { Plus, useState, Button, PageHeader, StatusBadge, GrowthModelFormModal, SpeciesFormModal, useApp, useAuth, canManageReferences } from "./shared";

export function SettingsReferencesPage() {
  const { settings, updateSettings, showToast, speciesReferences } = useApp();
  const [draft, setDraft] = useState(settings);
  const { profile } = useAuth();
  const canEditReferences = canManageReferences(profile?.role);
  const canManageRuntimeSettings = Boolean(profile?.permissions.includes("settings.manage"));
  const [addingSpecies, setAddingSpecies] = useState(false);
  const [addingGrowthModel, setAddingGrowthModel] = useState(false);
  const [runtimeThreshold, setRuntimeThreshold] = useState("0.65");
  const [runtimeRetryLimit, setRuntimeRetryLimit] = useState("3");
  const [runtimeTolerance, setRuntimeTolerance] = useState("0.05");
  const [savingRuntime, setSavingRuntime] = useState(false);

  useEffect(() => {
    void platformApi.runtimeSettings()
      .then((res) => {
        setRuntimeThreshold(String(res.conf_threshold));
        setRuntimeRetryLimit(String(res.retry_limit));
        setRuntimeTolerance(String(res.tolerance));
      })
      .catch(() => undefined);
  }, []);

  const handleSaveAll = async () => {
    updateSettings(draft);
    if (!canManageRuntimeSettings) return;
    setSavingRuntime(true);
    try {
      await Promise.all([
        platformApi.updateSystemSetting("ai_confidence_threshold", { setting_value: runtimeThreshold }),
        platformApi.updateSystemSetting("processing_retry_limit", { setting_value: runtimeRetryLimit }),
        platformApi.updateSystemSetting("ai_confidence_tolerance", { setting_value: runtimeTolerance }),
      ]);
      await queryClient.invalidateQueries({ queryKey: ["runtime-settings"] });
      showToast("Runtime AI processing settings saved.");
    } catch (failure) {
      showToast(failure instanceof Error ? failure.message : "Could not save runtime AI settings.", "error");
    } finally {
      setSavingRuntime(false);
    }
  };

  return <div className="page">
    <PageHeader eyebrow="system_settings · reference data" title="System Settings & Reference Data" description="Configure confidence thresholds, retry limits, model/export preferences, notifications, species references, and growth models." actions={canEditReferences ? <><Button variant="outline" onClick={()=>setAddingGrowthModel(true)}>Add Growth Model</Button><Button icon={<Plus size={16}/>} onClick={()=>setAddingSpecies(true)}>Add Species</Button></> : undefined} />
    <section className="settings-layout">
      <div className="panel settings-section">
        <div><span className="eyebrow">Dashboard</span><h2>Display preferences</h2></div>
        <label className="field"><span>Theme</span><select value={draft.theme} onChange={(e) => { const next = e.target.value as "light" | "dark"; setDraft({ ...draft, theme: next }); document.documentElement.dataset.theme = next; updateSettings({ ...settings, theme: next }); }}><option value="light">Light</option><option value="dark">Dark</option></select></label>
        <label className="field"><span>Default map layer</span><select value={draft.defaultMapLayer} onChange={(e) => setDraft({...draft,defaultMapLayer:e.target.value as typeof draft.defaultMapLayer})}>{["Site boundary","Monitoring plots","Tree points","Crown polygons","Species distribution","Canopy height","Tree density","Orthomosaic"].map((l) => <option key={l}>{l}</option>)}</select></label>
        <label className="toggle-row"><span><strong>Compact field view</strong><small>Reduce spacing for tablets</small></span><input type="checkbox" checked={draft.compactMode} onChange={(e) => setDraft({...draft,compactMode:e.target.checked})} /></label>
        <label className="toggle-row"><span><strong>Notifications</strong><small>Operational warnings and processing updates</small></span><input type="checkbox" checked={draft.notificationsEnabled} onChange={(e) => setDraft({...draft,notificationsEnabled:e.target.checked})} /></label>
      </div>
      <div className="panel settings-section">
        <div><span className="eyebrow">AI and exports</span><h2>YOLO26-Seg Runtime &amp; Analysis settings</h2></div>
        <label className="field"><span>UI Low-confidence highlight (%)</span><input type="number" min="1" max="99" value={draft.confidenceThreshold} onChange={(e) => setDraft({...draft,confidenceThreshold:Number(e.target.value)})} /></label>
        <label className="field"><span>Backend CONF_THRESHOLD (0.01 - 0.99, flag if &lt; threshold)</span><input disabled={!canManageRuntimeSettings} type="number" min="0.01" max="0.99" step="0.01" value={runtimeThreshold} onChange={(e) => setRuntimeThreshold(e.target.value)} /></label>
        <label className="field"><span>Processing Retry Limit (max attempts)</span><input disabled={!canManageRuntimeSettings} type="number" min="1" max="10" step="1" value={runtimeRetryLimit} onChange={(e) => setRuntimeRetryLimit(e.target.value)} /></label>
        <label className="field"><span>Determinism Confidence Tolerance</span><input disabled={!canManageRuntimeSettings} type="number" min="0" max="0.5" step="0.01" value={runtimeTolerance} onChange={(e) => setRuntimeTolerance(e.target.value)} /></label>
        <div className="detail-grid"><div><span>Segmentation &amp; Species</span><strong>YOLO26-Seg (yolo26_mangrove_seg)</strong></div><div><span>Height estimator</span><strong>CanopyFusion 1.5.3</strong></div><div><span>Threshold rule</span><strong>Flag &lt; {runtimeThreshold}</strong></div><div><span>Export CRS</span><strong>EPSG:4326</strong></div></div>
        <Button variant="outline" onClick={() => showToast("Model-version management opened.", "info")}>Manage Model Versions</Button>
      </div>
      <div className="settings-actions"><Button loading={savingRuntime} onClick={() => void handleSaveAll()}>Save Settings</Button></div>
    </section>
    <section className="panel table-panel"><div className="panel__header"><div><span className="eyebrow">mangrove_species · species_growth_models</span><h2>Mangrove species and growth references</h2></div>{canEditReferences && <div className="section-actions"><Button size="sm" variant="outline" onClick={()=>setAddingGrowthModel(true)}>Add Growth Model</Button><Button size="sm" icon={<Plus size={15} />} onClick={() => setAddingSpecies(true)}>Add Species</Button></div>}</div><div className="table-scroll"><table><thead><tr><th>Scientific name</th><th>Common / local name</th><th>Growth reference</th><th>Description</th><th>Status</th></tr></thead><tbody>{speciesReferences.map((s) => <tr key={s.id}><td><em className="scientific-name">{s.scientificName}</em></td><td>{s.commonName}<small className="table-subtext">{s.localName}</small></td><td>{s.growthRate} cm/year<small className="table-subtext">Regional height-growth model v1.2</small></td><td>{s.description}</td><td><StatusBadge status={s.active ? "active" : "inactive"} /></td></tr>)}</tbody></table></div></section><SpeciesFormModal open={addingSpecies} onClose={()=>setAddingSpecies(false)}/><GrowthModelFormModal open={addingGrowthModel} onClose={()=>setAddingGrowthModel(false)}/></div>;
}
