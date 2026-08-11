import { AdminRegistry, type AdminField } from "../../components/admin/AdminRegistry";
import { UsersRolesPage } from "../domain/UsersRolesPage";

const statusOptions = (...statuses: string[]) => statuses.map((status) => ({
  label: status.replaceAll("_", " "),
  value: status,
}));

const missionFields: AdminField[] = [
  { name: "site_id", label: "Survey site", type: "select", required: true, lookup: { table: "survey_sites", value: "site_id", label: "name" } },
  { name: "mission_code", label: "Mission code", required: true, placeholder: "MISSION-2026-001" },
  { name: "title", label: "Mission title", required: true },
  { name: "objective", label: "Objective", type: "textarea", wide: true },
  { name: "planned_start", label: "Planned start", type: "datetime-local", required: true },
  { name: "planned_end", label: "Planned end", type: "datetime-local", required: true },
  { name: "coverage_target_ha", label: "Coverage target (ha)", type: "number" },
  { name: "status", label: "Status", type: "select", required: true, defaultValue: "planned", options: statusOptions("draft", "planned", "ready_for_flight", "in_progress", "cancelled") },
];

const aiModelFields: AdminField[] = [
  { name: "name", label: "Model name", required: true, placeholder: "Mangrove Species Classifier" },
  { name: "task_type", label: "Task type", type: "select", required: true, options: statusOptions("tree_detector", "species_classifier", "height_estimator", "age_estimator") },
  { name: "description", label: "Description", type: "textarea", wide: true },
  { name: "status", label: "Status", type: "select", required: true, defaultValue: "active", options: statusOptions("active", "inactive", "archived") },
];

const aiVersionFields: AdminField[] = [
  { name: "model_id", label: "AI model", type: "select", required: true, lookup: { table: "ai_models", value: "model_id", label: "name" } },
  { name: "version", label: "Version", required: true, placeholder: "1.0.0" },
  { name: "artifact_path", label: "Artifact path", placeholder: "models/species/v1/model.onnx", wide: true },
  { name: "status", label: "Status", type: "select", required: true, defaultValue: "draft", options: statusOptions("draft", "training", "validated", "deployed", "retired") },
];

const droneFields: AdminField[] = [
  { name: "asset_code", label: "Asset code", required: true, placeholder: "DRN-001" },
  { name: "name", label: "Drone name", required: true },
  { name: "manufacturer", label: "Manufacturer" },
  { name: "model", label: "Model" },
  { name: "serial_number", label: "Serial number" },
  { name: "status", label: "Status", type: "select", required: true, defaultValue: "available", options: statusOptions("available", "assigned", "maintenance", "retired") },
];

const sensorFields: AdminField[] = [
  { name: "drone_id", label: "Assigned drone", type: "select", lookup: { table: "drones", value: "drone_id", label: "name" } },
  { name: "asset_code", label: "Asset code", required: true, placeholder: "SNS-001" },
  { name: "name", label: "Sensor name", required: true },
  { name: "sensor_type", label: "Sensor type", required: true, placeholder: "multispectral" },
  { name: "manufacturer", label: "Manufacturer" },
  { name: "model", label: "Model" },
  { name: "serial_number", label: "Serial number" },
  { name: "status", label: "Status", type: "select", required: true, defaultValue: "active", options: statusOptions("active", "calibration_due", "maintenance", "retired") },
];

const calibrationFields: AdminField[] = [
  { name: "sensor_id", label: "Sensor", type: "select", required: true, lookup: { table: "drone_sensors", value: "sensor_id", label: "name" } },
  { name: "calibrated_at", label: "Calibrated at", type: "datetime-local", required: true },
  { name: "calibrated_by", label: "Calibrated by", required: true },
  { name: "method", label: "Method", required: true },
  { name: "valid_until", label: "Valid until", type: "datetime-local" },
  { name: "is_valid", label: "Calibration is valid", type: "checkbox", defaultValue: true },
  { name: "file_path", label: "Evidence file path", wide: true },
  { name: "notes", label: "Notes", type: "textarea", wide: true },
];

const roleFields: AdminField[] = [
  { name: "code", label: "Role code", required: true, placeholder: "field_coordinator" },
  { name: "display_name", label: "Display name", required: true, placeholder: "Field Coordinator" },
  { name: "permission_codes", label: "Granted permissions", type: "multiselect", lookup: { table: "permissions", value: "code", label: "code" }, wide: true },
];

const permissionFields: AdminField[] = [
  { name: "code", label: "Permission code", required: true, placeholder: "custom.module.action" },
  { name: "description", label: "Description", type: "textarea", required: true, wide: true },
];

export function MissionDirectoryPage() {
  return <AdminRegistry
    title="Mission Management"
    description="Create and manage survey missions, planning windows, coverage targets, and lifecycle state."
    table="survey_missions"
    columns={["mission_id", "mission_code", "title", "site_id", "planned_start", "planned_end", "coverage_target_ha", "status"]}
    entity="mission"
    fields={missionFields}
    searchColumns={["mission_code", "title", "objective", "status"]}
    createLabel="Create mission"
  />;
}

