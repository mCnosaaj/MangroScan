import {
  BatteryCharging,
  Bell,
  CheckSquare,
  CloudUpload,
  Compass,
  Plane,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserRound,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { mediaApi } from "../../api/media";
import { operationsApi, type FlightResource, type MissionResource } from "../../api/operations";
import { surveyPlanningApi } from "../../api/surveyPlanning";
import { hardwareApi } from "../../api/hardware";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { formatDateTime } from "../../utils/date";

interface OperatorMissionSummary {
  mission: MissionResource;
  siteName: string;
  flights: FlightResource[];
  mediaCount: number;
  pendingChecklistCount: number;
  passedChecklistCount: number;
}

export function OperatorDashboardPage() {
  const { profile } = useAuth();
  const { notificationsUnreadCount } = useApp();
  const [summaries, setSummaries] = useState<OperatorMissionSummary[]>([]);
  const [droneCount, setDroneCount] = useState(0);
  const [selectedMissionId, setSelectedMissionId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const canReadSites = profile?.permissions.includes("sites.read") ?? false;
  const canReadFlights = profile?.permissions.includes("flights.read") ?? false;
  const canReadMedia = profile?.permissions.includes("media.read") ?? false;
  const canUploadMedia = profile?.permissions.includes("media.upload") ?? false;
  const canReadDrones = profile?.permissions.includes("drones.read") ?? false;

  const loadFieldData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [missions, sites, drones] = await Promise.all([
        operationsApi.listMissions({ per_page: 50 }),
        canReadSites ? surveyPlanningApi.listSites({ per_page: 100 }).catch(() => []) : Promise.resolve([]),
        canReadDrones ? hardwareApi.listDrones({ per_page: 50 }).catch(() => []) : Promise.resolve([]),
      ]);

      setDroneCount(drones.length);
      const siteMap = new Map(sites.map((site) => [site.site_id, site.site_name]));

      const prioritized = [...missions].sort((a, b) => {
        const rank = (s: string) => (s === "in_progress" ? 0 : s === "approved" || s === "planned" ? 1 : s === "pending" ? 2 : 3);
        return rank(a.status) - rank(b.status);
      });

      const flightsBudget = 1;
      const built = await Promise.all(
        prioritized.map(async (mission, idx): Promise<OperatorMissionSummary> => {
          const flights = canReadFlights && idx < flightsBudget
            ? await operationsApi.listFlights(mission.mission_id, { per_page: 25 }).catch(() => [])
            : [];

          let mediaCount = 0;
          let pendingChecklistCount = 0;
          let passedChecklistCount = 0;

          if (flights.length && idx === 0) {
            const perFlight = await Promise.all(
              flights.slice(0, 1).map(async (flight) => {
                const [mediaList, flightDetail] = await Promise.all([
                  canReadMedia ? mediaApi.listMedia(flight.flight_session_id, { per_page: 50 }).catch(() => []) : Promise.resolve([]),
                  operationsApi.getFlight(flight.flight_session_id).catch(() => null),
                ]);
                const hasPassedChecklist = flightDetail?.checklists.some(
                  (c) => c.checklist_type === "pre_flight" && c.overall_status === "passed",
                ) ?? false;
                return { mediaLen: mediaList.length, hasPassedChecklist, flightStatus: flight.status };
              }),
            );
            for (const row of perFlight) {
              mediaCount += row.mediaLen;
              if (row.hasPassedChecklist) passedChecklistCount += 1;
              else if (row.flightStatus === "planned") pendingChecklistCount += 1;
            }
          }

          return {
            mission,
            siteName: siteMap.get(mission.site_id) ?? mission.site_id,
            flights,
            mediaCount,
            pendingChecklistCount,
            passedChecklistCount,
          };
        }),
      );

      setSummaries(built);
      setSelectedMissionId((current) =>
        current && built.some((item) => item.mission.mission_id === current)
          ? current
          : (built[0]?.mission.mission_id ?? ""),
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not load assigned field operations.");
    } finally {
      setLoading(false);
    }
  }, [canReadDrones, canReadFlights, canReadMedia, canReadSites]);

  useEffect(() => {
    void loadFieldData();
  }, [loadFieldData]);

  const activeSummary = useMemo(
    () => summaries.find((item) => item.mission.mission_id === selectedMissionId) ?? summaries[0] ?? null,
    [selectedMissionId, summaries],
  );

  const totals = useMemo(() => {
    let activeSorties = 0;
    let pendingChecklists = 0;
    let totalMedia = 0;
    for (const item of summaries) {
      activeSorties += item.flights.filter((f) => f.status === "planned" || f.status === "flying").length;
      pendingChecklists += item.pendingChecklistCount;
      totalMedia += item.mediaCount;
    }
    return {
      assignedMissions: summaries.length,
      activeSorties,
      pendingChecklists,
      totalMedia,
    };
  }, [summaries]);

  const activeCoverage = useMemo(() => {
    if (!activeSummary) return { completed: 0, target: 0, pct: 0 };
    const completed = Number(activeSummary.mission.coverage_completed_hectares ?? 0);
    const target = Number(activeSummary.mission.coverage_target_hectares ?? 0);
    const pct = target > 0 ? Math.min(100, Math.round((completed / target) * 100)) : 0;
    return { completed, target, pct };
  }, [activeSummary]);

  const primaryFlight = useMemo(() => {
    if (!activeSummary) return null;
    return (
      activeSummary.flights.find((f) => f.status === "planned" || f.status === "flying") ??
      activeSummary.flights[0] ??
      null
    );
  }, [activeSummary]);

  return (
    <div className="page space-y-5">
      <PageHeader
        eyebrow="MangroScan Field · Drone Operator Console"
        title={`Welcome back, ${profile?.name ?? "Drone Operator"}`}
        description="Assigned approved missions, pre-flight checklists, flight sorties, and drone media upload controls synchronized with MangroScan Mobile."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={loading} icon={<RefreshCw size={15} />} onClick={() => void loadFieldData()} variant="outline">
              Refresh field state
            </Button>
            <Link className="button button--outline" to="/account">
              <UserRound size={15} /> Profile &amp; Preferences
            </Link>
          </div>
        }
      />

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs sm:text-sm">
        <div className="flex items-center gap-3 text-emerald-950">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Smartphone size={18} />
          </div>
          <div>
            <strong className="block font-semibold">Synchronized with MangroScan Mobile</strong>
            <span className="text-xs text-emerald-800">
              Complete field checklists, launch/complete sorties, and upload drone imagery here or offline on the mobile companion app.
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-900">
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 font-medium border border-emerald-200">
            <Bell size={13} className="text-emerald-700" />
            {notificationsUnreadCount} unread notifications
          </span>
          {canReadDrones && (
            <Link
              className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 font-medium border border-emerald-200 hover:bg-emerald-100/60"
              to="/operator/fleet"
            >
              <BatteryCharging size={13} className="text-emerald-700" />
              {droneCount} fleet aircraft
            </Link>
          )}
        </div>
      </section>

      {error ? (
        <section className="enterprise-error" role="alert">
          <div>
            <strong>Field workspace could not be loaded</strong>
            <p>{error}</p>
          </div>
        </section>
      ) : null}

      {/* 4 Mobile-style Metric Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="enterprise-metric-card">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active / planned sorties</span>
            <Plane size={15} className="text-emerald-600" />
          </div>
          <strong className="mt-2 block text-3xl font-bold text-slate-900">{totals.activeSorties}</strong>
          <p className="mt-1 text-xs text-slate-500">Planned or in-flight sorties</p>
        </article>

        <article className="enterprise-metric-card">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pending checklists</span>
            <CheckSquare size={15} className="text-amber-600" />
          </div>
          <strong className="mt-2 block text-3xl font-bold text-slate-900">{totals.pendingChecklists}</strong>
          <p className="mt-1 text-xs text-slate-500">Awaiting pre-flight clearance</p>
        </article>

        <article className="enterprise-metric-card">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Uploaded media</span>
            <CloudUpload size={15} className="text-sky-600" />
          </div>
          <strong className="mt-2 block text-3xl font-bold text-slate-900">{totals.totalMedia}</strong>
          <p className="mt-1 text-xs text-slate-500">Drone images &amp; videos synced</p>
        </article>

        <article className="enterprise-metric-card">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Assigned missions</span>
            <Compass size={15} className="text-purple-600" />
          </div>
          <strong className="mt-2 block text-3xl font-bold text-slate-900">{totals.assignedMissions}</strong>
          <p className="mt-1 text-xs text-slate-500">Approved missions in scope</p>
        </article>
      </section>

      {loading && !summaries.length ? (
        <LoadingState label="Loading assigned missions and flight telemetry..." rows={5} />
      ) : (
        <section className="grid gap-5 lg:grid-cols-12">
          {/* Left column: Featured Active Mission Hero Card & Quick Field Actions */}
          <div className="space-y-5 lg:col-span-6">
            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="relative h-40 w-full overflow-hidden bg-slate-900">
                <img
                  alt="Mangrove survey aerial canopy"
                  className="h-full w-full object-cover opacity-90"
                  src="/images/mangrove-aerial.png"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-white">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                      Active mission
                    </span>
                    <h2 className="m-0 text-lg font-bold">
                      {activeSummary ? activeSummary.mission.mission_title : "No assigned mission"}
                    </h2>
                  </div>
                  {activeSummary && <StatusBadge status={activeSummary.mission.status} />}
                </div>
              </div>

              <div className="space-y-4 p-5">
                {activeSummary ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span>
                        <strong className="font-mono text-slate-900">{activeSummary.mission.mission_code}</strong> · {activeSummary.siteName}
                      </span>
                      <span>Planned: {formatDateTime(activeSummary.mission.planned_start_at ?? "")}</span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                        <span>{activeCoverage.completed.toFixed(1)} / {activeCoverage.target.toFixed(1)} ha coverage</span>
                        <span>{activeCoverage.pct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${activeCoverage.pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap gap-2">
                        <Link
                          className="button button--primary button--sm"
                          to={`/operator/missions/${activeSummary.mission.mission_id}`}
                        >
                          Open Mission Workspace
                        </Link>
                        {primaryFlight && (
                          <Link
                            className="button button--outline button--sm"
                            to={`/missions/${activeSummary.mission.mission_id}/flights/${primaryFlight.flight_session_id}`}
                          >
                            Flight {primaryFlight.flight_code} &amp; Checklist
                          </Link>
                        )}
                      </div>
                      <span className="text-xs text-slate-500">
                        {activeSummary.flights.length} sortie{activeSummary.flights.length === 1 ? "" : "s"}
                      </span>
                    </div>
                  </>
                ) : (
                  <EmptyState
                    compact
                    description="You currently have no approved missions assigned to your Drone Operator account."
                    title="No assigned active mission"
                  />
                )}
              </div>
            </article>

            {/* Quick Field Actions matching Mobile App */}
            <article className="panel space-y-3 p-5">
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-emerald-700" />
                <h2 className="m-0 text-base font-semibold text-slate-900">Quick field actions</h2>
              </div>
              <p className="m-0 text-xs text-slate-500">
                Direct access to operator workflows allowed under Drone Operator permissions.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                {primaryFlight && activeSummary ? (
                  <Link
                    className="button button--primary button--sm"
                    to={`/missions/${activeSummary.mission.mission_id}/flights/${primaryFlight.flight_session_id}`}
                  >
                    <CheckSquare size={15} /> Start Checklist
                  </Link>
                ) : (
                  <Link className="button button--outline button--sm" to="/operator/flights">
                    <CheckSquare size={15} /> Flight Sorties
                  </Link>
                )}
                {canUploadMedia && (
                  <Link className="button button--outline button--sm" to="/operator/uploads">
                    <CloudUpload size={15} /> Upload Drone Media
                  </Link>
                )}
                <Link className="button button--outline button--sm" to="/operator/missions">
                  <Compass size={15} /> Assigned Missions
                </Link>
                <Link className="button button--outline button--sm" to="/account">
                  <UserRound size={15} /> Profile &amp; Security
                </Link>
              </div>
            </article>
          </div>

          {/* Right column: Assigned Missions & Sortie Readiness List */}
          <div className="space-y-4 lg:col-span-6">
            <article className="panel space-y-4 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="m-0 text-base font-semibold text-slate-900">Assigned missions &amp; sorties</h2>
                  <p className="m-0 text-xs text-slate-500">
                    Select a mission to inspect its active flight checklist or upload drone captures.
                  </p>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  {summaries.length}
                </span>
              </div>

              {!summaries.length ? (
                <EmptyState
                  description="Approved missions assigned to your operator account will appear here."
                  title="No assigned missions"
                />
              ) : (
                <div className="space-y-3">
                  {summaries.map((item) => {
                    const isSelected = item.mission.mission_id === activeSummary?.mission.mission_id;
                    const firstFlight = item.flights[0];
                    return (
                      <div
                        className={`rounded-xl border p-3.5 transition ${
                          isSelected
                            ? "border-emerald-400 bg-emerald-50/40"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                        key={item.mission.mission_id}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <button
                            className="text-left"
                            onClick={() => setSelectedMissionId(item.mission.mission_id)}
                            type="button"
                          >
                            <span className="block font-mono text-[11px] font-semibold text-emerald-700">
                              {item.mission.mission_code}
                            </span>
                            <strong className="block text-sm font-semibold text-slate-900">
                              {item.mission.mission_title}
                            </strong>
                            <span className="text-xs text-slate-500">{item.siteName}</span>
                          </button>
                          <StatusBadge status={item.mission.status} />
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                          <div className="flex flex-wrap items-center gap-3 text-slate-600">
                            <span>{item.flights.length} flight{item.flights.length === 1 ? "" : "s"}</span>
                            <span>{item.mediaCount} upload{item.mediaCount === 1 ? "" : "s"}</span>
                            {item.pendingChecklistCount > 0 ? (
                              <span className="font-medium text-amber-700">
                                {item.pendingChecklistCount} checklist pending
                              </span>
                            ) : (
                              <span className="font-medium text-emerald-700">Ready</span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {firstFlight && (
                              <Link
                                className="font-semibold text-emerald-700 hover:underline"
                                to={`/missions/${item.mission.mission_id}/flights/${firstFlight.flight_session_id}`}
                              >
                                Flight {firstFlight.flight_code} →
                              </Link>
                            )}
                            <Link
                              className="font-semibold text-slate-700 hover:underline"
                              to={`/operator/missions/${item.mission.mission_id}`}
                            >
                              Workspace →
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          </div>
        </section>
      )}
    </div>
  );
}
