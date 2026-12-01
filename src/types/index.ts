export type { UserResource } from "../api/adminAccessCore";

export type MissionStatus =
  | "planned"
  | "approved"
  | "in_progress"
  | "postponed"
  | "rescheduled"
  | "completed"
  | "cancelled"
  | "failed";

export interface MissionHistory {
  id: string;
  status: MissionStatus;
  changedAt: string;
  changedBy: string;
  reason?: string;
  newPlannedDate?: string;
}

export interface Mission {
  id: string;
  code: string;
  title: string;
  siteId: string;
  siteName: string;
  objective: string;
  plannedStart: string;
  plannedEnd: string;
  actualStart?: string;
  actualEnd?: string;
  status: MissionStatus;
  coverageTarget: number;
  coverageCompleted: number;
  team: string[];
  droneId: string;
  sensorIds: string[];
  approvedBy: string;
  notes: string;
  history: MissionHistory[];
}

export interface SurveySite {
  id: string; code: string; name: string; barangay: string; city: string;
  province: string; areaHectares: number; environmentType: string;
  boundaryDefined: boolean; monitoringPlots: number; accessNotes: string;
  accessPermission: string; status: "active" | "inactive" | "archived";
  latitude?: number; longitude?: number; createdBy?: string;
}

export type MapMarkerCategory = "site" | "mission" | "tree";
export interface MapMarker {
  id: string;
  category: MapMarkerCategory;
  position: [number, number];
  title: string;
  subtitle?: string;
}

export type DroneStatus = "available" | "in_flight" | "charging" | "maintenance" | "retired";
export interface Drone {
  id: string; name: string; model: string; serialNumber: string; status: DroneStatus;
  battery: number; cycleCount: number; availability: string; calibrationStatus: string;
  sensors: string[]; flightHours: number; lastSync: string; createdBy?: string; imagePath?: string;
}

export type DroneLinkStatus = "online" | "offline";
export type RtkStatus = "fixed" | "float" | "single" | "unavailable";
export interface DroneTelemetry {
  droneId: string;
  linkStatus: DroneLinkStatus;
  rtkStatus: RtkStatus;
  battery: number;
  signalStrength?: number;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  speed?: number;
  heading?: number;
  lastSeenAt: string;
}

