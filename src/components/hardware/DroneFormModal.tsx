import { Check } from "lucide-react";
import { useState, useEffect, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { Drone } from "../../types";
import { Button } from "../common/Button";
import { AppFormField, AppFormGrid, AppInput, AppSelect } from "../common/AppForm";
import { ImageUploadField } from "../common/ImageUploadField";
import { Modal } from "../common/Modal";

interface DroneFormModalProps {
  open: boolean;
  drone?: Drone | null;
  onClose: () => void;
}

const blank = {
  name: "",
  model: "",
  serialNumber: "",
  status: "available" as Drone["status"],
  sensors: "",
  image_path: "",
};

export function DroneFormModal({ open, drone, onClose }: DroneFormModalProps) {
  const { addDrone, updateDrone, sensors: registeredSensors } = useApp();
  const [form, setForm] = useState(blank);
  const [selectedSensorNames, setSelectedSensorNames] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = Boolean(drone);

  useEffect(() => {
    if (drone) {
      setForm({
        name: drone.name,
        model: drone.model,
        serialNumber: drone.serialNumber,
        status: drone.status,
        sensors: "",
        image_path: drone.imagePath || "",
      });
      setSelectedSensorNames(drone.sensors || []);
    } else {
      setForm(blank);
      setSelectedSensorNames([]);
    }
    setError(null);
  }, [drone, open]);

  const set = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const close = () => {
    if (submitting) return;
    setForm(blank);
    setSelectedSensorNames([]);
    setError(null);
    onClose();
  };

  const toggleSensor = (sensorName: string) => {
    setSelectedSensorNames((prev) =>
      prev.includes(sensorName) ? prev.filter((n) => n !== sensorName) : [...prev, sensorName],
    );
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const manualSensors = form.sensors.split(",").map((s) => s.trim()).filter(Boolean);
    const combinedSensors = Array.from(new Set([...selectedSensorNames, ...manualSensors]));

    const payload: Drone = {
      id: drone ? drone.id : `DRN-${Date.now().toString().slice(-6)}`,
      name: form.name.trim(),
      model: form.model.trim(),
      serialNumber: form.serialNumber.trim(),
      status: form.status,
      battery: drone ? drone.battery : 100,
      cycleCount: drone ? drone.cycleCount : 0,
      availability: form.status === "available" ? "Mission-ready" : "Unavailable",
      calibrationStatus: drone ? drone.calibrationStatus : "current",
      sensors: combinedSensors,
      flightHours: drone ? drone.flightHours : 0,
      lastSync: drone ? drone.lastSync : "Just registered",
      imagePath: form.image_path || undefined,
    };

    setSubmitting(true);
    setError(null);
    try {
      if (isEdit) {
        await updateDrone(payload);
      } else {
        await addDrone(payload);
      }
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save drone.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      description={
        isEdit
          ? "Update aircraft specifications, maintenance status, and attached sensor payloads."
          : "Register an aircraft for mission assignment and maintenance tracking."
      }
      onClose={close}
      open={open}
      title={isEdit ? `Edit Drone · ${drone?.name}` : "Register Drone"}
    >
      {error ? <p className="auth-error">{error}</p> : null}
      <form onSubmit={(e) => void submit(e)}>
        <AppFormGrid>
          <AppFormField className="field--wide" htmlFor="drone-name" label="Drone name">
            <AppInput id="drone-name" required value={form.name} onChange={(e) => set("name", e.target.value)} />
          </AppFormField>
          <AppFormField htmlFor="drone-model" label="Model">
            <AppInput id="drone-model" required value={form.model} onChange={(e) => set("model", e.target.value)} />
          </AppFormField>
          <AppFormField htmlFor="drone-serial" label="Serial number">
            <AppInput id="drone-serial" required value={form.serialNumber} onChange={(e) => set("serialNumber", e.target.value)} />
          </AppFormField>
          <AppFormField htmlFor="drone-status" label="Availability">
            <AppSelect id="drone-status" value={form.status} onChange={(e) => set("status", e.target.value as Drone["status"])}>
              <option value="available">Available</option>
              <option value="maintenance">Maintenance</option>
              <option value="retired">Retired</option>
            </AppSelect>
          </AppFormField>
          <div className="field field--wide">
            <ImageUploadField
              id="drone-image"
              label="Aircraft photo"
              uploadType="drone"
              value={form.image_path}
              onChange={(path) => set("image_path", path)}
              helperText="Drag & drop aircraft photo (PNG, JPG, or WebP up to 10MB)"
            />
          </div>
          {registeredSensors.length > 0 && (
            <div className="field field--wide">
              <span style={{ fontSize: 13, fontWeight: 600, display: "block", marginBottom: 6 }}>
                Attach available sensors
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {registeredSensors.map((s) => {
                  const checked = selectedSensorNames.includes(s.name);
                  return (
                    <label
                      key={s.id}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "6px 12px",
                        background: checked ? "var(--primary-soft)" : "var(--surface-muted)",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-md)",
                        cursor: "pointer",
                        fontSize: 12,
                      }}
                    >
                      <input type="checkbox" checked={checked} onChange={() => toggleSensor(s.name)} />
                      <span>
                        {s.name} ({s.type})
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
          <AppFormField className="field--wide" helperText="Separate additional sensors with commas." htmlFor="drone-sensors" label="Additional custom sensors" optional>
            <AppInput id="drone-sensors" value={form.sensors} onChange={(e) => set("sensors", e.target.value)} placeholder="Custom thermal camera, Zenmuse P1" />
          </AppFormField>
          <div className="modal-actions field--wide">
            <Button disabled={submitting} type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button loading={submitting} icon={<Check size={16} />} type="submit">
              {isEdit ? "Save Changes" : "Register Drone"}
            </Button>
          </div>
        </AppFormGrid>
      </form>
    </Modal>
  );
}
