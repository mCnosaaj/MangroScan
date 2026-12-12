import { useEffect, useState, type FormEvent } from "react";
import { speciesApi, type ReferencePhoto } from "../../api/species";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

const structures = ["whole-tree", "leaves", "roots", "bark", "flowers", "fruit", "propagules", "other"];
const licenses = ["CC0", "PDM", "CC BY", "CC BY-SA"];

export function SpeciesPhotoEditor({ speciesId, photo, onClose, onSave }: {
  speciesId: string;
  photo?: ReferencePhoto;
  onClose: () => void;
  onSave: () => void;
}) {
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const close = () => {
    if (!busy && (!dirty || window.confirm("Discard unsaved photograph changes?"))) onClose();
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!(data.get("image") as File | null)?.size) data.delete("image");
    setBusy(true);
    setError("");
    try {
      await speciesApi.savePhoto(speciesId, data, photo?.photo_id);
      onSave();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The reference photograph could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return <Modal open title={photo ? "Edit photograph" : "Add photograph"} eyebrow="Species Reference" onClose={close}
    footer={<><Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
      <Button type="submit" form="species-photo-editor" loading={busy}>Save photograph</Button></>}>
    <form className="species-form" id="species-photo-editor" onSubmit={(event) => void save(event)} onChange={() => setDirty(true)}>
      {error && <p role="alert">{error}</p>}
      <label>{photo ? "Replacement image" : "Photograph"}<input name="image" type="file" accept="image/jpeg,image/png,image/webp" required={!photo} /></label>
      <label>Depicted structure
        <select name="structure" className="app-control" aria-label="Depicted structure" defaultValue={photo?.structure ?? "whole-tree"}>
          {structures.map((value) => <option value={value} key={value}>{value.replaceAll("-", " ")}</option>)}
        </select>
      </label>
      {([
        ["description", "Description", "text", 400], ["photographer", "Photographer", "text", 200],
        ["copyright_holder", "Copyright holder", "text", 200], ["source_url", "Source URL", "url", 1600],
        ["license_url", "License URL", "url", 400], ["attribution", "Required attribution", "text", 500],
        ["accessed_on", "Date accessed", "date", 10],
      ] as const).map(([key, label, type, max]) => <label key={key}>{label}
        <input name={key} type={type} maxLength={max} className="app-control" required
          defaultValue={photo?.[key] ?? (key === "accessed_on" ? new Date().toISOString().slice(0, 10) : "")} />
      </label>)}
      <label>License category
        <select name="license" className="app-control" aria-label="License category" required defaultValue={photo?.license ?? ""}>
          <option value="">Select a license</option>
          {licenses.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <label className="species-checkbox"><input name="is_cover" type="checkbox" value="1" /> Set as representative photograph</label>
    </form>
  </Modal>;
}
