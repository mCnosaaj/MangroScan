import {
  Button,
  CapturedAsset,
  Empty,
  PageHeader,
  RefreshCw,
  StartUploadModal,
  StatusBadge,
  Toolbar,
  Upload,
  canManageFlightsUploads,
  useApp,
  useAuth,
  useState,
} from "./shared";
import { RowActionsMenu } from "../../components/common/RowActionsMenu";
import { formatLatLng } from "../../utils/geo";

const CATEGORIES: { label: string; entity: CapturedAsset["entity"] }[] = [
  { label: "RGB images", entity: "media_assets" },
  { label: "LiDAR / depth", entity: "sensor_datasets" },
  { label: "GPS / IMU logs", entity: "sensor_datasets" },
  { label: "Photogrammetry outputs", entity: "photogrammetry_products" },
];

export function CapturedDataPage() {
  const { capturedAssets, retryCapturedAssetUpload, updateCapturedAssetQuality } = useApp();
  const { profile } = useAuth();
  const canEditUploads = canManageFlightsUploads(profile?.role);
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [defaultEntity, setDefaultEntity] = useState<CapturedAsset["entity"] | undefined>(undefined);

  const rows = capturedAssets.filter((asset) =>
    `${asset.fileName} ${asset.fileType} ${asset.flightCode}`.toLowerCase().includes(query.toLowerCase()),
  );
  const locationLabel = (asset: CapturedAsset) =>
    formatLatLng(asset.latitude, asset.longitude) || asset.location || "No coordinates";
  const startUpload = (entity?: CapturedAsset["entity"]) => {
    setDefaultEntity(entity);
    setUploading(true);
  };

  return (
    <div className="page">
      <PageHeader
        actions={canEditUploads ? <Button icon={<Upload size={17} />} onClick={() => startUpload()}>Upload Dataset</Button> : undefined}
        description="Upload and quality-check RGB imagery, LiDAR/depth data, GPS/IMU logs, and photogrammetry products."
        eyebrow="media_assets - sensor_datasets - photogrammetry_products"
        title="Captured Data Upload & Storage"
      />
      {canEditUploads && (
        <div className="upload-categories">
          {CATEGORIES.map((category) => (
            <button key={category.label} onClick={() => startUpload(category.entity)}>
              <Upload size={20} />
              <strong>{category.label}</strong>
              <small>Choose or drop files</small>
            </button>
          ))}
        </div>
      )}
      <Toolbar query={query} setQuery={setQuery} placeholder="Search files, flights, or data types" />
      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Captured asset</th>
                <th>Flight / entity</th>
                <th>Size / metadata</th>
                <th>Geospatial metadata</th>
                <th>Upload</th>
                <th>Quality</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((asset) => (
                <tr key={asset.id}>
                  <td><strong>{asset.fileName}</strong><small className="table-subtext">{asset.id} - {asset.fileType}</small></td>
                  <td>{asset.flightCode}<small className="table-subtext">{asset.entity}</small></td>
                  <td>{asset.size}<small className="table-subtext">{asset.resolution || "Sensor metadata attached"}</small></td>
                  <td>{locationLabel(asset)}<small className="table-subtext">{asset.altitude ? `${asset.altitude} m altitude` : "Spatial reference recorded"}</small></td>
                  <td><StatusBadge status={asset.uploadStatus} /></td>
                  <td><StatusBadge status={asset.qualityStatus} /></td>
                  <td>{canEditUploads ? <RowActionsMenu
                    actions={[
                      ...asset.uploadStatus === "failed"
                        ? [{ label: "Retry upload", icon: RefreshCw, onSelect: () => retryCapturedAssetUpload(asset.id) }]
                        : [],
                      ...asset.uploadStatus === "uploaded"
                        ? ([
                            ["Mark pending", "pending"],
                            ["Accept quality", "acceptable"],
                            ["Reject quality", "rejected"],
                            ["Request recapture", "needs_recapture"],
                          ] as const).map(([actionLabel, quality]) => ({
                            label: actionLabel,
                            disabled: asset.qualityStatus === quality,
                            tone: quality === "rejected" ? "danger" as const : quality === "acceptable" ? "success" as const : "default" as const,
                            onSelect: () => updateCapturedAssetQuality(asset.id, quality as CapturedAsset["qualityStatus"]),
                          }))
                        : [],
                    ]}
                    label={`Actions for ${asset.fileName}`}
                  /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Empty show={!rows.length} />
      </section>
      <StartUploadModal defaultEntity={defaultEntity} open={uploading} onClose={() => setUploading(false)} />
    </div>
  );
}
