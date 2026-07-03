import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { FlightSession } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface FlightSessionFormModalProps {
  open: boolean;
  onClose: () => void;
}

const blank = {
  code: "",
  missionCode: "",
  droneId: "",
  pilot: "",
  takeoff: "",
  landing: "",
  plannedAltitude: "",
  startedAt: "",
  environment: "",
  notes: "",
};

export function FlightSessionFormModal({ open, onClose }: FlightSessionFormModalProps) {
  const { missions, drones, addFlightSession } = useApp();
  const [form, setForm] = useState(blank);
  const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });
  const close = () => {
    setForm(blank);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const altitude = Number(form.plannedAltitude) || 0;
    const session: FlightSession = {
      id: `flight-${Date.now()}`,
      code: form.code,
      missionCode: form.missionCode,
      droneId: form.droneId,
      pilot: form.pilot,
      takeoff: form.takeoff,
      landing: form.landing,
      plannedAltitude: altitude,
      averageAltitude: 0,
      startedAt: form.startedAt,
      durationMinutes: 0,
      status: "planned",
      qualityStatus: "pending",
      waypoints: 0,
      environment: form.environment,
      notes: form.notes,
      checklistPassed: false,
    };
    addFlightSession(session);
    close();
  };

  return (
    <Modal description="Create a sortie under an approved MangroScan survey mission." onClose={close} open={open} size="lg" title="Add Flight Session">
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>Mission <b>*</b></span>
          <select required value={form.missionCode} onChange={(e) => set("missionCode", e.target.value)}>
            <option value="">Select mission</option>
            {missions.map((m) => (
              <option key={m.id} value={m.code}>{m.code} · {m.title}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Flight code <b>*</b></span>
          <input required placeholder="FLT-2026-XXX" value={form.code} onChange={(e) => set("code", e.target.value)} />
        </label>
        <label className="field">
          <span>Assigned drone <b>*</b></span>
          <select required value={form.droneId} onChange={(e) => set("droneId", e.target.value)}>
            <option value="">Select drone</option>
            {drones.map((d) => (
              <option key={d.id} value={d.id}>{d.name} · {d.model}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Pilot <b>*</b></span>
          <input required value={form.pilot} onChange={(e) => set("pilot", e.target.value)} />
        </label>
        <label className="field">
          <span>Planned altitude (m) <b>*</b></span>
          <input required min="1" type="number" value={form.plannedAltitude} onChange={(e) => set("plannedAltitude", e.target.value)} />
        </label>
        <label className="field">
          <span>Planned start <b>*</b></span>
          <input required type="datetime-local" value={form.startedAt} onChange={(e) => set("startedAt", e.target.value)} />
        </label>
        <label className="field">
          <span>Takeoff coordinates</span>
          <input value={form.takeoff} onChange={(e) => set("takeoff", e.target.value)} placeholder="lat, lng" />
        </label>
        <label className="field">
          <span>Landing coordinates</span>
          <input value={form.landing} onChange={(e) => set("landing", e.target.value)} placeholder="lat, lng" />
        </label>
        <label className="field field--wide">
          <span>Environment conditions</span>
          <input value={form.environment} onChange={(e) => set("environment", e.target.value)} placeholder="Wind 9 km/h · 29°C · visibility good" />
        </label>
        <label className="field field--wide">
          <span>Flight notes</span>
          <textarea rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </label>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit">Create Flight Session</Button>
        </div>
      </form>
    </Modal>
  );
}
