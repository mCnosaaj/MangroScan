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

const ENTITY_OPTIONS = [
  { value: "media_assets", label: "RGB images" },
  { value: "sensor_datasets", label: "LiDAR / depth / GPS-IMU" },
] as const;

export function StartUploadModal({ open, onClose, defaultEntity }: StartUploadModalProps) {
  const { flightSessions, sensors, uploadCapturedAsset } = useApp();
  const eligibleFlights = flightSessions.filter((flight) => ["flying", "completed"].includes(flight.status));
  const [flightCode, setFlightCode] = useState("");
  const [entity, setEntity] = useState<CapturedAsset["entity"]>(defaultEntity ?? "media_assets");
  const [fileType, setFileType] = useState("");
  const [location, setLocation] = useState("");
  const [altitude, setAltitude] = useState("");
  const [sensorId, setSensorId] = useState("");
  const [datasetType, setDatasetType] = useState<"lidar_point_cloud" | "depth_map" | "gps_log" | "imu_log">("lidar_point_cloud");
  const [files, setFiles] = useState<FileList | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && defaultEntity && defaultEntity !== "photogrammetry_products") setEntity(defaultEntity);
  }, [defaultEntity, open]);

  const close = () => {
    setFlightCode("");
    setFileType("");
    setLocation("");
    setAltitude("");
    setSensorId("");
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
    if (entity === "sensor_datasets" && !sensorId) {
      setError("Select the registered sensor that produced this dataset.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        await uploadCapturedAsset({
          file,
          flightCode,
          entity,
          fileType: fileType || file.type || "Unknown",
          location,
          altitude: altitude ? Number(altitude) : undefined,
          sensorId: entity === "sensor_datasets" ? sensorId : undefined,
          datasetType: entity === "sensor_datasets" ? datasetType : undefined,
        });
      }
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The upload could not be finalized.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal description="Attach captured evidence to a flight session and record its metadata." onClose={close} open={open} title="Upload Dataset">
      <form className="form-grid" onSubmit={submit}>
        {error && <p className="auth-error field--wide">{error}</p>}
        <label className="field field--wide">
          <span>Flight session <b>*</b></span>
          <select required value={flightCode} onChange={(e) => setFlightCode(e.target.value)}>
            <option value="">Select flight session</option>
            {eligibleFlights.map((f) => (
              <option key={f.id} value={f.code}>{f.code} · {f.missionCode}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Dataset category <b>*</b></span>
          <select required value={entity} onChange={(e) => setEntity(e.target.value as CapturedAsset["entity"])}>
            {ENTITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Dataset type</span>
          <input placeholder="RGB image set" value={fileType} onChange={(e) => setFileType(e.target.value)} />
        </label>
        <label className="field field--wide">
          <span>Select file(s) <b>*</b></span>
          <input required accept={entity === "media_assets" ? ".jpg,.jpeg,.png,.tif,.tiff,.webp" : ".laz,.las,.csv,.bin,.tif,.tiff"} multiple type="file" onChange={(e) => setFiles(e.target.files)} />
        </label>
        {entity === "sensor_datasets" && <>
          <label className="field">
            <span>Registered sensor <b>*</b></span>
            <select required value={sensorId} onChange={(event) => setSensorId(event.target.value)}>
              <option value="">Select sensor</option>
              {sensors.map((sensor) => <option key={sensor.id} value={sensor.id}>{sensor.name} · {sensor.type}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Dataset type <b>*</b></span>
            <select required value={datasetType} onChange={(event) => setDatasetType(event.target.value as typeof datasetType)}>
              <option value="lidar_point_cloud">LiDAR point cloud</option>
              <option value="depth_map">Depth map</option>
              <option value="gps_log">GPS log</option>
              <option value="imu_log">IMU log</option>
            </select>
          </label>
        </>}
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