export function AIModelsDirectoryPage() {
  return <AdminRegistry
    title="AI Model Registry"
    description="Create the distinct model families used for detection, classification, height, and age approximation."
    table="ai_models"
    columns={["model_id", "name", "task_type", "status", "description", "created_at"]}
    entity="ai_model"
    fields={aiModelFields}
    searchColumns={["name", "task_type", "status", "description"]}
    createLabel="Create AI model"
  />;
}

export function DronesDirectoryPage() {
  return <AdminRegistry
    title="Drone Fleet"
    description="Create and maintain the organization drone fleet and operational availability."
    table="drones"
    columns={["drone_id", "asset_code", "name", "manufacturer", "model", "serial_number", "status"]}
    entity="drone"
    fields={droneFields}
    searchColumns={["asset_code", "name", "manufacturer", "model", "serial_number", "status"]}
    createLabel="Create drone"
  />;
}

export function BoundaryDirectoryPage() {
  return <AdminRegistry title="Survey Site Boundaries" description="Global directory of site boundaries, geometry sources, types, and validity evidence." table="site_boundaries" columns={["boundary_id", "site_id", "name", "boundary_type", "source", "notes"]} searchColumns={["name", "boundary_type", "source", "notes"]} />;
}
export function PlotDirectoryPage() {
  return <AdminRegistry title="Monitoring Plots" description="Global directory of mission and field-validation plots." table="monitoring_plots" columns={["plot_id", "site_id", "plot_code", "name", "area_square_meters", "description"]} searchColumns={["plot_code", "name", "description"]} />;
}
export function ModelVersionsPage() {
  return <AdminRegistry title="AI Model Versions" description="Create model versions and manage deployment lifecycle and artifact provenance." table="ai_model_versions" columns={["version_id", "model_id", "version", "status", "artifact_path", "created_at"]} entity="ai_model_version" fields={aiVersionFields} searchColumns={["version", "status", "artifact_path"]} createLabel="Create model version" />;
}
export function TrainingDatasetsPage() {
  return <AdminRegistry title="Training Datasets" description="Separate readiness registries for each MangroScan model family." table="training_datasets" columns={["training_dataset_id", "dataset_name", "dataset_type", "version_label", "source", "status", "required_approved_items"]} searchColumns={["dataset_name", "dataset_type", "version_label", "source", "status"]} />;
}
export function TrainingDatasetItemsPage() {
  return <AdminRegistry title="Training Dataset Items" description="Annotations, review state, and train/validation/test assignment." table="training_dataset_items" columns={["training_dataset_item_id", "training_dataset_id", "storage_path", "review_status", "dataset_split", "review_notes"]} searchColumns={["storage_path", "review_status", "dataset_split", "review_notes"]} />;
}
export function SensorsDirectoryPage() {
  return <AdminRegistry title="Sensors" description="Create and manage sensor inventory, drone assignment, and operational state." table="drone_sensors" columns={["sensor_id", "asset_code", "name", "sensor_type", "drone_id", "manufacturer", "model", "status"]} entity="sensor" fields={sensorFields} searchColumns={["asset_code", "name", "sensor_type", "manufacturer", "model", "status"]} createLabel="Create sensor" />;
}
export function CalibrationsDirectoryPage() {
  return <AdminRegistry title="Sensor Calibrations" description="Record calibration method, validity period, evidence file, and notes." table="sensor_calibrations" columns={["calibration_id", "sensor_id", "calibrated_at", "calibrated_by", "method", "valid_until", "is_valid", "file_path", "notes"]} entity="calibration" fields={calibrationFields} searchColumns={["calibrated_by", "method", "file_path", "notes"]} createLabel="Record calibration" />;
}
export function PermissionsDirectoryPage() {
  return <AdminRegistry title="Permission Catalog" description="Create custom permission definitions for role-based access control." table="permissions" columns={["permission_id", "code", "description"]} entity="permission" fields={permissionFields} searchColumns={["code", "description"]} createLabel="Create permission" />;
}
export function RolesDirectoryPage() {
  return <AdminRegistry title="Roles and Access Profiles" description="Create custom access profiles and grant their module permissions. Seeded system roles remain protected." table="role_access_profiles" columns={["role_id", "code", "display_name", "is_system"]} selectColumns={["permission_codes"]} entity="role" fields={roleFields} searchColumns={["code", "display_name"]} createLabel="Create role" protectSystemRecords />;
}
export function UsersDirectoryPage() {
  return <UsersRolesPage />;
}
export function ProcessingJobsPage() {
  return <AdminRegistry title="Processing Jobs" description="FastAPI request trace, mission and flight provenance, outputs, and recoverable failures." table="processing_jobs" columns={["processing_job_id", "request_id", "capability", "mission_id", "flight_session_id", "job_status", "processing_time_ms", "annotated_output_url", "error_code", "error_message", "created_at"]} searchColumns={["request_id", "capability", "job_status", "error_code", "error_message"]} />;
}
