import { Check } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { Sensor } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface SensorFormModalProps {
  open: boolean;
  onClose: () => void;
  sensor?: Sensor | null;
  initialDroneId?: string;
}

const blank = { name: "", type: "RGB camera" as Sensor["type"], model: "", serialNumber: "", status: "active", calibrationStatus: "current" };

export function SensorFormModal({ open, onClose, sensor, initialDroneId = "" }: SensorFormModalProps) {
  const { addSensor, updateSensor, drones } = useApp();
  const [form, setForm] = useState(blank);
  const [droneId, setDroneId] = useState(initialDroneId);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (sensor) {
      setForm({
        name: sensor.name,
        type: sensor.type,
        model: sensor.model,
        serialNumber: sensor.serialNumber,
        status: sensor.status,
        calibrationStatus: sensor.calibrationStatus,
      });
      setDroneId(initialDroneId);
    } else {
      setForm(blank);
      setDroneId(initialDroneId || (drones[0]?.id ?? ""));
    }
  }, [sensor, initialDroneId, drones, open]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm({ ...form, [key]: value });
  const close = () => {
    setForm(blank);
    setDroneId("");
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      if (sensor) {
        await updateSensor({
          ...sensor,
          name: form.name,
          type: form.type,
          model: form.model,
          serialNumber: form.serialNumber,
          status: form.status,
          calibrationStatus: form.calibrationStatus,
        });
      } else {
        const newSensor: Sensor = {
          id: `SNS-${Date.now().toString().slice(-6)}`,
          name: form.name,
          type: form.type,
          model: form.model,
          serialNumber: form.serialNumber,
          status: form.status,
          calibrationStatus: form.calibrationStatus,
          lastCalibrated: new Date().toISOString().slice(0, 10),
        };
        await addSensor(newSensor, droneId);
      }
      close();
    } finally {
      setIsSubmitting(false);
    }
  };

  const isEdit = Boolean(sensor);

  return (
    <Modal
      description={isEdit ? "Update sensor metadata, serial number, and status." : "Register a payload or navigation sensor and its calibration requirements."}
      onClose={close}
      open={open}
      title={isEdit ? "Edit Sensor" : "Add Sensor"}
    >
      <form className="form-grid" onSubmit={submit}>
        {!isEdit && (
          <label className="field field--wide">
            <span>Attached drone <b>*</b></span>
            <select required value={droneId} onChange={(event) => setDroneId(event.target.value)}>
              <option value="">Select drone</option>
              {drones.map((drone) => (
                <option key={drone.id} value={drone.id}>{drone.name}</option>
              ))}
            </select>
          </label>
        )}
        <label className="field field--wide">
          <span>Sensor name <b>*</b></span>
          <input required value={form.name} onChange={(e) => set("name", e.target.value)} />
        </label>
        <label className="field">
          <span>Sensor type</span>
          <select value={form.type} onChange={(e) => set("type", e.target.value as Sensor["type"])}>
            <option value="RGB camera">RGB camera</option>
            <option value="LiDAR">LiDAR</option>
            <option value="Depth">Depth</option>
            <option value="GPS/IMU">GPS/IMU</option>
          </select>
        </label>
        <label className="field">
          <span>Model <b>*</b></span>
          <input required value={form.model} onChange={(e) => set("model", e.target.value)} />
        </label>
        <label className="field">
          <span>Serial number <b>*</b></span>
          <input required value={form.serialNumber} onChange={(e) => set("serialNumber", e.target.value)} />
        </label>
        {isEdit && (
          <label className="field">
            <span>Status</span>
            <select value={form.status} onChange={(e) => set("status", e.target.value)}>
              <option value="active">Active</option>
              <option value="calibrating">Calibrating</option>
              <option value="maintenance">Maintenance</option>
              <option value="retired">Retired</option>
            </select>
          </label>
        )}
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close} disabled={isSubmitting}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : isEdit ? "Save Changes" : "Add Sensor"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
