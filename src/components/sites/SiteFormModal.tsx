import { Check } from "lucide-react";
import { useState, useEffect, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { SurveySite } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { RichTextEditor } from "../common/RichTextEditor";

interface SiteFormModalProps {
  open: boolean;
  site?: SurveySite | null;
  onClose: () => void;
}

const blank = {
  name: "",
  code: "",
  barangay: "",
  city: "",
  province: "",
  environmentType: "estuarine",
  areaHectares: "",
  monitoringPlots: "",
  accessNotes: "",
  accessPermission: "",
  status: "active" as SurveySite["status"],
  latitude: "",
  longitude: "",
};

export function SiteFormModal({ open, site, onClose }: SiteFormModalProps) {
  const { addSite, updateSite } = useApp();
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(site);

  useEffect(() => {
    if (site) {
      setForm({
        name: site.name,
        code: site.code,
        barangay: site.barangay || "",
        city: site.city,
        province: site.province,
        environmentType: site.environmentType || "estuarine",
        areaHectares: site.areaHectares ? String(site.areaHectares) : "",
        monitoringPlots: site.monitoringPlots ? String(site.monitoringPlots) : "",
        accessNotes: site.accessNotes || "",
        accessPermission: site.accessPermission || "",
        status: site.status,
        latitude: site.latitude !== undefined ? String(site.latitude) : "",
        longitude: site.longitude !== undefined ? String(site.longitude) : "",
      });
    } else {
      setForm(blank);
    }
  }, [site, open]);

  const set = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const close = () => {
    setForm(blank);
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const sitePayload: SurveySite = {
        id: site ? site.id : `site-${Date.now()}`,
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        barangay: form.barangay.trim(),
        city: form.city.trim(),
        province: form.province.trim(),
        areaHectares: Number(form.areaHectares) || 0,
        environmentType: form.environmentType,
        boundaryDefined: site ? site.boundaryDefined : false,
        monitoringPlots: Number(form.monitoringPlots) || 0,
        accessNotes: form.accessNotes,
        accessPermission: form.accessPermission,
        status: form.status,
        latitude: form.latitude ? Number(form.latitude) : undefined,
        longitude: form.longitude ? Number(form.longitude) : undefined,
      };

      if (isEdit) {
        await updateSite(sitePayload);
      } else {
        await addSite(sitePayload);
      }
      close();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      description={
        isEdit
          ? "Modify monitoring area specifications, boundaries, and location coordinates."
          : "Register a monitoring area before planning drone missions and field validation."
      }
      onClose={close}
      open={open}
      size="lg"
      title={isEdit ? `Edit Survey Site · ${site?.name}` : "Add Survey Site"}
    >
      <form className="form-grid" onSubmit={(e) => void submit(e)}>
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
            <option value="estuarine">Estuarine mangrove</option>
            <option value="coastal">Coastal mangrove</option>
            <option value="riverine">Riverine mangrove</option>
          </select>
        </label>
        <label className="field">
          <span>Area (hectares) <b>*</b></span>
          <input required min="0.0001" step="0.0001" type="number" value={form.areaHectares} onChange={(e) => set("areaHectares", e.target.value)} />
        </label>
        <label className="field">
          <span>Latitude</span>
          <input max="90" min="-90" step="any" type="number" value={form.latitude} onChange={(e) => set("latitude", e.target.value)} />
        </label>
        <label className="field">
          <span>Longitude</span>
          <input max="180" min="-180" step="any" type="number" value={form.longitude} onChange={(e) => set("longitude", e.target.value)} />
        </label>
        <div className="field field--wide">
          <span>Access notes</span>
          <RichTextEditor
            ariaLabel="Access notes"
            compact
            id="site-access-notes"
            maxLength={10_000}
            onChange={(value) => set("accessNotes", value)}
            placeholder="Field access instructions, boat launch points, gate codes, tidal conditions…"
            value={form.accessNotes}
          />
        </div>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close} disabled={saving}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit" disabled={saving}>
            {saving ? "Saving…" : isEdit ? "Save Changes" : "Add Survey Site"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
