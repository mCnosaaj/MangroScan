import {
  Button,
  CapturedAsset,
  Empty,
  PageHeader,
  StartUploadModal,
  StatusBadge,
  Toolbar,
  Upload,
  useApp,
  useAuth,
  useState,
} from "./shared";
import { RowActionsMenu } from "../../components/common/RowActionsMenu";
import { ConfirmDeleteModal } from "../../components/common/ConfirmDeleteModal";
import { formatLatLng } from "../../utils/geo";

const CATEGORIES: { label: string; entity: CapturedAsset["entity"] }[] = [
  { label: "RGB images", entity: "media_assets" },
  { label: "LiDAR / depth", entity: "sensor_datasets" },
  { label: "GPS / IMU logs", entity: "sensor_datasets" },
];

export function CapturedDataPage() {
  const { capturedAssets, updateCapturedAssetQuality, deleteCapturedAsset } = useApp();
  const { profile } = useAuth();
  const canUpload = profile?.permissions.includes("media.upload") ?? false;
  const canReviewQuality = profile?.permissions.includes("media.quality_review") ?? false;
  const canDeleteMedia = profile?.permissions.includes("media.delete") || (profile?.permissions.includes("media.manage") ?? false);

  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [defaultEntity, setDefaultEntity] = useState<CapturedAsset["entity"] | undefined>(undefined);
  const [assetToDelete, setAssetToDelete] = useState<CapturedAsset | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const rows = capturedAssets.filter((asset) =>
    `${asset.fileName} ${asset.fileType} ${asset.flightCode}`.toLowerCase().includes(query.toLowerCase()),
  );
  const locationLabel = (asset: CapturedAsset) =>
    formatLatLng(asset.latitude, asset.longitude) || asset.location || "No coordinates";
  const startUpload = (entity?: CapturedAsset["entity"]) => {
    setDefaultEntity(entity);
    setUploading(true);
  };

  const handleConfirmDelete = async () => {
    if (!assetToDelete) return;
    setIsDeleting(true);
    try {
      await deleteCapturedAsset(assetToDelete.id);
      setAssetToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        actions={canUpload ? <Button icon={<Upload size={17} />} onClick={() => startUpload()}>Upload Dataset</Button> : undefined}
        description="Upload and finalize RGB imagery, LiDAR/depth data, and GPS/IMU logs through private storage sessions."
        eyebrow="MEDIA-01..06 · SDS-01..02"
        title="Captured Data Upload & Storage"
      />
      {canUpload && (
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
              {rows.map((asset) => {
                const canManageThis = (canReviewQuality && asset.entity === "media_assets") || canDeleteMedia;
                return (
                  <tr key={asset.id}>
                    <td>
                      <strong>{asset.fileName}</strong>
                      <small className="table-subtext">{asset.id} - {asset.fileType}</small>
                    </td>
                    <td>
                      {asset.flightCode}
                      <small className="table-subtext">{asset.entity}</small>
                    </td>
                    <td>
                      {asset.size}
                      <small className="table-subtext">{asset.resolution || "Sensor metadata attached"}</small>
                    </td>
                    <td>
                      {locationLabel(asset)}
                      <small className="table-subtext">{asset.altitude ? `${asset.altitude} m altitude` : "Spatial reference recorded"}</small>
                    </td>
                    <td><StatusBadge status={asset.uploadStatus} /></td>
                    <td><StatusBadge status={asset.qualityStatus} /></td>
                    <td>
                      {canManageThis ? (
                        <RowActionsMenu
                          actions={[
                            ...(canReviewQuality && asset.uploadStatus === "uploaded"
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
                              : []),
                            ...(canDeleteMedia
                              ? [
                                  {
                                    label: "Delete media asset",
                                    tone: "danger" as const,
                                    onSelect: () => setAssetToDelete(asset),
                                  },
                                ]
                              : []),
                          ]}
                          label={`Actions for ${asset.fileName}`}
                        />
                      ) : (
                        <span>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Empty show={!rows.length} />
      </section>
      <section className="contextual-empty">
        <strong>Private downloads and sensor-dataset history are unavailable</strong>
        <p>MEDIA-05 and MEDIA-07 are under construction, and the current Laravel contract has no sensor-dataset list endpoint. This view never fabricates signed URLs or historical sensor rows.</p>
      </section>
      <StartUploadModal defaultEntity={defaultEntity} open={uploading} onClose={() => setUploading(false)} />
      <ConfirmDeleteModal
        open={Boolean(assetToDelete)}
        onClose={() => setAssetToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Captured Media"
        itemName={assetToDelete?.fileName ?? "Asset"}
        itemType="Media Asset"
        loading={isDeleting}
        message="Are you sure you want to soft-delete this asset? It will be removed from dataset collections and AI analysis pipelines."
      />
    </div>
  );
}
