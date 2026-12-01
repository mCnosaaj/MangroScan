import {
  BatteryCharging,
  Check,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  CloudSun,
  HardDrive,
  Navigation,
  Radar,
  Camera,
  ShieldAlert,
  ShieldCheck,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import type { ChecklistResource } from "../../api/operations";
import { Button } from "../common/Button";
import { StatusBadge } from "../common/StatusBadge";

export type ChecklistBooleanKey =
  | "battery_ok"
  | "weather_ok"
  | "gps_ok"
  | "camera_ok"
  | "lidar_depth_ok"
  | "storage_ok";

export type ChecklistSubmissionPayload = Omit<
  ChecklistResource,
  "checklist_id" | "flight_session_id" | "checked_by" | "created_at"
>;

interface ChecklistItemConfig {
  key: ChecklistBooleanKey;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
}

const CHECKLIST_ITEMS: readonly ChecklistItemConfig[] = [
  {
    key: "battery_ok",
    label: "Battery and power",
    shortLabel: "Battery",
    description: "Pack voltage balanced, latches locked, reserve above sortie budget.",
    icon: BatteryCharging,
  },
  {
    key: "weather_ok",
    label: "Weather and wind",
    shortLabel: "Weather",
    description: "Surface gusts, visibility, and precipitation within operating limits.",
    icon: CloudSun,
  },
  {
    key: "gps_ok",
    label: "GNSS and home lock",
    shortLabel: "GNSS lock",
    description: "Multi-satellite fix stable, compass calibrated, RTH altitude set.",
    icon: Navigation,
  },
  {
    key: "camera_ok",
    label: "RGB camera and gimbal",
    shortLabel: "RGB camera",
    description: "Gimbal unlocked, lens clean, exposure and shutter capture verified.",
    icon: Camera,
  },
  {
    key: "lidar_depth_ok",
    label: "LiDAR and depth sensor",
    shortLabel: "LiDAR sensor",
    description: "Optical window clear, ranging active, and telemetry stream steady.",
    icon: Radar,
  },
  {
    key: "storage_ok",
    label: "Onboard storage",
    shortLabel: "Storage",
    description: "Flight media card mounted with free capacity for the full sortie.",
    icon: HardDrive,
  },
];

const INITIAL_CHECKS: Record<ChecklistBooleanKey, boolean> = {
  battery_ok: false,
  weather_ok: false,
  gps_ok: false,
  camera_ok: false,
  lidar_depth_ok: false,
  storage_ok: false,
};

interface NormalizedChecklist {
  checklistId: string;
  checklistType: "pre_flight" | "post_flight";
  overallStatus: "passed" | "failed" | "conditional";
  remarks: string;
  createdAt: string;
  checks: Record<ChecklistBooleanKey, boolean>;
}

function normalizeChecklist(raw: Record<string, unknown>, index: number): NormalizedChecklist {
  const rawType = String(raw.checklist_type ?? "pre_flight").toLowerCase();
  const rawStatus = String(raw.overall_status ?? "failed").toLowerCase();
  return {
    checklistId: String(raw.checklist_id ?? `checklist-${index}`),
    checklistType: rawType === "post_flight" ? "post_flight" : "pre_flight",
    overallStatus: rawStatus === "passed" || rawStatus === "conditional" ? rawStatus : "failed",
    remarks: typeof raw.remarks === "string" ? raw.remarks.trim() : "",
    createdAt: typeof raw.created_at === "string" ? raw.created_at : "",
    checks: {
      battery_ok: Boolean(raw.battery_ok),
      weather_ok: Boolean(raw.weather_ok),
      gps_ok: Boolean(raw.gps_ok),
      camera_ok: Boolean(raw.camera_ok),
      lidar_depth_ok: Boolean(raw.lidar_depth_ok),
      storage_ok: Boolean(raw.storage_ok),
    },
  };
}

function formatChecklistTimestamp(iso: string): string {
  if (!iso) return "Recorded";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

interface FlightChecklistPanelProps {
  flightStatus: string;
  checklists: ReadonlyArray<Record<string, unknown>>;
  canSubmit: boolean;
  busy: boolean;
  onSubmitChecklist: (payload: ChecklistSubmissionPayload) => Promise<void>;
}

export function FlightChecklistPanel({
  flightStatus,
  checklists,
  canSubmit,
  busy,
  onSubmitChecklist,
}: FlightChecklistPanelProps) {
  const verdictId = useId();
  const remarksId = useId();

  const parsedChecklists = useMemo(
    () => checklists.map((item, idx) => normalizeChecklist(item, idx)),
    [checklists],
  );

  const preFlightPassed = useMemo(
    () =>
      parsedChecklists.some(
        (item) => item.checklistType === "pre_flight" && item.overallStatus === "passed",
      ),
    [parsedChecklists],
  );

  const postFlightRecorded = useMemo(
    () => parsedChecklists.some((item) => item.checklistType === "post_flight"),
    [parsedChecklists],
  );

  const activeChecklistType: "pre_flight" | "post_flight" | null = useMemo(() => {
    if (!canSubmit) return null;
    if (flightStatus === "planned" && !preFlightPassed) return "pre_flight";
    if (["completed", "aborted", "failed"].includes(flightStatus) && !postFlightRecorded) {
      return "post_flight";
    }
    return null;
  }, [canSubmit, flightStatus, postFlightRecorded, preFlightPassed]);

  const [checks, setChecks] = useState<Record<ChecklistBooleanKey, boolean>>(INITIAL_CHECKS);
  const [verdict, setVerdict] = useState<"passed" | "failed" | "conditional">("failed");
  const [remarks, setRemarks] = useState("");

  const readyCount = useMemo(
    () => CHECKLIST_ITEMS.filter((item) => checks[item.key]).length,
    [checks],
  );
  const allReady = readyCount === CHECKLIST_ITEMS.length;
  const progressPercent = Math.round((readyCount / CHECKLIST_ITEMS.length) * 100);

  useEffect(() => {
    setVerdict((current) => {
      if (allReady) return current === "conditional" ? "conditional" : "passed";
      return current === "passed" ? "failed" : current;
    });
  }, [allReady]);

  const toggleAllChecks = () => {
    const nextValue = !allReady;
    setChecks({
      battery_ok: nextValue,
      weather_ok: nextValue,
      gps_ok: nextValue,
      camera_ok: nextValue,
      lidar_depth_ok: nextValue,
      storage_ok: nextValue,
    });
  };

  const handleSubmit = async () => {
    if (!activeChecklistType || busy) return;
    const safeVerdict = verdict === "passed" && !allReady ? "failed" : verdict;
    await onSubmitChecklist({
      checklist_type: activeChecklistType,
      ...checks,
      overall_status: safeVerdict,
      remarks: remarks.trim() || undefined,
    });
    setChecks(INITIAL_CHECKS);
    setVerdict("failed");
    setRemarks("");
  };

  if (!activeChecklistType && parsedChecklists.length === 0) {
    return null;
  }

  const isPreFlight = activeChecklistType === "pre_flight";

  return (
    <div className="flight-checklist-stack">
      {activeChecklistType ? (
        <section className="panel flight-checklist-panel" aria-label={isPreFlight ? "Pre-flight safety checklist" : "Post-flight inspection checklist"}>
          <div className="panel__header flight-checklist-panel__header">
            <div className="flight-checklist-panel__title">
              <span className="section-kicker">
                {isPreFlight ? "Flight readiness" : "Post-flight wrap-up"}
              </span>
              <h2>
                {isPreFlight
                  ? "Pre-flight safety checklist"
                  : "Post-flight inspection checklist"}
              </h2>
              <p className="flight-checklist-panel__subtitle">
                {isPreFlight
                  ? "Verify all six airframe, sensor, and field subsystems before clearing this sortie for launch."
                  : "Inspect airframe, payload telemetry, and captured storage after aircraft recovery."}
              </p>
            </div>

            <div className="flight-checklist-panel__controls">
              <span
                className={`flight-checklist-progress-pill${allReady ? " is-complete" : ""}`}
                aria-live="polite"
              >
                {allReady ? <ShieldCheck aria-hidden="true" size={14} /> : <ClipboardCheck aria-hidden="true" size={14} />}
                <span>
                  {readyCount} / {CHECKLIST_ITEMS.length} verified
                </span>
              </span>
              <Button
                size="sm"
                type="button"
                variant="outline"
                onClick={toggleAllChecks}
                disabled={busy}
              >
                {allReady ? "Reset checks" : "Mark all verified"}
              </Button>
            </div>
          </div>

          <div className="flight-checklist-progress" aria-hidden="true">
            <div
              className={`flight-checklist-progress__fill${allReady ? " is-complete" : ""}`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="flight-checklist-grid" role="group" aria-label="Subsystem readiness checks">
            {CHECKLIST_ITEMS.map((item) => {
              const Icon = item.icon;
              const checked = checks[item.key];
              return (
                <label
                  key={item.key}
                  className={`flight-checklist-card${checked ? " is-verified" : ""}`}
                >
                  <input
                    checked={checked}
                    className="flight-checklist-card__input"
                    disabled={busy}
                    type="checkbox"
                    onChange={(event) =>
                      setChecks((current) => ({
                        ...current,
                        [item.key]: event.target.checked,
                      }))
                    }
                  />
                  <span className="flight-checklist-card__icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span className="flight-checklist-card__body">
                    <span className="flight-checklist-card__title">{item.label}</span>
                    <span className="flight-checklist-card__desc">{item.description}</span>
                  </span>
                  <span className="flight-checklist-card__state" aria-hidden="true">
                    {checked ? (
                      <>
                        <Check size={13} strokeWidth={2.5} />
                        <span>Verified</span>
                      </>
                    ) : (
                      <>
                        <Circle size={12} />
                        <span>Pending</span>
                      </>
                    )}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="flight-checklist-notes-row">
            <div className="flight-checklist-field">
              <label htmlFor={verdictId}>Inspection verdict</label>
              <select
                id={verdictId}
                disabled={busy}
                value={verdict}
                onChange={(event) =>
                  setVerdict(event.target.value as "passed" | "failed" | "conditional")
                }
              >
                <option disabled={!allReady} value="passed">
                  Passed — cleared for {isPreFlight ? "takeoff" : "archive"}
                </option>
                <option value="conditional">Conditional — log exception note</option>
                <option value="failed">Failed — hold flight status</option>
              </select>
              {!allReady ? (
                <small className="flight-checklist-field__hint">
                  Verify all {CHECKLIST_ITEMS.length} checks to unlock a Passed verdict.
                </small>
              ) : null}
            </div>

            <div className="flight-checklist-field">
              <label htmlFor={remarksId}>
                Operator remarks <span className="flight-checklist-optional">(optional)</span>
              </label>
              <textarea
                id={remarksId}
                disabled={busy}
                maxLength={500}
                placeholder="e.g., Wind 6 kt SE, 19 GNSS satellites locked, ND16 filter fitted."
                rows={2}
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />
            </div>
          </div>

          <div className="flight-checklist-actions">
            <div className="flight-checklist-actions__summary">
              {allReady ? (
                <span className="is-ready">
                  <ShieldCheck aria-hidden="true" size={16} />
                  {isPreFlight
                    ? "All subsystems verified — recording Passed enables Start flight."
                    : "All post-flight checks verified — ready to log inspection."}
                </span>
              ) : (
                <span>
                  <ShieldAlert aria-hidden="true" size={16} />
                  {CHECKLIST_ITEMS.length - readyCount} check
                  {CHECKLIST_ITEMS.length - readyCount === 1 ? "" : "s"} remaining before full
                  clearance.
                </span>
              )}
            </div>
            <Button
              loading={busy}
              type="button"
              variant={allReady && verdict === "passed" ? "success" : "primary"}
              onClick={() => void handleSubmit()}
            >
              {isPreFlight ? "Record pre-flight checklist" : "Record post-flight checklist"}
            </Button>
          </div>
        </section>
      ) : null}

      {parsedChecklists.length > 0 ? (
        <section className="panel flight-checklist-history" aria-label="Submitted safety checklists">
          <div className="panel__header flight-checklist-history__header">
            <div>
              <span className="section-kicker">Safety audit trail</span>
              <h2>Submitted safety checklists</h2>
            </div>
            <span className="flight-checklist-history__count">
              {parsedChecklists.length} record{parsedChecklists.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="flight-checklist-history__list">
            {parsedChecklists.map((record) => {
              const passedItems = CHECKLIST_ITEMS.filter(
                (item) => record.checks[item.key],
              ).length;
              return (
                <article
                  key={record.checklistId}
                  className={`flight-checklist-record flight-checklist-record--${record.overallStatus}`}
                >
                  <div className="flight-checklist-record__top">
                    <div className="flight-checklist-record__meta">
                      <strong>
                        {record.checklistType === "pre_flight"
                          ? "Pre-flight safety check"
                          : "Post-flight inspection"}
                      </strong>
                      <span>
                        {formatChecklistTimestamp(record.createdAt)} · {passedItems} of{" "}
                        {CHECKLIST_ITEMS.length} passed
                      </span>
                    </div>
                    <StatusBadge status={record.overallStatus} />
                  </div>

                  <div className="flight-checklist-summary-grid">
                    {CHECKLIST_ITEMS.map((item) => {
                      const passed = record.checks[item.key];
                      return (
                        <div
                          key={item.key}
                          className={`flight-checklist-summary-item${passed ? " is-ok" : " is-fail"}`}
                        >
                          {passed ? (
                            <CheckCircle2 aria-hidden="true" size={14} />
                          ) : (
                            <XCircle aria-hidden="true" size={14} />
                          )}
                          <span>{item.shortLabel}</span>
                        </div>
                      );
                    })}
                  </div>

                  {record.remarks ? (
                    <p className="flight-checklist-record__remarks">{record.remarks}</p>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
