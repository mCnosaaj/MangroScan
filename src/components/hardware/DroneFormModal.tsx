import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { Drone } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface DroneFormModalProps {
  open: boolean;
  onClose: () => void;
}

const blank = { name: "", model: "", serialNumber: "", status: "available" as Drone["status"], sensors: "" };

export function DroneFormModal({ open, onClose }: DroneFormModalProps) {
  const { addDrone } = useApp();
  const [form, setForm] = useState(blank);
  const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });
  const close = () => {
    setForm(blank);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const drone: Drone = {
      id: `DRN-${Date.now().toString().slice(-6)}`,
      name: form.name,
      model: form.model,
      serialNumber: form.serialNumber,
      status: form.status,
      battery: 100,
      cycleCount: 0,
      availability: form.status === "available" ? "Mission-ready" : "Unavailable",
      calibrationStatus: "current",
      sensors: form.sensors.split(",").map((s) => s.trim()).filter(Boolean),
      flightHours: 0,
      lastSync: "Just registered",
    };
    addDrone(drone);
    close();
  };

  return (
    <Modal description="Register an aircraft for mission assignment and maintenance tracking." onClose={close} open={open} title="Add Drone">
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>Drone name <b>*</b></span>
          <input required value={form.name} onChange={(e) => set("name", e.target.value)} />
        </label>
        <label className="field">
          <span>Model <b>*</b></span>
          <input required value={form.model} onChange={(e) => set("model", e.target.value)} />
        </label>
        <label className="field">
          <span>Serial number <b>*</b></span>
          <input required value={form.serialNumber} onChange={(e) => set("serialNumber", e.target.value)} />
        </label>
        <label className="field">
          <span>Availability</span>
          <select value={form.status} onChange={(e) => set("status", e.target.value as Drone["status"])}>
            <option value="available">Available</option>
            <option value="maintenance">Maintenance</option>
            <option value="charging">Charging</option>
            <option value="retired">Retired</option>
          </select>
        </label>
        <label className="field field--wide">
          <span>Sensors (comma-separated)</span>
          <input value={form.sensors} onChange={(e) => set("sensors", e.target.value)} placeholder="Zenmuse L2 LiDAR, RGB mapping camera" />
        </label>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit">Add Drone</Button>
        </div>
      </form>
    </Modal>
  );
}
