import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { Report } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface ReportFormModalProps {
  open: boolean;
  onClose: () => void;
}

const ALL_FORMATS = ["PDF", "CSV", "Excel", "GeoJSON", "KML"];
const blank = { title: "", type: "Monitoring summary report", audience: "", missionCode: "", formats: [] as string[] };

export function ReportFormModal({ open, onClose }: ReportFormModalProps) {
  const { missions, addReport } = useApp();
  const [form, setForm] = useState(blank);
  const set = (key: "title" | "type" | "audience" | "missionCode", value: string) => setForm({ ...form, [key]: value });
  const toggleFormat = (format: string) =>
    setForm((current) => ({
      ...current,
      formats: current.formats.includes(format) ? current.formats.filter((f) => f !== format) : [...current.formats, format],
    }));
  const close = () => {
    setForm(blank);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const report: Report = {
      id: `RPT-${Date.now().toString().slice(-6)}`,
      title: form.title,
      type: form.type,
      audience: form.audience,
      missionCode: form.missionCode,
      status: "draft",
      generatedAt: new Date().toISOString().slice(0, 10),
      formats: form.formats.length ? form.formats : ["PDF"],
    };
    addReport(report);
    close();
  };

  return (
    <Modal description="Configure a presentation-ready monitoring output for project stakeholders." onClose={close} open={open} title="Generate Report">
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>Report title <b>*</b></span>
          <input required value={form.title} onChange={(e) => set("title", e.target.value)} />
        </label>
        <label className="field">
          <span>Report type</span>
          <select value={form.type} onChange={(e) => set("type", e.target.value)}>
            <option>Monitoring summary report</option>
            <option>Validation report</option>
            <option>Species classification report</option>
            <option>Mission summary report</option>
            <option>Environmental assessment report</option>
          </select>
        </label>
        <label className="field">
          <span>Mission <b>*</b></span>
          <select required value={form.missionCode} onChange={(e) => set("missionCode", e.target.value)}>
            <option value="">Select mission</option>
            {missions.map((m) => (
              <option key={m.id} value={m.code}>{m.code} · {m.title}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Audience</span>
          <input value={form.audience} onChange={(e) => set("audience", e.target.value)} placeholder="LGU / DENR" />
        </label>
        <div className="field field--wide">
          <span>Export formats</span>
          <div className="select-card-grid">
            {ALL_FORMATS.map((format) => (
              <label className={`select-card ${form.formats.includes(format) ? "selected" : ""}`} key={format}>
                <input checked={form.formats.includes(format)} type="checkbox" onChange={() => toggleFormat(format)} />
                <span className="choice-card__box"><Check size={13} /></span>
                <span><strong>{format}</strong></span>
              </label>
            ))}
          </div>
        </div>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit">Generate Report</Button>
        </div>
      </form>
    </Modal>
  );
}
