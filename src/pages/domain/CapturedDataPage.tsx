import { RefreshCw, Upload, useState, StartUploadModal, Button, PageHeader, StatusBadge, useApp, useAuth, CapturedAsset, canManageFlightsUploads, Toolbar, Empty } from "./shared";

export function CapturedDataPage() {
  const { capturedAssets, retryCapturedAssetUpload, updateCapturedAssetQuality } = useApp();
  const { profile } = useAuth(); const canEditUploads = canManageFlightsUploads(profile?.role);
  const [query, setQuery] = useState(""); const [uploading, setUploading] = useState(false);
  const [defaultEntity, setDefaultEntity] = useState<CapturedAsset["entity"] | undefined>(undefined);
  const rows = capturedAssets.filter((a) => `${a.fileName} ${a.fileType} ${a.flightCode}`.toLowerCase().includes(query.toLowerCase()));
  const startUpload = (entity?: CapturedAsset["entity"]) => { setDefaultEntity(entity); setUploading(true); };
  const CATEGORIES: { label: string; entity: CapturedAsset["entity"] }[] = [
    { label: "RGB images", entity: "media_assets" },
    { label: "LiDAR / depth", entity: "sensor_datasets" },
    { label: "GPS / IMU logs", entity: "sensor_datasets" },
    { label: "Photogrammetry outputs", entity: "photogrammetry_products" },
  ];
  return <div className="page"><PageHeader eyebrow="media_assets · sensor_datasets · photogrammetry_products" title="Captured Data Upload & Storage" description="Upload and quality-check RGB imagery, LiDAR/depth data, GPS/IMU logs, and photogrammetry products." actions={canEditUploads ? <Button icon={<Upload size={17} />} onClick={() => startUpload()}>Upload Dataset</Button> : undefined} />{canEditUploads && <div className="upload-categories">{CATEGORIES.map((x) => <button key={x.label} onClick={() => startUpload(x.entity)}><Upload size={20} /><strong>{x.label}</strong><small>Choose or drop files</small></button>)}</div>}<Toolbar query={query} setQuery={setQuery} placeholder="Search files, flights, or data types" />
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Captured asset</th><th>Flight / entity</th><th>Size / metadata</th><th>Geospatial metadata</th><th>Upload</th><th>Quality</th><th /></tr></thead><tbody>{rows.map((a) => <tr key={a.id}><td><strong>{a.fileName}</strong><small className="table-subtext">{a.id} · {a.fileType}</small></td><td>{a.flightCode}<small className="table-subtext">{a.entity}</small></td><td>{a.size}<small className="table-subtext">{a.resolution || "Sensor metadata attached"}</small></td><td>{a.location}<small className="table-subtext">{a.altitude ? `${a.altitude} m altitude` : "Spatial reference recorded"}</small></td><td><StatusBadge status={a.uploadStatus} /></td><td><StatusBadge status={a.qualityStatus} /></td><td><div className="table-actions">{canEditUploads && a.uploadStatus === "failed" && <Button aria-label={`Retry ${a.id}`} size="icon" icon={<RefreshCw size={16} />} onClick={() => retryCapturedAssetUpload(a.id)} />}{canEditUploads && a.uploadStatus === "uploaded" && <select aria-label={`Quality decision for ${a.id}`} value={a.qualityStatus} onChange={(e) => updateCapturedAssetQuality(a.id, e.target.value as CapturedAsset["qualityStatus"])}><option value="pending">Pending</option><option value="acceptable">Accepted</option><option value="rejected">Rejected</option><option value="needs_recapture">Needs recapture</option></select>}</div></td></tr>)}</tbody></table></div><Empty show={!rows.length} /></section><StartUploadModal defaultEntity={defaultEntity} open={uploading} onClose={()=>setUploading(false)}/>
  </div>;
}
