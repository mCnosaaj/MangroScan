import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { ValidationSession } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface ValidationSessionFormModalProps {
  open: boolean;
  onClose: () => void;
}

const blank = { site: "", missionCode: "", plot: "", validatedBy: "", method: "Transect and GNSS matching", date: "" };

export function ValidationSessionFormModal({ open, onClose }: ValidationSessionFormModalProps) {
  const { missions, addValidationSession } = useApp();
  const [form, setForm] = useState(blank);
  const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });
  const close = () => {
    setForm(blank);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const session: ValidationSession = {
      id: `VAL-${Date.now().toString().slice(-8)}`,
      site: form.site,
      missionCode: form.missionCode,
      plot: form.plot,
      validatedBy: form.validatedBy,
      method: form.method,
      date: form.date,
      groundTruthRecords: 0,
      matched: 0,
      falsePositive: 0,
      falseNegative: 0,
      corrected: 0,
      status: "in_review",
    };
    addValidationSession(session);
    close();
  };

  return (
    <Modal
      description="Schedule ground-truth collection and AI-result comparison for a monitoring plot."
      onClose={close}
      open={open}
      title="Create Validation Session"
    >
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>Mission <b>*</b></span>
          <select
            required
            value={form.missionCode}
            onChange={(e) => {
              const mission = missions.find((m) => m.code === e.target.value);
              setForm({ ...form, missionCode: e.target.value, site: mission?.siteName ?? form.site });
            }}
          >
            <option value="">Select mission</option>
            {missions.map((m) => (
              <option key={m.id} value={m.code}>{m.code} · {m.title}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Monitoring plot <b>*</b></span>
          <input required value={form.plot} onChange={(e) => set("plot", e.target.value)} placeholder="NBB-P03" />
        </label>
        <label className="field">
          <span>Validator <b>*</b></span>
          <input required value={form.validatedBy} onChange={(e) => set("validatedBy", e.target.value)} />
        </label>
        <label className="field">
          <span>Validation method</span>
          <select value={form.method} onChange={(e) => set("method", e.target.value)}>
            <option>Transect and GNSS matching</option>
            <option>Plot census</option>
            <option>Targeted low-confidence review</option>
            <option>Canopy height measurement</option>
          </select>
        </label>
        <label className="field">
          <span>Validation date <b>*</b></span>
          <input required type="date" value={form.date} onChange={(e) => set("date", e.target.value)} />
        </label>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit">Create Validation Session</Button>
        </div>
      </form>
    </Modal>
  );
}
