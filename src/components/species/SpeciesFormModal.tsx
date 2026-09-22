import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { RichTextEditor } from "../common/RichTextEditor";

interface SpeciesFormModalProps {
  open: boolean;
  onClose: () => void;
}

const blank = { scientificName: "", commonName: "", localName: "", growthRate: "", description: "" };

export function SpeciesFormModal({ open, onClose }: SpeciesFormModalProps) {
  const { addSpecies } = useApp();
  const [form, setForm] = useState(blank);
  const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });
  const close = () => {
    setForm(blank);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    addSpecies({
      scientificName: form.scientificName,
      commonName: form.commonName,
      localName: form.localName,
      growthRate: Number(form.growthRate) || 0,
      description: form.description,
      active: true,
    });
    close();
  };

  return (
    <Modal description="Create an ecological reference used by classification and validation workflows." onClose={close} open={open} title="Add Mangrove Species">
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>Scientific name <b>*</b></span>
          <input required value={form.scientificName} onChange={(e) => set("scientificName", e.target.value)} />
        </label>
        <label className="field">
          <span>Common name <b>*</b></span>
          <input required value={form.commonName} onChange={(e) => set("commonName", e.target.value)} />
        </label>
        <label className="field">
          <span>Local name <b>*</b></span>
          <input required value={form.localName} onChange={(e) => set("localName", e.target.value)} />
        </label>
        <label className="field">
          <span>Typical growth rate (cm/year)</span>
          <input type="number" value={form.growthRate} onChange={(e) => set("growthRate", e.target.value)} />
        </label>
        <div className="field field--wide">
          <span>Ecological description</span>
          <RichTextEditor
            ariaLabel="Ecological description"
            compact
            id="species-description"
            maxLength={10_000}
            onChange={(val) => set("description", val)}
            placeholder="Morphological characteristics, tidal zones, salinity tolerance, canopy traits…"
            value={form.description}
          />
        </div>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit">Add Species</Button>
        </div>
      </form>
    </Modal>
  );
}
