import { AlertCircle, CheckCircle2, FileVideo, Loader2, Upload } from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import { operationsApi, type FlightResource, type MissionResource } from "../../api/operations";
import { useApp } from "../../context/AppContext";
import { usePlatform } from "../../context/PlatformContext";
import { sensorsService } from "../../services/sensorsService";
import type { CapturedAsset, Sensor } from "../../types";
import { parseLatLng } from "../../utils/geo";
import { formatImageBytes, imageFileAccept, imageUploadLimitLabel } from "../../utils/imageUpload";
import { isSrtFile, parseSrtContent, type SrtParseResult } from "../../utils/srtParser";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

interface StartUploadModalProps {
  open: boolean;
  onClose: () => void;
  defaultEntity?: CapturedAsset["entity"];
  defaultMissionId?: string;
  defaultFlightCode?: string;
  imagesOnly?: boolean;
  onUploaded?: () => void;
}

type UploadCategory = "media_assets" | "video_telemetry" | "sensor_datasets";
type ImageUploadResult = { status: "Uploading" | "Uploaded" | "Rejected"; message?: string };

function flightCanAcceptUpload(flight: FlightResource, category: UploadCategory) {
  return flight.status === "flying" || flight.status === "completed"
    || (category === "media_assets" && flight.status === "planned");
}

const CATEGORY_OPTIONS: { value: UploadCategory; label: string }[] = [
  { value: "video_telemetry", label: "Drone Video with .SRT Telemetry" },
  { value: "media_assets", label: "RGB Images" },
  { value: "sensor_datasets", label: "LiDAR / depth / GPS-IMU" },
];

function isNetworkInterruption(failure: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (failure instanceof ApiError && failure.status === 0) return true;
  if (failure instanceof TypeError) return true;
  if (failure instanceof Error) {
    return /failed to fetch|networkerror|network|interrupted|timed out|abort|offline/i.test(failure.message);
  }
  return false;
}

function formatUploadError(failure: unknown, fallback: string): string {
  if (isNetworkInterruption(failure)) {
    return "Upload interrupted. Please retry.";
  }
  if (failure instanceof ApiError) {
    const firstFieldError = Object.values(failure.fieldErrors).flat().find((msg) => msg.trim().length > 0);
    if (firstFieldError) return firstFieldError;
  }
  return failure instanceof Error ? failure.message : fallback;
}

function humanFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function StartUploadModal({
  open,
  onClose,
  defaultEntity,
  defaultMissionId,
  defaultFlightCode,
  imagesOnly = false,
  onUploaded,
}: StartUploadModalProps) {
  const { missions: appMissions, flightSessions: appFlightSessions, sensors, uploadCapturedAsset } = useApp();
  const { capabilities } = usePlatform();
  const imageMaxBytes = capabilities?.limits?.image_upload_max_bytes;
  const initialCategory = imagesOnly || defaultEntity === "media_assets" ? "media_assets"
    : defaultEntity === "sensor_datasets" ? "sensor_datasets" : "video_telemetry";

  // Database missions and flight sessions state
  const [missions, setMissions] = useState<MissionResource[]>([]);
  const [selectedMissionId, setSelectedMissionId] = useState(defaultMissionId ?? "");
  const [loadingMissions, setLoadingMissions] = useState(false);
  const [missionsError, setMissionsError] = useState<string | null>(null);

  const [flights, setFlights] = useState<FlightResource[]>([]);
  const [selectedFlightId, setSelectedFlightId] = useState("");
  const [flightCode, setFlightCode] = useState(defaultFlightCode ?? "");
  const [loadingFlights, setLoadingFlights] = useState(false);
  const [flightsError, setFlightsError] = useState<string | null>(null);

  // Upload category & metadata
  const [category, setCategory] = useState<UploadCategory>(initialCategory);
  const [fileType, setFileType] = useState("");
  const [location, setLocation] = useState("");
  const [altitude, setAltitude] = useState("");
  const [sensorId, setSensorId] = useState("");
  const [loadedSensors, setLoadedSensors] = useState<Sensor[]>([]);
  const [datasetType, setDatasetType] = useState<"lidar_point_cloud" | "depth_map" | "gps_log" | "imu_log">("lidar_point_cloud");
  const [files, setFiles] = useState<FileList | null>(null);

  // Video & SRT companion state
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [srtFile, setSrtFile] = useState<File | null>(null);
  const [srtParseResult, setSrtParseResult] = useState<SrtParseResult | null>(null);
  const [parsingSrt, setParsingSrt] = useState(false);

  // Live upload progress tracking
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [imageResults, setImageResults] = useState<Record<number, ImageUploadResult>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 1. Fetch actual missions from the database when modal opens
  useEffect(() => {
    if (!open) return;

    setCategory(initialCategory);

    setLoadingMissions(true);
    setMissionsError(null);

    const request = imagesOnly && defaultMissionId
      ? operationsApi.getMission(defaultMissionId).then(({ mission }) => [mission])
      : operationsApi.listMissions({ per_page: 100 });
    let active = true;
    request
      .then((items) => {
        if (!active) return;
        setMissions(items);
        if (defaultMissionId && items.some((m) => m.mission_id === defaultMissionId)) {
          setSelectedMissionId(defaultMissionId);
        } else if (items.length === 1) {
          setSelectedMissionId(items[0].mission_id);
        }
      })
      .catch((err) => {
        if (!active) return;
        console.warn("Could not load missions from API, falling back to cached context:", err);
        if (appMissions.length > 0) {
          const fallbackMissions: MissionResource[] = appMissions.map((m) => ({
            mission_id: m.id,
            site_id: m.siteId,
            mission_code: m.code,
            mission_title: m.title,
            mission_objective: m.objective,
            status: (m.status as MissionResource["status"]) || "planned",
          }));
          setMissions(fallbackMissions);
          if (defaultMissionId) setSelectedMissionId(defaultMissionId);
          else if (fallbackMissions.length === 1) setSelectedMissionId(fallbackMissions[0].mission_id);
        } else {
          setMissionsError("Unable to load missions from the database.");
        }
      })
      .finally(() => {
        if (active) setLoadingMissions(false);
      });
    return () => { active = false; };
  }, [open, initialCategory, imagesOnly, defaultMissionId, appMissions]);

  // 2.5 Fetch registered sensors when uploading sensor datasets if context hasn't loaded them yet
  const availableSensors = sensors.length > 0 ? sensors : loadedSensors;
  useEffect(() => {
    if (!open || category !== "sensor_datasets" || sensors.length > 0) return;
    let active = true;
    sensorsService.list()
      .then((items) => {
        if (active) setLoadedSensors(items);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [open, category, sensors.length]);

  useEffect(() => {
    if (!open || category !== "sensor_datasets" || sensorId || availableSensors.length === 0) return;
    const lidar = availableSensors.find((item) => item.type === "LiDAR");
    if (lidar) setSensorId(lidar.id);
    else if (availableSensors.length === 1) setSensorId(availableSensors[0].id);
  }, [open, category, sensorId, availableSensors]);

  // 3. Fetch actual flight sessions for selected mission from the database
  useEffect(() => {
    if (!open) return;

    if (!selectedMissionId) {
      setFlights([]);
      setSelectedFlightId("");
      setFlightCode("");
      return;
    }

    setLoadingFlights(true);
    setFlightsError(null);

    let active = true;
    operationsApi.listFlights(selectedMissionId, { per_page: 100 })
      .then((items) => {
        if (!active) return;
        setFlights(items);
        if (defaultFlightCode && items.some((f) => f.flight_code === defaultFlightCode)) {
          const matched = items.find((f) => f.flight_code === defaultFlightCode);
          if (matched) {
            setSelectedFlightId(matched.flight_session_id);
            setFlightCode(matched.flight_code);
          }
        } else if (items.length === 1) {
          setSelectedFlightId(items[0].flight_session_id);
          setFlightCode(items[0].flight_code);
        } else {
          setSelectedFlightId("");
          setFlightCode("");
        }
      })
      .catch((err) => {
        if (!active) return;
        console.warn("Could not load flights from API, falling back to cached context:", err);
        const currentMission = missions.find((m) => m.mission_id === selectedMissionId);
        const missionCode = currentMission?.mission_code;
        const fallbackFlights = appFlightSessions
          .filter((f) => missionCode && f.missionCode === missionCode)
          .map((f): FlightResource => ({
            flight_session_id: f.id,
            mission_id: selectedMissionId,
            drone_id: f.droneId,
            pilot_user_id: f.pilot,
            flight_code: f.code,
            flight_mode: "manual",
            status: (f.status as FlightResource["status"]) || "completed",
            quality_status: "pending",
          }));
        setFlights(fallbackFlights);
        if (fallbackFlights.length === 1) {
          setSelectedFlightId(fallbackFlights[0].flight_session_id);
          setFlightCode(fallbackFlights[0].flight_code);
        }
      })
      .finally(() => {
        if (active) setLoadingFlights(false);
      });
    return () => { active = false; };
  }, [open, selectedMissionId, defaultFlightCode, missions, appFlightSessions]);

  // 3. Auto-populate flight telemetry attributes if available
  useEffect(() => {
    const selectedFlight = flights.find((f) => f.flight_session_id === selectedFlightId);
    if (!selectedFlight) return;

    if (!altitude) {
      const alt = selectedFlight.actual_avg_altitude_meters ?? selectedFlight.planned_altitude_meters;
      if (alt) setAltitude(String(alt));
    }
    if (category !== "media_assets" && !location && selectedFlight.takeoff_location?.coordinates) {
      const [lng, lat] = selectedFlight.takeoff_location.coordinates;
      setLocation(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
    }
  }, [selectedFlightId, flights, altitude, location, category]);

  const close = () => {
    setSelectedMissionId(defaultMissionId ?? "");
    setSelectedFlightId("");
    setFlightCode(defaultFlightCode ?? "");
    setCategory(initialCategory);
    setFileType("");
    setLocation("");
    setAltitude("");
    setSensorId("");
    setFiles(null);
    setImageResults({});
    setMissions([]);
    setFlights([]);
    setVideoFile(null);
    setSrtFile(null);
    setSrtParseResult(null);
    setUploadProgress(null);
    setError(null);
    onClose();
  };

  const handleVideoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (file && isSrtFile(file.name, file.type)) {
      setError("Please select the video file (.mp4, .mov) in the video slot, and the .SRT file in the telemetry slot.");
      return;
    }
    setVideoFile(file);
    setError(null);
  };

  const handleSrtChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSrtFile(null);
      setSrtParseResult(null);
      return;
    }
    if (!isSrtFile(file.name, file.type)) {
      setError("Please select a valid .SRT telemetry subtitle file.");
      return;
    }
    setSrtFile(file);
    setParsingSrt(true);
    setError(null);
    try {
      const text = await file.text();
      const parsed = parseSrtContent(text);
      setSrtParseResult(parsed);
      if (parsed.valid && parsed.centerCoordinates) {
        // Auto-fill location if not already manually set
        setLocation(`${parsed.centerCoordinates.latitude.toFixed(6)}, ${parsed.centerCoordinates.longitude.toFixed(6)}`);
        if (parsed.centerCoordinates.altitude !== undefined) {
          setAltitude(parsed.centerCoordinates.altitude.toFixed(1));
        }
      }
    } catch {
      setError("Failed to read the .SRT file from disk.");
      setSrtParseResult(null);
    } finally {
      setParsingSrt(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || !isFormValid) return;
    setError(null);

    if (category === "video_telemetry") {
      if (!videoFile) {
        setError("Select a drone video file to upload.");
        return;
      }
      if (!srtFile) {
        setError("A companion .SRT file containing GPS coordinates is required for spatial drone mapping.");
        return;
      }
      if (srtParseResult && !srtParseResult.valid) {
        setError(srtParseResult.error || "The selected .SRT file does not contain valid GPS coordinates.");
        return;
      }
      if (location.trim() && !parseLatLng(location)) {
        setError("Location must use valid latitude, longitude values.");
        return;
      }

      setSubmitting(true);
      setUploadProgress(0);
      try {
        await uploadCapturedAsset({
          file: videoFile,
          flightCode,
          flightSessionId: selectedFlightId,
          entity: "media_assets",
          fileType: fileType || videoFile.type || "video/mp4",
          location,
          altitude: altitude ? Number(altitude) : undefined,
          srtFile,
          onProgress: (percent) => setUploadProgress(percent),
        });
        close();
      } catch (failure) {
        setError(formatUploadError(failure, "The video upload could not be finalized."));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (category === "media_assets") {
      if (!files?.length) return;
      if (location.trim() && !parseLatLng(location)) {
        setError("Location must use valid latitude, longitude values.");
        return;
      }

      setSubmitting(true);
      setUploadProgress(0);
      let uploaded = false;
      try {
        const fileList = Array.from(files);
        for (let i = 0; i < fileList.length; i++) {
          const file = fileList[i];
          if (imageResults[i]?.status === "Uploaded") {
            setUploadProgress(Math.round(((i + 1) / fileList.length) * 100));
            continue;
          }
          setImageResults((items) => ({ ...items, [i]: { status: "Uploading" } }));
          try {
            await uploadCapturedAsset({
              file,
              flightCode,
              flightSessionId: selectedFlightId,
              entity: "media_assets",
              imageOnly: true,
              fileType: fileType || file.type || "image/jpeg",
              location,
              altitude: altitude ? Number(altitude) : undefined,
              onProgress: (percent) => setUploadProgress(Math.round(((i + percent / 100) / fileList.length) * 100)),
            });
            uploaded = true;
            setImageResults((items) => ({ ...items, [i]: { status: "Uploaded" } }));
          } catch (failure) {
            const message = formatUploadError(failure, "The upload could not be finalized.");
            setImageResults((items) => ({ ...items, [i]: { status: "Rejected", message } }));
          } finally {
            setUploadProgress(Math.round(((i + 1) / fileList.length) * 100));
          }
        }
      } finally {
        setSubmitting(false);
        if (uploaded) onUploaded?.();
      }
      return;
    }

    if (category === "sensor_datasets") {
      if (!files?.length) return;
      if (!sensorId) {
        setError("Select the registered sensor that produced this dataset.");
        return;
      }

      setSubmitting(true);
      setUploadProgress(0);
      try {
        const fileList = Array.from(files);
        for (let i = 0; i < fileList.length; i++) {
          const file = fileList[i];
          await uploadCapturedAsset({
            file,
            flightCode,
            flightSessionId: selectedFlightId,
            entity: "sensor_datasets",
            fileType: fileType || file.type || (/\.e57$/i.test(file.name) ? "E57" : "Unknown"),
            location,
            altitude: altitude ? Number(altitude) : undefined,
            sensorId,
            datasetType: /\.e57$/i.test(file.name) ? "lidar_point_cloud" : datasetType,
            onProgress: (percent) => {
              const overallPercent = Math.round(((i + percent / 100) / fileList.length) * 100);
              setUploadProgress(overallPercent);
            },
          });
        }
        onUploaded?.();
        close();
      } catch (failure) {
        setError(formatUploadError(failure, "The upload could not be finalized."));
      } finally {
        setSubmitting(false);
      }
    }
  };

  const selectedMission = missions.find((m) => m.mission_id === selectedMissionId);
  const blockedMissionStatuses = category === "media_assets" ? ["processing", "completed", "failed", "cancelled"] : ["failed", "cancelled"];
  const isMissionEligible = selectedMission ? !blockedMissionStatuses.includes(selectedMission.status) : false;
  const selectedFlight = flights.find((f) => f.flight_session_id === selectedFlightId);
  const isFlightEligible = selectedFlight ? flightCanAcceptUpload(selectedFlight, category) : false;
  const imageFiles = category === "media_assets" && files ? Array.from(files) : [];
  const allImagesUploaded = imageFiles.length > 0 && imageFiles.every((_, i) => imageResults[i]?.status === "Uploaded");
  const hasImageResults = Object.keys(imageResults).length > 0;

  const isFormValid = (() => {
    if (!selectedMissionId || !selectedFlightId || !flightCode) return false;
    if (loadingMissions || loadingFlights || !isMissionEligible || !isFlightEligible) return false;
    if (category === "video_telemetry") {
      return Boolean(videoFile && srtFile);
    }
    if (category === "sensor_datasets") {
      return Boolean(files?.length && sensorId);
    }
    return Boolean(files?.length) && !allImagesUploaded;
  })();

  return (
    <Modal description="Select a flight session and attach captured evidence." onClose={() => { if (!submitting) close(); }} open={open} title={imagesOnly ? "Upload images" : "Upload Dataset"}>
      <form className="form-grid" onSubmit={submit}>
        {error && <p className="auth-error field--wide" role="alert">{error}</p>}

        {/* Mission Selector from Database */}
        <label className="field field--wide">
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Mission <b>*</b></span>
            {loadingMissions && (
              <small style={{ color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Loader2 className="spinner" size={12} /> Loading missions from database...
              </small>
            )}
          </span>
          <select
            required
            disabled={submitting || loadingMissions || imagesOnly}
            value={selectedMissionId}
            onChange={(e) => {
              setSelectedMissionId(e.target.value);
              setSelectedFlightId("");
              setFlightCode("");
              setImageResults({});
            }}
          >
            <option value="">Select mission from database</option>
            {missions.map((m) => (
              <option key={m.mission_id} value={m.mission_id}>
                {m.mission_code} — {m.mission_title} ({m.status.toUpperCase()})
              </option>
            ))}
          </select>
          {missionsError && (
            <small className="field__helper" style={{ color: "var(--danger)" }}>
              {missionsError}
            </small>
          )}
          {!loadingMissions && missions.length === 0 && (
            <small className="field__helper" style={{ color: "var(--warning)" }}>
              No missions found in the database.
            </small>
          )}
        </label>

        {/* Flight Session Selector */}
        <label className="field field--wide">
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Flight session <b>*</b></span>
            {loadingFlights && (
              <small style={{ color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Loader2 className="spinner" size={12} /> Fetching flight sessions...
              </small>
            )}
          </span>
          <select
            required
            disabled={submitting || !selectedMissionId || loadingFlights}
            value={selectedFlightId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedFlightId(id);
              const found = flights.find((f) => f.flight_session_id === id);
              setFlightCode(found?.flight_code ?? "");
              setImageResults({});
            }}
          >
            <option value="">
              {!selectedMissionId
                ? "— First select a mission above —"
                : loadingFlights
                ? "Loading flight sessions..."
                : flights.length === 0
                ? "No flight sessions found for this mission"
                : "Select flight session"}
            </option>
            {flights.map((f) => {
              const eligible = flightCanAcceptUpload(f, category);
              return (
                <option key={f.flight_session_id} value={f.flight_session_id}>
                  {f.flight_code} · {f.status.toUpperCase()} ({f.flight_mode}){eligible ? " ✓" : " — Ineligible"}
                </option>
              );
            })}
          </select>
          {flightsError && (
            <small className="field__helper" style={{ color: "var(--danger)" }}>
              {flightsError}
            </small>
          )}
          {selectedMissionId && !loadingFlights && flights.length === 0 && (
            <small className="field__helper" style={{ color: "var(--warning)" }}>
              This mission has no flight sessions recorded in the database yet.
            </small>
          )}
        </label>

        {/* Ineligible mission warning */}
        {selectedMission && !isMissionEligible && (
          <div className="field--wide">
            <div className="upload-telemetry-card upload-telemetry-card--warning">
              <AlertCircle className="upload-telemetry-card__icon" size={18} />
              <div className="upload-telemetry-card__content">
                <span className="upload-telemetry-card__title">
                  Ineligible Mission: {selectedMission.mission_code} ({selectedMission.status.toUpperCase()})
                </span>
                <span className="upload-telemetry-card__subtitle">
                  Images cannot be added to a mission with status {selectedMission.status}.
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Ineligible flight warning */}
        {selectedFlight && !isFlightEligible && (
          <div className="field--wide">
            <div className="upload-telemetry-card upload-telemetry-card--warning">
              <AlertCircle className="upload-telemetry-card__icon" size={18} />
              <div className="upload-telemetry-card__content">
                <span className="upload-telemetry-card__title">
                  Ineligible Flight Session: {selectedFlight.flight_code} ({selectedFlight.status.toUpperCase()})
                </span>
                <span className="upload-telemetry-card__subtitle">
                  {category === "media_assets"
                    ? "Select a planned, flying, or completed flight session to upload images."
                    : "Select a flying or completed flight session to upload this dataset."}
                </span>
              </div>
            </div>
          </div>
        )}

        {!imagesOnly && <label className="field field--wide">
          <span>Dataset category <b>*</b></span>
          <select required disabled={submitting} value={category} onChange={(e) => {
            setCategory(e.target.value as UploadCategory);
            setFiles(null);
            setImageResults({});
            setLocation("");
            setError(null);
          }}>
            {CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>}

        {/* Video + .SRT Telemetry Slots */}
        {category === "video_telemetry" && (
          <>
            <label className="field field--wide">
              <span>Select drone video file (.mp4, .mov) <b>*</b></span>
              <input
                required
                accept=".mp4,.mov,.avi,.mkv,.webm,video/*"
                type="file"
                onChange={handleVideoChange}
              />
              {videoFile && (
                <small className="field__helper" style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 4 }}>
                  <FileVideo size={14} />
                  <strong>{videoFile.name}</strong> ({humanFileSize(videoFile.size)})
                </small>
              )}
            </label>

            <label className="field field--wide">
              <span>Companion .SRT telemetry file <b>*</b></span>
              <input
                required
                accept=".srt"
                type="file"
                onChange={handleSrtChange}
              />
              <small className="field__helper">
                Required for flight path coordinate extraction and geospatial tree localization.
              </small>
            </label>

            {/* Parsed Telemetry Details Card */}
            {srtFile && srtParseResult && (
              <div className="field--wide">
                {srtParseResult.valid ? (
                  <div className="upload-telemetry-card">
                    <CheckCircle2 className="upload-telemetry-card__icon" size={18} />
                    <div className="upload-telemetry-card__content">
                      <span className="upload-telemetry-card__title">
                        Telemetry Linked: {srtFile.name}
                      </span>
                      <span className="upload-telemetry-card__subtitle">
                        {srtParseResult.summary}
                        {srtParseResult.centerCoordinates?.altitude !== undefined
                          ? ` · Altitude: ${srtParseResult.centerCoordinates.altitude.toFixed(1)}m`
                          : ""}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="upload-telemetry-card upload-telemetry-card--warning">
                    <AlertCircle className="upload-telemetry-card__icon" size={18} />
                    <div className="upload-telemetry-card__content">
                      <span className="upload-telemetry-card__title">
                        Telemetry Coordinates Missing
                      </span>
                      <span className="upload-telemetry-card__subtitle">
                        {srtParseResult.error ?? "No valid GPS latitude/longitude coordinates could be extracted from this .SRT file."}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
            {parsingSrt && (
              <div className="field--wide">
                <small style={{ color: "var(--text-muted)" }}>Parsing GPS subtitle track...</small>
              </div>
            )}
          </>
        )}

        {/* Standard Images Multi-file */}
        {category === "media_assets" && (
          <label className="field field--wide">
            <span>Select file(s) <b>*</b></span>
            <input
              required
              accept={imageFileAccept}
              disabled={submitting}
              multiple
              type="file"
              onChange={(e) => {
                setFiles(e.target.files);
                setImageResults({});
                setError(null);
              }}
            />
            {imageMaxBytes ? <small className="field__helper">JPEG, PNG, TIFF, or WebP. Up to {imageUploadLimitLabel(imageMaxBytes)} per image.</small> : null}
          </label>
        )}

        {imageFiles.length > 0 && (
          <ul className="field--wide image-upload-results" aria-label="Image upload results" aria-live="polite">
            {imageFiles.map((file, index) => (
              <li key={index} className="image-upload-results__item">
                <span className="image-upload-results__name">{file.name}</span>
                <span className="image-upload-results__size">{formatImageBytes(file.size)}</span>
                <span>{imageResults[index]?.status ?? "Ready"}</span>
                {imageResults[index]?.message && <p className="image-upload-results__error">{imageResults[index].message}</p>}
              </li>
            ))}
          </ul>
        )}

        {/* Sensor Datasets Multi-file & Controls */}
        {category === "sensor_datasets" && (
          <>
            <label className="field field--wide">
              <span>Select file(s) <b>*</b></span>
              <input
                required
                accept=".e57,.laz,.las,.csv,.bin,.tif,.tiff"
                disabled={submitting}
                multiple
                type="file"
                onChange={(e) => {
                  const selected = e.target.files;
                  setFiles(selected);
                  if (selected && Array.from(selected).some((f) => /\.e57$/i.test(f.name))) {
                    setDatasetType("lidar_point_cloud");
                  }
                  setError(null);
                }}
              />
              <small className="field__helper">
                Supports terrestrial/aerial LiDAR point clouds (<code>.e57</code>, <code>.laz</code>, <code>.las</code>), depth maps, and GPS/IMU logs. Uploading an <code>.e57</code> file automatically queues background spatial processing, panorama extraction, and fingerprint-verified profile matching.
              </small>
            </label>
            <label className="field">
              <span>Registered sensor <b>*</b></span>
              <select required disabled={submitting} value={sensorId} onChange={(event) => setSensorId(event.target.value)}>
                <option value="">Select sensor</option>
                {availableSensors.map((sensor) => <option key={sensor.id} value={sensor.id}>{sensor.name} · {sensor.type}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Dataset type <b>*</b></span>
              <select required disabled={submitting} value={datasetType} onChange={(event) => setDatasetType(event.target.value as typeof datasetType)}>
                <option value="lidar_point_cloud">LiDAR point cloud</option>
                <option value="depth_map">Depth map</option>
                <option value="gps_log">GPS log</option>
                <option value="imu_log">IMU log</option>
              </select>
            </label>
          </>
        )}

        <label className="field">
          <span>Dataset label / description</span>
          <input
            placeholder={category === "video_telemetry" ? "Drone Aerial Flight Video" : "RGB imagery"}
            value={fileType}
            onChange={(e) => setFileType(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Capture altitude (m)</span>
          <input
            type="number"
            step="any"
            value={altitude}
            placeholder={category === "video_telemetry" && srtParseResult?.centerCoordinates?.altitude ? `${srtParseResult.centerCoordinates.altitude.toFixed(1)} (from .SRT)` : "Optional altitude"}
            onChange={(e) => setAltitude(e.target.value)}
          />
        </label>

        <label className="field field--wide">
          <span>Location</span>
          <input
            placeholder="9.596900, 123.118200"
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              setError(null);
            }}
          />
          <small className="field__helper">
            {category === "media_assets"
              ? "Optional latitude, longitude override. Leave blank to use GPS embedded in each image."
              : category === "video_telemetry" && srtParseResult?.valid
                ? "Coordinates auto-extracted from .SRT telemetry center."
                : "Optional WGS84 latitude, longitude coordinates."}
          </small>
        </label>

        {/* Live Upload Progress Feedback */}
        {submitting && (
          <div className="field--wide upload-progress-card">
            <div className="upload-progress-header">
              <span>Streaming data to private storage target...</span>
              <strong>{uploadProgress !== null ? `${uploadProgress}%` : "Transferring..."}</strong>
            </div>
            <div className="upload-progress-bar">
              <div
                className="upload-progress-bar__fill"
                style={{ width: `${uploadProgress ?? 10}%` }}
              />
            </div>
          </div>
        )}

        <div className="modal-actions field--wide">
          <Button disabled={submitting} type="button" variant={allImagesUploaded ? "primary" : "ghost"} onClick={close}>
            {allImagesUploaded ? "Done" : hasImageResults ? "Close" : "Cancel"}
          </Button>
          {!allImagesUploaded && <Button disabled={submitting || !isFormValid} icon={<Upload size={16} />} type="submit">
            {submitting
              ? (uploadProgress !== null ? `Uploading (${uploadProgress}%)...` : "Finalizing...")
              : selectedMission && !isMissionEligible
              ? `Mission Status Is ${selectedMission.status}`
              : selectedFlight && !isFlightEligible
              ? "Select an eligible flight"
              : category === "media_assets"
                ? hasImageResults ? "Retry rejected images" : "Upload images"
                : "Upload Dataset"}
          </Button>}
        </div>
      </form>
    </Modal>
  );
}
