import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { Sensor } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface SensorFormModalProps {
  open: boolean;
  onClose: () => void;
}

const blank = { name: "", type: "RGB camera" as Sensor["type"], model: "", serialNumber: "" };

export function SensorFormModal({ open, onClose }: SensorFormModalProps) {
  const { addSensor, drones } = useApp();
  const [form, setForm] = useState(blank);
  const [droneId, setDroneId] = useState("");
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm({ ...form, [key]: value });
  const close = () => {
    setForm(blank);
    setDroneId("");
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const sensor: Sensor = {
      id: `SNS-${Date.now().toString().slice(-6)}`,
      name: form.name,
      type: form.type,
      model: form.model,
      serialNumber: form.serialNumber,
      status: "active",
      calibrationStatus: "current",
      lastCalibrated: new Date().toISOString().slice(0, 10),
    };
    addSensor(sensor, droneId);
    close();
  };

  return (
    <Modal description="Register a payload or navigation sensor and its calibration requirements." onClose={close} open={open} title="Add Sensor">
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide"><span>Attached drone <b>*</b></span><select required value={droneId} onChange={(event)=>setDroneId(event.target.value)}><option value="">Select drone</option>{drones.map((drone)=><option key={drone.id} value={drone.id}>{drone.name}</option>)}</select></label>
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
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit">Add Sensor</Button>
        </div>
      </form>
    </Modal>
  );
}
