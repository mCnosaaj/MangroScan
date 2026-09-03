import { ClipboardCheck, Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import { hardwareApi, type SensorCalibrationResource } from "../../api/hardware";
import { AppCheckbox, AppDatePicker, AppFormField, AppInput, AppSelect, AppTextarea } from "../../components/common/AppForm";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useApp } from "../../context/AppContext";
import { formatDate } from "../../utils/date";

type ValidityFilter = "" | "1" | "0";

const today = new Date().toISOString().slice(0, 10);
const emptyForm = {
  sensor_id: "",
  calibration_date: today,
  calibration_method: "",
  calibration_notes: "",
  is_valid: true,
};

function failureMessage(failure: unknown, fallback: string): string {
  if (!(failure instanceof Error)) return fallback;
  const requestId = failure instanceof ApiError ? failure.requestId : undefined;
  return `${failure.message}${requestId ? ` Request ID: ${requestId}` : ""}`;
}

function sensorType(value: string): string {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function SensorCalibrationsPage() {
  const { sensors } = useApp();
  const [records, setRecords] = useState<SensorCalibrationResource[]>([]);
  const [sensorFilter, setSensorFilter] = useState("");
  const [validityFilter, setValidityFilter] = useState<ValidityFilter>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = await hardwareApi.listCalibrations({
        per_page: 100,
        sensor_id: sensorFilter || undefined,
        is_valid: validityFilter || undefined,
      });
      setRecords(next);
    } catch (failure) {
      setError(failureMessage(failure, "Calibration history could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [sensorFilter, validityFilter]);

  useEffect(() => { void load(); }, [load]);

  const openCreate = () => {
    setForm({ ...emptyForm, sensor_id: sensors[0]?.id ?? "" });
    setNotice("");
    setModalOpen(true);
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.sensor_id) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await hardwareApi.createCalibration(form.sensor_id, {
        calibration_date: form.calibration_date,
        calibration_method: form.calibration_method.trim(),
        calibration_notes: form.calibration_notes.trim() || undefined,
        is_valid: form.is_valid,
      });
      setModalOpen(false);
      setForm(emptyForm);
      setNotice("The calibration record was saved with audit history.");
      await load();
    } catch (failure) {
      setError(failureMessage(failure, "The calibration record could not be created."));
    } finally {
      setSaving(false);
    }
  };

  const metrics = useMemo(() => {
    const valid = records.filter((record) => record.is_valid).length;
    const coveredSensors = new Set(records.map((record) => record.sensor_id)).size;
    return { valid, invalid: records.length - valid, coveredSensors };
  }, [records]);

  return <div className="page sensor-calibrations-page">
    <PageHeader
      eyebrow="Hardware quality assurance"
      title="Sensor Calibrations"
      description="Review tenant-scoped calibration history and record verified calibration outcomes through the Laravel API. Existing records remain immutable."
      actions={<><Button icon={<RefreshCw size={16}/>} onClick={() => void load()} variant="outline">Refresh</Button><Button disabled={!sensors.length} icon={<Plus size={16}/>} onClick={openCreate}>Record calibration</Button></>}
    />

    {error ? <section className="enterprise-error" role="alert"><div><strong>Calibration workflow needs attention</strong><p>{error}</p></div></section> : null}
    {notice ? <section className="success-message" aria-live="polite">{notice}</section> : null}

    <section className="enterprise-metric-grid">
      <article className="enterprise-metric-card"><span>Records</span><strong>{records.length}</strong><p>Matching the current filters</p></article>
      <article className="enterprise-metric-card"><span>Valid outcomes</span><strong>{metrics.valid}</strong><p>Approved calibration results</p></article>
      <article className="enterprise-metric-card"><span>Invalid outcomes</span><strong>{metrics.invalid}</strong><p>Require investigation or recalibration</p></article>
      <article className="enterprise-metric-card"><span>Sensors covered</span><strong>{metrics.coveredSensors}</strong><p>With calibration history in this view</p></article>
    </section>

    <section className="panel toolbar" aria-label="Calibration filters">
      <label className="toolbar__select"><span>Sensor</span><select onChange={(event) => setSensorFilter(event.target.value)} value={sensorFilter}><option value="">All sensors</option>{sensors.map((sensor) => <option key={sensor.id} value={sensor.id}>{sensor.name} · {sensor.type}</option>)}</select></label>
      <label className="toolbar__select"><span>Outcome</span><select onChange={(event) => setValidityFilter(event.target.value as ValidityFilter)} value={validityFilter}><option value="">All outcomes</option><option value="1">Valid</option><option value="0">Invalid</option></select></label>
    </section>

    {loading && !records.length ? <LoadingState label="Loading sensor calibration history" rows={6}/> : <section className="panel table-panel">
      <div className="panel__header"><div><span className="eyebrow">calibration history</span><h2>Recorded outcomes</h2><p>Newest calibration dates are shown first.</p></div><span>{records.length} records</span></div>
      <div className="table-scroll"><table><thead><tr><th>Date</th><th>Sensor / aircraft</th><th>Method</th><th>Outcome</th><th>Evidence</th><th>Notes</th></tr></thead><tbody>
        {records.map((record) => <tr key={record.calibration_id}><td><strong>{formatDate(record.calibration_date)}</strong><small className="table-subtext">Recorded {formatDate(record.created_at)}</small></td><td><strong>{record.sensor?.sensor_name ?? record.sensor_id}</strong><small className="table-subtext">{record.sensor ? sensorType(record.sensor.sensor_type) : "Sensor details unavailable"}{record.sensor?.drone?.drone_name ? ` · ${record.sensor.drone.drone_name}` : ""}</small></td><td>{record.calibration_method}</td><td><StatusBadge status={record.is_valid ? "valid" : "invalid"}/></td><td>{record.has_calibration_file ? "Recorded privately" : "None recorded"}</td><td>{record.calibration_notes || "—"}</td></tr>)}
        {!records.length ? <tr><td colSpan={6}><EmptyState compact icon={ClipboardCheck} title="No calibration records" description={sensorFilter || validityFilter ? "No calibration records match these filters." : "Create the first immutable calibration record for a registered sensor."} action={!sensorFilter && !validityFilter && sensors.length ? <Button onClick={openCreate} size="sm">Record calibration</Button> : undefined}/></td></tr> : null}
      </tbody></table></div>
    </section>}

    {!sensors.length ? <section className="contextual-empty"><strong>No registered sensors are available</strong><p>Attach a sensor to a drone before recording a calibration.</p></section> : null}

    <Modal description="Record a dated calibration result. Corrections are added as new records so audit history is preserved." onClose={() => { if (!saving) setModalOpen(false); }} open={modalOpen} title="New sensor calibration">
      <form className="form-grid" onSubmit={create}>
        <AppFormField className="field--wide" htmlFor="calibration-sensor" label="Sensor"><AppSelect id="calibration-sensor" onChange={(event) => setForm({ ...form, sensor_id: event.target.value })} required value={form.sensor_id}><option value="">Select sensor</option>{sensors.map((sensor) => <option key={sensor.id} value={sensor.id}>{sensor.name} · {sensor.type}{sensor.serialNumber ? ` · ${sensor.serialNumber}` : ""}</option>)}</AppSelect></AppFormField>
        <AppFormField htmlFor="calibration-date" label="Calibration date"><AppDatePicker id="calibration-date" max={today} onChange={(event) => setForm({ ...form, calibration_date: event.target.value })} required value={form.calibration_date}/></AppFormField>
        <AppFormField htmlFor="calibration-method" label="Method"><AppInput id="calibration-method" maxLength={100} onChange={(event) => setForm({ ...form, calibration_method: event.target.value })} placeholder="e.g. Manufacturer reference target" required value={form.calibration_method}/></AppFormField>
        <AppFormField className="field--wide" htmlFor="calibration-notes" label="Notes" optional><AppTextarea id="calibration-notes" onChange={(event) => setForm({ ...form, calibration_notes: event.target.value })} placeholder="Checks completed, observed variance, or follow-up required" rows={4} value={form.calibration_notes}/></AppFormField>
        <AppCheckbox checked={form.is_valid} className="field--wide" label="Calibration passed validation and is valid for use" onChange={(event) => setForm({ ...form, is_valid: event.target.checked })}/>
        <div className="modal-actions field--wide"><Button onClick={() => setModalOpen(false)} type="button" variant="ghost">Cancel</Button><Button loading={saving} type="submit">Save calibration</Button></div>
      </form>
    </Modal>
  </div>;
}