export interface Sensor { id: string; name: string; type: "RGB camera" | "LiDAR" | "Depth" | "GPS/IMU"; model: string; serialNumber: string; status: string; calibrationStatus: string; lastCalibrated: string; createdBy?: string; }
export interface BatteryPack { id: string; serialNumber: string; percentage: number; cycleCount: number; health: number; status: string; lastUsed: string; createdBy?: string; }
export type FlightStatus = "planned" | "flying" | "completed" | "aborted" | "failed";
export type QualityStatus = "pending" | "acceptable" | "rejected" | "needs_recapture";
export interface FlightSession { id: string; code: string; missionCode: string; droneId: string; pilot: string; takeoff: string; landing: string; plannedAltitude: number; averageAltitude: number; startedAt: string; endedAt?: string; durationMinutes: number; status: FlightStatus; qualityStatus: QualityStatus; waypoints: number; environment: string; notes: string; checklistPassed: boolean; createdBy?: string; }
export interface Checklist { id: string; flightId: string; flightCode: string; type: "pre-flight" | "post-flight"; batteryOk: boolean; weatherOk: boolean; gpsOk: boolean; cameraOk: boolean; depthSensorOk: boolean; storageOk: boolean; overallStatus: "passed" | "failed"; remarks: string; checkedBy: string; resolutionNotes?: string; }
export interface CapturedAsset { id: string; flightCode: string; entity: "media_assets" | "sensor_datasets" | "photogrammetry_products"; fileType: string; fileName: string; storagePath?: string; size: string; uploadStatus: "uploaded" | "uploading" | "failed"; location: string; latitude?: number; longitude?: number; altitude?: number; resolution?: string; qualityStatus: QualityStatus; createdBy?: string; }
export type ProcessingStatus = "queued" | "running" | "completed" | "failed" | "cancelled";
export type RunType = "tree_detection" | "species_classification" | "height_estimation" | "age_estimation" | "full_pipeline";
export interface ProcessingCandidate { rank: number; scientificName: string; commonName?: string; confidence: number; }
export interface ProcessingJob { id: string; missionCode: string; jobType: string; status: ProcessingStatus; runType: RunType; modelVersion: string; progress: number; inputSummary: string; outputSummary: string; startedAt: string; completedAt?: string; errorMessage?: string; parameters: string; targetTreeCode?: string; provider?: string; candidateSummary?: ProcessingCandidate[]; }
export interface TreeObservation { id: string; treeCode: string; missionCode: string; flightCode: string; sourceImage: string; location: string; latitude?: number; longitude?: number; crownPolygon: boolean; boundingBox: string; detectionConfidence: number; finalSpecies: string; commonName: string; finalHeight: number; estimatedAge: number; ageRange: string; validationStatus: string; classificationConfidence: number; }
export type AnnotationProjectStatus = "draft" | "active" | "review" | "complete" | "archived";
export type AnnotationType = "bounding_box" | "polygon" | "mixed";
export type AnnotationItemStatus = "queued" | "uploaded" | "in_progress" | "pending_review" | "review" | "approved" | "rejected";
export type AnnotationSplit = "train" | "valid" | "test" | "holdout";
export type AnnotationUploadSource = "manual" | "drone" | "orthomosaic_tile";
export type AnnotationKind = "bbox" | "polygon" | "point";
export type AnnotationSource = "human" | "model" | "import" | "field";
export type AnnotationBboxFormat = "normalized" | "pixel";
export type AnnotationReviewStatus = "seed" | "draft" | "pending_review" | "review" | "approved" | "rejected" | "corrected" | "ground_truth";
export type AnnotationReviewDecision = "approved" | "rejected" | "corrected" | "needs_more_work" | "needs_correction";
export type GroundTruthDecision = "matched" | "false_positive" | "false_negative" | "corrected";
export type AnnotationExportFormat = "coco" | "yolo" | "pascal_voc" | "geojson" | "csv";
export interface AnnotationBoundingBox { x: number; y: number; width: number; height: number; }
export interface AnnotationPoint { x: number; y: number; }
export interface AnnotationProject { id: string; code: string; name: string; description: string; missionCode: string; targetLabels: string[]; annotationType: AnnotationType; status: AnnotationProjectStatus; trainSplit: number; validSplit: number; testSplit: number; createdBy?: string; updatedAt?: string; }
export interface AnnotationItem { id: string; projectId: string; assetId?: string; sourceImage: string; imageWidth: number; imageHeight: number; split: AnnotationSplit; status: AnnotationItemStatus; priority: number; notes: string; uploadSource?: AnnotationUploadSource; gpsLatitude?: number; gpsLongitude?: number; assignedTo?: string; createdBy?: string; updatedAt?: string; }
export interface AnnotationObject { id: string; itemId: string; treeObservationId?: string; label: string; commonName: string; annotationKind: AnnotationKind; bbox?: AnnotationBoundingBox; bboxFormat?: AnnotationBboxFormat; polygon: AnnotationPoint[]; confidence: number; source: AnnotationSource; modelProvider?: string; modelVersion?: string; annotatorId?: string; reviewerId?: string; reviewStatus: AnnotationReviewStatus; isOccluded: boolean; isTruncated: boolean; qualityFlags: string[]; notes: string; createdBy?: string; updatedAt?: string; }
export interface AnnotationReview { id: string; objectId: string; decision: AnnotationReviewDecision; correctedLabel?: string; correctedBbox?: AnnotationBoundingBox; correctedPolygon?: AnnotationPoint[]; reviewerId?: string; notes: string; createdBy?: string; createdAt: string; }
export interface GroundTruthRecord { id: string; validationSessionId?: string; treeObservationId?: string; annotationObjectId?: string; assetId?: string; fieldCode: string; species: string; commonName: string; latitude?: number; longitude?: number; heightM?: number; crownDiameterM?: number; decision: GroundTruthDecision; validatorId?: string; validatorName: string; evidenceNotes: string; evidenceImageUrl?: string; capturedAt: string; createdBy?: string; }
export interface AnnotationExportRecord { id: string; projectId: string; format: AnnotationExportFormat; status: "queued" | "generated" | "failed"; itemCount: number; objectCount: number; storagePath?: string; manifest: Record<string, unknown>; generatedBy?: string; generatedAt: string; createdBy?: string; }
export type ModelStatus = "not_trained" | "training" | "trained" | "validated" | "tested" | "production_ready" | "deployed" | "failed" | "not_reliable";
export type ModelType = "object_detection" | "image_classification";
export type TrainingStatus = "queued" | "running" | "blocked" | "completed" | "failed";
export interface ModelVersion { id: string; modelName: string; version: string; datasetVersion: string; modelType: ModelType; modelFileUrl?: string; status: ModelStatus; mAP50?: number; precision?: number; recall?: number; f1Score?: number; confusionMatrixUrl?: string; trainedAt?: string; deployedAt?: string; createdBy?: string; }
export interface TrainingRun { id: string; modelVersionId?: string; startedBy?: string; datasetSnapshotId?: string; trainingStatus: TrainingStatus; trainImageCount: number; validImageCount: number; testImageCount: number; metrics: Record<string, unknown>; logsUrl?: string; createdAt: string; }
export interface PredictionResultRecord { id: string; imageId?: string; annotationId?: string; modelVersionId?: string; predictedSpeciesId?: string; confidence: number; top3Predictions: Record<string, unknown>[]; detectedClues: string[]; needsReview: boolean; createdAt: string; }
export interface DatasetSnapshot { id: string; projectId: string; snapshotName: string; totalImages: number; totalAnnotations: number; speciesDistribution: Record<string, unknown>; approvedCount: number; groundTruthCount: number; exportYoloUrl?: string; exportCocoUrl?: string; createdAt: string; }
export interface HeightAgeEstimate { id: string; treeCode: string; species: string; method: "LiDAR" | "Depth sensor" | "Photogrammetry" | "Manual"; height: number; heightConfidence: number; sourceDataset: string; estimatedAge: number; ageRange: string; growthModel: string; confidence: number; assumptions: string; }
export interface ValidationSession { id: string; site: string; missionCode: string; plot: string; validatedBy: string; method: string; date: string; groundTruthRecords: number; matched: number; falsePositive: number; falseNegative: number; corrected: number; status: string; createdBy?: string; }
export interface AccuracyMetric { id: string; label: string; value: string; sampleSize: number; notes: string; }
export type ReportType =
  | "Mission Monitoring Report"
  | "Survey Site Monitoring Report"
  | "Tree Detection and Count Report"
  | "Species Classification Report"
  | "Canopy Height Assessment"
  | "Age Approximation Summary"
  | "Ground-Truth Validation Report"
  | "AI Accuracy Evaluation Report"
  | "Environmental Monitoring Summary"
  | "LGU/DENR Monitoring Package"
  | "Dataset Annotation and Review Summary";

