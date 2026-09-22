import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import type { FlightSession } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { RichTextEditor } from "../common/RichTextEditor";

interface FlightSessionFormModalProps {
  open: boolean;
  onClose: () => void;
}

const blank = {
  code: "",
  missionCode: "",
  droneId: "",
  plannedAltitude: "",
  notes: "",
};

export function FlightSessionFormModal({ open, onClose }: FlightSessionFormModalProps) {
  const { missions, drones, addFlightSession } = useApp();
  const { user } = useAuth();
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
      pilot: user?.id ?? "",
      takeoff: "",
      landing: "",
      plannedAltitude: altitude,
      averageAltitude: 0,
      startedAt: "",
      durationMinutes: 0,
      status: "planned",
      qualityStatus: "pending",
      waypoints: 0,
      environment: "Under Construction",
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
          <span>Planned altitude (m) <b>*</b></span>
          <input required min="1" type="number" value={form.plannedAltitude} onChange={(e) => set("plannedAltitude", e.target.value)} />
        </label>
        <div className="field field--wide">
          <span>Flight notes</span>
          <RichTextEditor
            ariaLabel="Flight notes"
            compact
            id="flight-notes"
            maxLength={10_000}
            onChange={(val) => set("notes", val)}
            placeholder="Operational weather remarks, battery state, GPS telemetry observations…"
            value={form.notes}
          />
        </div>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit">Create Flight Session</Button>
        </div>
      </form>
    </Modal>
  );
}
