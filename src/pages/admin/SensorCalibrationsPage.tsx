import { CheckCircle2, FileText, Plus, ShieldCheck, Wrench, XCircle } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { hardwareApi, type CalibrationCreate, type CalibrationResource, type SensorResource } from "../../api/hardware";
import { AppToolbar } from "../../components/common/AppToolbar";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { TablePagination } from "../../components/common/TablePagination";
import { useApp } from "../../context/AppContext";

export function SensorCalibrationsPage() {
  const { showToast } = useApp();
  const [searchParams] = useSearchParams();
  const initialSensorId = searchParams.get("sensor") ?? "";

  const [calibrations, setCalibrations] = useState<CalibrationResource[]>([]);
  const [sensors, setSensors] = useState<SensorResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<CalibrationCreate & { sensor_id: string }>({
    sensor_id: initialSensorId,
    calibration_date: new Date().toISOString().slice(0, 10),
    calibration_method: "Software-assisted target calibration",
    calibration_file_path: "",
    calibration_notes: "",
    is_valid: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [cals, drones] = await Promise.all([
        hardwareApi.listCalibrations(),
        hardwareApi.listDrones(),
      ]);
      setCalibrations(cals);

      // Collect all sensors across drones
      const droneDetails = await Promise.all(
        drones.map((d) => hardwareApi.getDrone(d.drone_id).catch(() => null))
      );
      const allSensors = droneDetails.flatMap((d) => d?.sensors ?? []);
      setSensors(allSensors);

      if (!form.sensor_id && allSensors.length > 0) {
        setForm((prev) => ({ ...prev, sensor_id: allSensors[0].sensor_id }));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load calibrations.");
    } finally {
      setLoading(false);
    }
  }, [form.sensor_id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.sensor_id) {
      showToast("Please select a sensor to record calibration.", "error");
      return;
    }
    setSaving(true);
    try {
      await hardwareApi.createCalibration(form.sensor_id, {
        calibration_date: form.calibration_date,
        calibration_method: form.calibration_method,
        calibration_file_path: form.calibration_file_path || undefined,
        calibration_notes: form.calibration_notes || undefined,
        is_valid: form.is_valid,
      });
      showToast("Sensor calibration successfully recorded.", "success");
      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to record calibration.", "error");
    } finally {
      setSaving(false);
    }
  };

  const filtered = calibrations.filter((item) => {
    const text = `${item.sensor_name ?? ""} ${item.sensor_id} ${item.calibration_method} ${item.calibration_notes ?? ""}`.toLowerCase();
    return text.includes(query.toLowerCase());
  });

  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="page sensor-calibrations-page">
      <PageHeader
        eyebrow="Hardware & Telemetry"
        title="Sensor Calibrations"
        description="Review calibration records, sensor accuracy standards, and verification certificates."
        actions={
          <Button icon={<Plus size={16} />} onClick={() => setModalOpen(true)}>
            Record calibration
          </Button>
        }
      />

      <AppToolbar
        onSearchChange={(val) => {
          setQuery(val);
          setPage(1);
        }}
        searchPlaceholder="Search by sensor, method, or notes…"
        searchValue={query}
      />

      {error ? (
        <section className="enterprise-error" role="alert">
          <div>
            <strong>Calibration records could not be loaded</strong>
            <p>{error}</p>
          </div>
          <Button onClick={() => void loadData()} size="sm" variant="outline">
            Retry
          </Button>
        </section>
      ) : null}

      <section className="panel table-panel">
        <div className="panel__header">
          <div>
            <h2>Calibration registry</h2>
            <p>Historical sensor alignment checks and validity status.</p>
          </div>
          <span>{filtered.length} records</span>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Sensor</th>
                <th>Calibration Date</th>
                <th>Method</th>
                <th>Status</th>
                <th>File / Notes</th>
                <th>Recorded At</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6}>
                    <LoadingState compact label="Loading sensor calibrations…" rows={4} />
                  </td>
                </tr>
              ) : visible.length > 0 ? (
                visible.map((cal) => {
                  const sensor = sensors.find((s) => s.sensor_id === cal.sensor_id);
                  return (
                    <tr key={cal.calibration_id}>
                      <td>
                        <strong>{cal.sensor_name || sensor?.sensor_name || "Sensor"}</strong>
                        <small className="table-subtext">
                          {sensor ? `${sensor.sensor_type} · ${sensor.model ?? "Model N/A"}` : cal.sensor_id}
                        </small>
                      </td>
                      <td>{cal.calibration_date}</td>
                      <td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <Wrench size={14} style={{ color: "var(--text-muted)" }} />
                          {cal.calibration_method}
                        </span>
                      </td>
                      <td>
                        {cal.is_valid ? (
                          <span className="badge badge--success" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <CheckCircle2 size={12} /> Valid
                          </span>
                        ) : (
                          <span className="badge badge--danger" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <XCircle size={12} /> Invalid / Expired
                          </span>
                        )}
                      </td>
                      <td>
                        {cal.calibration_notes || "—"}
                        {cal.calibration_file_path && (
                          <small className="table-subtext" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <FileText size={12} /> {cal.calibration_file_path}
                          </small>
                        )}
                      </td>
                      <td>{cal.created_at ? new Date(cal.created_at).toLocaleDateString() : "—"}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      compact
                      description="No calibration records found. Record a calibration using the action button above."
                      title="No calibrations recorded"
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          onPageChange={setPage}
          onPageSizeChange={(s) => {
            setPageSize(s);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          total={filtered.length}
        />
      </section>

      <Modal
        description="Record laboratory or field calibration results for a registered drone sensor."
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        open={modalOpen}
        title="Record Sensor Calibration"
      >
        <form className="form-grid" onSubmit={handleSubmit}>
          <label className="field field--wide">
            <span>
              Target sensor <b>*</b>
            </span>
            <select
              aria-label="Target sensor"
              onChange={(e) => setForm({ ...form, sensor_id: e.target.value })}
              required
              value={form.sensor_id}
            >
              <option value="">Select sensor</option>
              {sensors.map((s) => (
                <option key={s.sensor_id} value={s.sensor_id}>
                  {s.sensor_name} ({s.sensor_type} {s.model ? `· ${s.model}` : ""})
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>
              Calibration date <b>*</b>
            </span>
            <input
              aria-label="Calibration date"
              onChange={(e) => setForm({ ...form, calibration_date: e.target.value })}
              required
              type="date"
              value={form.calibration_date}
            />
          </label>

          <label className="field">
            <span>
              Calibration method <b>*</b>
            </span>
            <input
              aria-label="Calibration method"
              maxLength={100}
              onChange={(e) => setForm({ ...form, calibration_method: e.target.value })}
              placeholder="e.g. Checkerboard optical, GPS/IMU zero-baseline"
              required
              value={form.calibration_method}
            />
          </label>

          <label className="field field--wide">
            <span>Calibration file path / URI</span>
            <input
              aria-label="Calibration file path"
              maxLength={500}
              onChange={(e) => setForm({ ...form, calibration_file_path: e.target.value })}
              placeholder="e.g. calibrations/2026/sony-rgb-01.xml"
              value={form.calibration_file_path}
            />
          </label>

          <label className="field field--wide">
            <span>Calibration notes</span>
            <textarea
              aria-label="Calibration notes"
              onChange={(e) => setForm({ ...form, calibration_notes: e.target.value })}
              placeholder="Observer notes, ambient temperature, focal variance, residual RMSE…"
              rows={3}
              value={form.calibration_notes}
            />
          </label>

          <div className="field field--wide" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input
              checked={form.is_valid}
              id="is_valid_cal"
              onChange={(e) => setForm({ ...form, is_valid: e.target.checked })}
              type="checkbox"
            />
            <label htmlFor="is_valid_cal" style={{ cursor: "pointer", fontWeight: 600 }}>
              Calibration meets operational standards and is currently valid
            </label>
          </div>

          <div className="modal-actions field--wide">
            <Button disabled={saving} onClick={() => setModalOpen(false)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button icon={<ShieldCheck size={16} />} loading={saving} type="submit">
              Save calibration
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
