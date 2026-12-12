import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import { speciesApi, type ReferenceSpecies, type SpeciesFields } from "../../api/species";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { MarkdownContent } from "../common/RichTextEditor";

const initialFields = (species?: ReferenceSpecies): SpeciesFields => ({
  scientific_name: species?.scientific_name ?? "",
  common_name: species?.common_name ?? "",
  local_name: species?.local_name ?? "",
  description: species?.description ?? "",
  typical_growth_rate_cm_per_year: species?.typical_growth_rate_cm_per_year ?? "",
  is_active: species?.is_active ?? true,
});

export function SpeciesEditor({ species, onClose, onSave }: { species?: ReferenceSpecies; onClose: () => void; onSave: (species: ReferenceSpecies) => void }) {
  const [fields, setFields] = useState(() => initialFields(species));
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const dirty = JSON.stringify(fields) !== JSON.stringify(initialFields(species));

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const close = () => {
    if (!busy && (!dirty || window.confirm("Discard unsaved species changes?"))) onClose();
  };
  const change = (key: keyof SpeciesFields, value: string | boolean) => {
    setFields((old) => ({ ...old, [key]: value }));
    setFieldErrors((old) => ({ ...old, [key]: [] }));
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      const input = {
        ...fields, common_name: fields.common_name?.trim() || null, local_name: fields.local_name?.trim() || null,
        description: fields.description?.trim() || null,
        typical_growth_rate_cm_per_year: fields.typical_growth_rate_cm_per_year || null,
      };
      onSave(await speciesApi.save(input, species?.species_id));
    } catch (failure) {
      if (failure instanceof ApiError) setFieldErrors(failure.fieldErrors);
      setError(failure instanceof Error ? failure.message : "The species could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return <Modal open title={species ? "Edit species" : "Add species"} eyebrow="Species Reference" onClose={close}
    footer={<><Button type="button" variant="outline" onClick={close} disabled={busy}>Cancel</Button>
      <Button type="submit" form="species-editor" loading={busy}>Save species</Button></>}>
    <form id="species-editor" className="species-form" onSubmit={(event) => void submit(event)}>
      {error && <p role="alert">{error}</p>}
      {([
        ["scientific_name", "Scientific name"], ["common_name", "Common name"], ["local_name", "Local name"],
        ["typical_growth_rate_cm_per_year", "Typical growth rate (cm/year)"],
      ] as const).map(([key, label]) => <label key={key}>
        {label}{key === "scientific_name" && " (required)"}
        <input className="app-control" aria-invalid={fieldErrors[key]?.length ? true : undefined}
          aria-describedby={fieldErrors[key]?.length ? `species-error-${key}` : undefined}
          type={key === "typical_growth_rate_cm_per_year" ? "number" : "text"}
          min="0" max="999999.99" step=".01" maxLength={150} required={key === "scientific_name"}
          value={fields[key] ?? ""} onChange={(event) => change(key, event.target.value)} />
        {fieldErrors[key]?.length ? <span id={`species-error-${key}`}>{fieldErrors[key].join(" ")}</span> : null}
      </label>)}
      <label>Botanical description (Markdown)
        <textarea className="app-control" rows={9} maxLength={50000} value={fields.description ?? ""}
          onChange={(event) => change("description", event.target.value)} />
      </label>
      <Button type="button" variant="outline" onClick={() => setPreview(!preview)}>{preview ? "Hide preview" : "Preview description"}</Button>
      {preview && <section aria-label="Description preview"><MarkdownContent value={fields.description} /></section>}
      <label className="species-checkbox"><input type="checkbox" checked={fields.is_active}
        onChange={(event) => change("is_active", event.target.checked)} /> Active species</label>
    </form>
  </Modal>;
}
