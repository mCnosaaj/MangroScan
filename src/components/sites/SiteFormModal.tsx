import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { SurveySite } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface SiteFormModalProps {
  open: boolean;
  onClose: () => void;
}

const blank = {
  name: "",
  code: "",
  barangay: "",
  city: "",
  province: "",
  environmentType: "Estuarine mangrove",
  areaHectares: "",
  monitoringPlots: "",
  accessNotes: "",
  accessPermission: "",
  status: "active" as SurveySite["status"],
  latitude: "",
  longitude: "",
};

export function SiteFormModal({ open, onClose }: SiteFormModalProps) {
  const { addSite } = useApp();
  const [form, setForm] = useState(blank);
  const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });
  const close = () => {
    setForm(blank);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const site: SurveySite = {
      id: `site-${Date.now()}`,
      code: form.code,
      name: form.name,
      barangay: form.barangay,
      city: form.city,
      province: form.province,
      areaHectares: Number(form.areaHectares) || 0,
      environmentType: form.environmentType,
      boundaryDefined: false,
      monitoringPlots: Number(form.monitoringPlots) || 0,
      accessNotes: form.accessNotes,
      accessPermission: form.accessPermission,
      status: form.status,
      latitude: form.latitude ? Number(form.latitude) : undefined,
      longitude: form.longitude ? Number(form.longitude) : undefined,
    };
    addSite(site);
    close();
  };

  return (
    <Modal
      description="Register a monitoring area before planning drone missions and field validation."
      onClose={close}
      open={open}
      size="lg"
      title="Add Survey Site"
    >
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>Site name <b>*</b></span>
          <input required value={form.name} onChange={(e) => set("name", e.target.value)} />
        </label>
        <label className="field">
          <span>Site code <b>*</b></span>
          <input required placeholder="SIT-XXX-01" value={form.code} onChange={(e) => set("code", e.target.value)} />
        </label>
        <label className="field">
          <span>Province <b>*</b></span>
          <input required value={form.province} onChange={(e) => set("province", e.target.value)} />
        </label>
        <label className="field">
          <span>City / Municipality <b>*</b></span>
          <input required value={form.city} onChange={(e) => set("city", e.target.value)} />
        </label>
        <label className="field">
          <span>Barangay <b>*</b></span>
          <input required value={form.barangay} onChange={(e) => set("barangay", e.target.value)} />
        </label>
        <label className="field">
          <span>Environment type</span>
          <select value={form.environmentType} onChange={(e) => set("environmentType", e.target.value)}>
            <option>Estuarine mangrove</option>
            <option>Fringing mangrove</option>
            <option>Riverine mangrove</option>
            <option>Restoration plantation</option>
          </select>
        </label>
        <label className="field">
          <span>Area (hectares) <b>*</b></span>
          <input required min="0.1" step="0.1" type="number" value={form.areaHectares} onChange={(e) => set("areaHectares", e.target.value)} />
        </label>
        <label className="field">
          <span>Monitoring plots</span>
          <input min="0" type="number" value={form.monitoringPlots} onChange={(e) => set("monitoringPlots", e.target.value)} />
        </label>
        <label className="field">
          <span>Latitude</span>
          <input max="90" min="-90" step="any" type="number" value={form.latitude} onChange={(e) => set("latitude", e.target.value)} />
        </label>
        <label className="field">
          <span>Longitude</span>
          <input max="180" min="-180" step="any" type="number" value={form.longitude} onChange={(e) => set("longitude", e.target.value)} />
        </label>
        <label className="field">
          <span>Access permission</span>
          <input value={form.accessPermission} onChange={(e) => set("accessPermission", e.target.value)} />
        </label>
        <label className="field">
          <span>Site status</span>
          <select value={form.status} onChange={(e) => set("status", e.target.value as SurveySite["status"])}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <label className="field field--wide">
          <span>Access notes</span>
          <textarea rows={2} value={form.accessNotes} onChange={(e) => set("accessNotes", e.target.value)} />
        </label>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit">Add Survey Site</Button>
        </div>
      </form>
    </Modal>
  );
}
