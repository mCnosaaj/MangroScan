import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { RichTextEditor } from "../common/RichTextEditor";

interface GrowthModelFormModalProps {
  open: boolean;
  onClose: () => void;
}

const blank = { speciesId: "", name: "", formulaType: "Linear height-age", expression: "", minHeight: "", maxHeight: "", source: "" };

export function GrowthModelFormModal({ open, onClose }: GrowthModelFormModalProps) {
  const { speciesReferences, addGrowthModel } = useApp();
  const [form, setForm] = useState(blank);
  const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });
  const close = () => {
    setForm(blank);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    addGrowthModel({
      speciesId: form.speciesId,
      name: form.name,
      formulaType: form.formulaType,
      expression: form.expression,
      minHeight: form.minHeight ? Number(form.minHeight) : undefined,
      maxHeight: form.maxHeight ? Number(form.maxHeight) : undefined,
      source: form.source,
      notes: "",
    });
    close();
  };

  return (
    <Modal description="Register a species-specific basis for transparent age approximation." onClose={close} open={open} title="Add Growth Model">
      <form className="form-grid" onSubmit={submit}>
        <label className="field field--wide">
          <span>Mangrove species <b>*</b></span>
          <select required value={form.speciesId} onChange={(e) => set("speciesId", e.target.value)}>
            <option value="">Select species</option>
            {speciesReferences.map((s) => (
              <option key={s.id} value={s.id}>{s.scientificName}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Model name <b>*</b></span>
          <input required value={form.name} onChange={(e) => set("name", e.target.value)} />
        </label>
        <label className="field">
          <span>Formula type</span>
          <select value={form.formulaType} onChange={(e) => set("formulaType", e.target.value)}>
            <option>Linear height-age</option>
            <option>Logarithmic growth</option>
            <option>Regional lookup curve</option>
          </select>
        </label>
        <label className="field field--wide">
          <span>Formula expression <b>*</b></span>
          <input required value={form.expression} onChange={(e) => set("expression", e.target.value)} placeholder="age = height / growth_rate" />
        </label>
        <label className="field">
          <span>Minimum height (m)</span>
          <input type="number" value={form.minHeight} onChange={(e) => set("minHeight", e.target.value)} />
        </label>
        <label className="field">
          <span>Maximum height (m)</span>
          <input type="number" value={form.maxHeight} onChange={(e) => set("maxHeight", e.target.value)} />
        </label>
        <div className="field field--wide">
          <span>Source reference</span>
          <RichTextEditor
            ariaLabel="Source reference"
            compact
            id="model-source"
            maxLength={10_000}
            onChange={(val) => set("source", val)}
            placeholder="Academic citation, allometric study, peer-reviewed forestry publication…"
            value={form.source}
          />
        </div>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button icon={<Check size={16} />} type="submit">Add Growth Model</Button>
        </div>
      </form>
    </Modal>
  );
}
