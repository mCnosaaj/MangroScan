import { Upload } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { CapturedAsset } from "../../types";
import { parseLatLng } from "../../utils/geo";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface StartUploadModalProps {
  open: boolean;
  onClose: () => void;
  defaultEntity?: CapturedAsset["entity"];
}

const ENTITY_LABELS: Record<CapturedAsset["entity"], string> = {
  media_assets: "RGB images",
  sensor_datasets: "LiDAR / depth / GPS-IMU",
  photogrammetry_products: "Photogrammetry outputs",
};

export function StartUploadModal({ open, onClose, defaultEntity }: StartUploadModalProps) {
  const { flightSessions, uploadCapturedAsset } = useApp();
  const [flightCode, setFlightCode] = useState("");
  const [entity, setEntity] = useState<CapturedAsset["entity"]>(defaultEntity ?? "media_assets");
  const [fileType, setFileType] = useState("");
  const [location, setLocation] = useState("");
  const [altitude, setAltitude] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && defaultEntity) setEntity(defaultEntity);
  }, [defaultEntity, open]);

  const close = () => {
    setFlightCode("");
    setFileType("");
    setLocation("");
    setAltitude("");
    setFiles(null);
    setError(null);
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!files?.length) return;
    if (location.trim() && !parseLatLng(location)) {
      setError("Location must use valid latitude, longitude values.");
      return;
    }
    setSubmitting(true);
    for (const file of Array.from(files)) {
      uploadCapturedAsset({
        file,
        flightCode,
        entity,
        fileType: fileType || file.type || "Unknown",
        location,
        altitude: altitude ? Number(altitude) : undefined,
      });
    }
    setSubmitting(false);
    close();
  };

  return (
    <Modal description="Attach captured evidence to a flight session and record its metadata." onClose={close} open={open} title="Upload Dataset">
      <form className="form-grid" onSubmit={submit}>
        {error && <p className="auth-error field--wide">{error}</p>}
        <label className="field field--wide">
          <span>Flight session <b>*</b></span>
          <select required value={flightCode} onChange={(e) => setFlightCode(e.target.value)}>
            <option value="">Select flight session</option>
            {flightSessions.map((f) => (
              <option key={f.id} value={f.code}>{f.code} · {f.missionCode}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Dataset category <b>*</b></span>
          <select required value={entity} onChange={(e) => setEntity(e.target.value as CapturedAsset["entity"])}>
            {(Object.keys(ENTITY_LABELS) as CapturedAsset["entity"][]).map((key) => (
              <option key={key} value={key}>{ENTITY_LABELS[key]}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Dataset type</span>
          <input placeholder="RGB image set" value={fileType} onChange={(e) => setFileType(e.target.value)} />
        </label>
        <label className="field field--wide">
          <span>Select file(s) <b>*</b></span>
          <input required accept="image/*,.laz,.las,.csv,.tif,.tiff" multiple type="file" onChange={(e) => setFiles(e.target.files)} />
        </label>
        <label className="field">
          <span>Location</span>
          <input
            placeholder="9.596900, 123.118200"
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              setError(null);
            }}
          />
          <small className="field__helper">Optional WGS84 latitude, longitude.</small>
        </label>
        <label className="field">
          <span>Capture altitude (m)</span>
          <input type="number" value={altitude} onChange={(e) => setAltitude(e.target.value)} />
        </label>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button disabled={submitting || !files?.length} icon={<Upload size={16} />} type="submit">
            {submitting ? "Uploading..." : "Upload Dataset"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