export type ReportStatus = "draft" | "ready_for_generation" | "generated" | "approved" | "archived";

export interface DataCompletenessItem {
  key: string;
  label: string;
  passed: boolean;
  severity: "critical" | "warning" | "info";
  message: string;
}

export interface Report {
  id: string;
  title: string;
  type: ReportType | string;
  audience: string;
  siteId?: string;
  siteName?: string;
  missionId?: string;
  missionCode?: string;
  flightIds?: string[];
  sections?: string[];
  mapsCharts?: string[];
  interpretation?: string;
  limitations?: string;
  recommendations?: string;
  status: ReportStatus | string;
  completenessScore?: number;
  completenessDetails?: DataCompletenessItem[];
  generatedAt: string;
  formats: string[];
  createdBy?: string;
  createdByName?: string;
  createdAt?: string;
}

export interface ExportedFileRecord {
  id: string;
  reportId?: string;
  missionId?: string;
  exportType: "PDF" | "CSV" | "XLSX" | "GeoJSON" | "KML";
  fileName: string;
  storagePath: string;
  fileSizeBytes: number;
  exportedBy: string;
  exportedByName?: string;
  exportedAt: string;
  downloadUrl?: string;
}
export interface UserRecord { id: string; name: string; email: string; role: string; organization: string; status: string; lastLogin: string; }
export interface AuditLog {
  id: string;
  user: string;
  username?: string;
  action: string;
  actionLabel?: string;
  outcome?: "Success" | "Failed" | "Denied" | string;
  record: string;
  entity: string;
  timestamp: string;
  ip: string;
  change: string;
}
export interface SpeciesReference { id: string; scientificName: string; commonName: string; localName: string; growthRate: number; description: string; active: boolean; classIndex?: number; labelClass?: string; identifyingMarks?: string[]; targetCount?: number; createdBy?: string; }
export interface GrowthModel { id: string; speciesId: string; name: string; formulaType: string; expression: string; minHeight?: number; maxHeight?: number; source: string; notes: string; }
export interface Notification {
  id: string;
  title: string;
  message: string;
  time: string;
  createdAt?: string;
  type: "info" | "success" | "warning" | "error";
  read: boolean;
  route?: string;
  eventType?: string;
  metadata?: Record<string, unknown>;
}
export type MapLayer = "Site boundary" | "Monitoring plots" | "Tree points" | "Crown polygons" | "Species distribution" | "Canopy height" | "Tree density" | "Orthomosaic";
export interface DashboardSettings { theme: "light" | "dark"; compactMode: boolean; showWeather: boolean; showFleetHealth: boolean; defaultMapLayer: MapLayer; refreshInterval: number; confidenceThreshold: number; notificationsEnabled: boolean; }

// Retained for compatibility with reusable legacy visualization modules.
export interface WeatherData { station: string; temperature: number; windSpeed: number; humidity: number; precipitation: number; condition: string; isFlightSafe: boolean; }
export interface FleetHealth { averageBattery: number; signalStrength: number; operational: number; total: number; maintenanceRequired: number; }
export interface SpeciesData { id: string; scientificName: string; commonName: string; distribution: number; treeCount: number; averageHeight: number; confidence: number; health: "Optimal" | "Watch" | "Stressed"; color: string; description: string; }
export interface BiomassRecord { id: string; sector: string; species: string; biomassDensity: number; carbonEstimate: number; medianAge: number; canopyDensity: number; meanHeight: number; surveyedAt: string; }
export interface WbsTask { id: string; task: string; owner: string; phase: "Foundation" | "Operations" | "AI Results" | "Validation" | "Reporting"; status: "Not Started" | "In Progress" | "Review" | "Completed"; progress: number; complexity: "Low" | "Medium" | "High"; }
