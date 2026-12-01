import {
  Activity,
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Eye,
  FileText,
  MapPin,
  Plane,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  Trees,
  Users,
  X,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  operationsApi,
  type FlightResource,
  type MissionDetail,
  type MissionResource,
} from "../../api/operations";
import { Button } from "../../components/common/Button";
import { ExpandableText } from "../../components/common/ExpandableText";
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { RichTextEditor, MarkdownContent } from "../../components/common/RichTextEditor";
import { useAuth } from "../../context/AuthContext";
import { APP_ROLE } from "../../lib/authz";
import { useDashboardOverview } from "../../hooks/queries/useDashboardQueries";
import { useMissions } from "../../hooks/queries/useMissionQueries";
import { queryClient } from "../../lib/queryClient";
import { queryKeys } from "../../lib/queryKeys";
import { formatDateTime } from "../../utils/date";

export function RoleDashboardPage() {
  const { profile } = useAuth();
  const { data, isLoading: dataLoading, error: dataError, refetch: refetchData } = useDashboardOverview(profile?.role);
  const { data: rawMissions = [], isLoading: missionsLoading, error: missionsError, refetch: refetchMissions } = useMissions({ per_page: 8 });

  const loading = (dataLoading || missionsLoading) && !data;
  const error = dataError
    ? (dataError instanceof Error ? dataError.message : "Dashboard data is unavailable.")
    : (missionsError ? (missionsError instanceof Error ? missionsError.message : "Failed to load missions.") : "");

  const recentMissions = useMemo(() => {
    return rawMissions.map((m) => {
      const isApproved = Boolean(m.approved_by) && m.status === "planned";
      return {
        ...m,
        status: (isApproved ? "approved" : m.status) as MissionResource["status"],
      };
    });
  }, [rawMissions]);

  const approvalMissions = useMemo(() => {
    if (profile?.role === APP_ROLE.environmentalSpecialist && profile.permissions.includes("missions.approve")) {
      return rawMissions.filter((m) => m.status === "planned" && !m.approved_by);
    }
    return [];
  }, [rawMissions, profile]);

  const [approvalBusy, setApprovalBusy] = useState("");

  // Inspection modal state
  const [inspectMission, setInspectMission] = useState<MissionResource | null>(null);
  const [inspectDetail, setInspectDetail] = useState<MissionDetail | null>(null);
  const [inspectFlights, setInspectFlights] = useState<FlightResource[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState("");
  const [rejectionNotes, setRejectionNotes] = useState("");
  const [showRejectForm, setShowRejectForm] = useState(false);

  const load = useCallback(async () => {
    await Promise.all([refetchData(), refetchMissions()]);
  }, [refetchData, refetchMissions]);

  const openInspectModal = async (mission: MissionResource) => {
    const isApprovedMission = Boolean(mission.approved_by) && mission.status === "planned";
    const normalizedMission: MissionResource = {
      ...mission,
      status: isApprovedMission ? "approved" : mission.status,
    };
    setInspectMission(normalizedMission);
    setInspectDetail(null);
    setInspectFlights([]);
    setInspectLoading(true);
    setInspectError("");
    setShowRejectForm(false);
    setRejectionNotes("");
    try {
      const [detail, flights] = await Promise.all([
        operationsApi.getMission(mission.mission_id),
        operationsApi.listFlights(mission.mission_id),
      ]);
      const isApprovedDetail = Boolean(detail.mission.approved_by) && detail.mission.status === "planned";
      setInspectDetail({
        ...detail,
        mission: {
          ...detail.mission,
          status: isApprovedDetail ? "approved" : detail.mission.status,
        },
      });
      setInspectFlights(flights);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : "Failed to load mission details.");
    } finally {
      setInspectLoading(false);
    }
  };

  const closeInspectModal = () => {
    if (approvalBusy) return;
    setInspectMission(null);
    setInspectDetail(null);
    setInspectFlights([]);
    setShowRejectForm(false);
    setRejectionNotes("");
  };

  const operator = profile?.role === APP_ROLE.droneOperator;
  const specialist = profile?.role === APP_ROLE.environmentalSpecialist;
  const researcher = profile?.role === APP_ROLE.researcher || (!operator && !specialist);
  const perms = profile?.permissions ?? [];
  const canReadMissions = perms.includes("missions.read");
  const canCreateMissions = perms.includes("missions.create");
  const canReadSites = perms.includes("sites.read");
  const canReadValidation = perms.includes("validation.read");
  const canReadResults = perms.includes("results.read");
  const canManageJobs = perms.includes("processing_jobs.manage");
  const validationRate = data?.trees.total ? Math.round(data.trees.validated / data.trees.total * 100) : 0;
  const activeJobs = (data?.processing.queued ?? 0) + (data?.processing.running ?? 0);

  const decideMission = async (missionId: string, decision: "approved" | "rejected", notes?: string) => {
    setApprovalBusy(missionId);
    try {
      const finalNotes = notes ?? (decision === "rejected" ? window.prompt("Rejection notes / reason:") || undefined : undefined);
      await operationsApi.approveMission(missionId, decision, finalNotes);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.missions.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      if (inspectMission?.mission_id === missionId) {
        closeInspectModal();
      }
    } finally { setApprovalBusy(""); }
  };

  return <div className={`page role-dashboard ${operator ? "role-dashboard--operator" : ""}`}>
    <PageHeader
      eyebrow={operator ? "Assigned flight telemetry" : specialist ? "Environmental surveillance console" : "Scientific research & taxonomy"}
      title={operator ? "Mission Results & Flight Operations" : specialist ? "Environmental dashboard" : "Research dashboard"}
      description={operator ? "Server-scoped survey sorties, capture missions, and orthomosaic ingest pipeline." : specialist ? "Review canonical ecological evidence, approve planned survey missions, audit tree health, and monitor photogrammetry processing." : "Investigate mangrove species diversity, ground-truth validation progress, canopy structure models, and spatial analytics."}
      actions={<Button disabled={loading} icon={<RefreshCw size={15}/>} onClick={() => void load()} variant="outline">Refresh Telemetry</Button>}
    />

    {error ? <section className="enterprise-error" role="alert"><div><strong>Dashboard data could not be loaded</strong><p>{error} Check the selected scope or try refreshing the dashboard.</p></div></section> : null}
    {loading && !data ? <LoadingState label="Loading dashboard evidence and telemetry..." rows={5}/> : null}

    {data ? <>
      {/* Executive Operational Pulse Banner */}
      <section className="admin-cluster-status-banner admin-cluster-status-banner--healthy">
        <div className="admin-cluster-status-banner__left">
          <span className="admin-status-pulse-dot" />
          <div>
            <strong>
              {specialist
                ? "Environmental Surveillance & Ecological Canopy Verification Active"
                : researcher
                ? "Autonomous Forest Inventory & Taxonomic Research Active"
                : "UAV Airborne Flight Operations & Telemetry Synced"}
            </strong>
            <p>
              {Math.max(0, data.trees.total - (data.trees.rejected ?? 0)).toLocaleString()} active tree observations registered · {data.trees.validated.toLocaleString()} certified by field surveys · {data.species.distinct} botanical taxa identified
            </p>
          </div>
        </div>
        <div className="admin-cluster-status-banner__right">
          <span className="admin-cluster-tag">Validation: {validationRate}% Certified</span>
          <span className="admin-cluster-tag">Active Missions: {data.missions.by_status.in_progress}</span>
          <span className="admin-cluster-tag">Processing: {activeJobs} Jobs</span>
        </div>
      </section>

      {/* Specialist Mission Approval Section */}
      {specialist && approvalMissions.length ? (
        <section aria-label="Mission approval notifications" className="dashboard-approval-section">
          <header className="dashboard-approval-section__header">
            <div className="dashboard-approval-section__title-group">
              <span className="dashboard-approval-badge">
                <ShieldAlert size={15} />
                <span>Action Required</span>
              </span>
              <h2>{approvalMissions.length} Planned Mission{approvalMissions.length === 1 ? "" : "s"} Awaiting Sign-Off</h2>
              <p>Review mission scope, team assignments, and flight sorties prior to authorizing field survey operations.</p>
            </div>
            <div className="dashboard-approval-count-pill">
              <strong>{approvalMissions.length}</strong> pending review
            </div>
          </header>

          <div className="dashboard-approval-cards">
            {approvalMissions.map((mission) => (
              <article key={mission.mission_id} className="approval-mission-card">
                <div className="approval-mission-card__main">
                  <div className="approval-mission-card__header">
                    <span className="approval-mission-code">{mission.mission_code}</span>
                    <h3 className="approval-mission-title">{mission.mission_title}</h3>
                    <StatusBadge status="planned" />
                  </div>

                  <ExpandableText
                    className="approval-mission-objective"
                    fallback="No operational objective specified."
                    maxChars={150}
                    text={mission.mission_objective}
                  />

                  <div className="approval-mission-meta">
                    <span className="approval-meta-item">
                      <Target size={14} />
                      <span>{mission.coverage_target_hectares ? `${mission.coverage_target_hectares} ha target` : "Survey boundary"}</span>
                    </span>
                    <span className="approval-meta-item">
                      <Calendar size={14} />
                      <span>
                        {mission.planned_start_at
                          ? `${formatDateTime(mission.planned_start_at)} → ${mission.planned_end_at ? formatDateTime(mission.planned_end_at) : "Open-ended"}`
                          : "Schedule not fixed"}
                      </span>
                    </span>
                    <span className="approval-meta-item">
                      <MapPin size={14} />
                      <span className="approval-mono-site">Site: {mission.site_id.slice(0, 8)}...</span>
                    </span>
                  </div>
                </div>

                <div className="approval-mission-card__actions">
                  <Button
                    icon={<Eye size={15} />}
                    onClick={() => void openInspectModal(mission)}
                    variant="outline"
                  >
                    Inspect & Review
                  </Button>
                  <Button
                    icon={<Check size={15} />}
                    loading={approvalBusy === mission.mission_id}
                    onClick={() => void decideMission(mission.mission_id, "approved")}
                  >
                    Approve
                  </Button>
                  <Button
                    disabled={Boolean(approvalBusy)}
                    icon={<X size={15} />}
                    onClick={() => void decideMission(mission.mission_id, "rejected")}
                    variant="danger"
                  >
                    Reject
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* Executive Stat Cards */}
      <section aria-label="Evidence overview" className="admin-stat-grid">
        <article className="admin-stat-card admin-stat-card--green">
          <header className="admin-stat-card__header">
            <span className="admin-stat-card__title">Canonical Trees</span>
            <span className="admin-stat-card__icon-box"><Trees size={18} /></span>
          </header>
          <div className="admin-stat-card__metric">{Math.max(0, data.trees.total - (data.trees.rejected ?? 0)).toLocaleString()}</div>
          <footer className="admin-stat-card__footer">
            <span className="admin-stat-tag admin-stat-tag--positive">{data.trees.validated.toLocaleString()} Validated</span>
            <span className="admin-stat-subtext">{data.trees.unvalidated.toLocaleString()} Pending{data.trees.rejected ? ` · ${data.trees.rejected.toLocaleString()} Rejected excl.` : ""}</span>
          </footer>
        </article>

        <article className="admin-stat-card admin-stat-card--teal">
          <header className="admin-stat-card__header">
            <span className="admin-stat-card__title">Identified Species</span>
            <span className="admin-stat-card__icon-box"><Sparkles size={18} /></span>
          </header>
          <div className="admin-stat-card__metric">{data.species.distinct}</div>
          <footer className="admin-stat-card__footer">
            <span className="admin-stat-tag admin-stat-tag--positive">Distinct Taxa</span>
            <span className="admin-stat-subtext">Taxonomic classifier</span>
          </footer>
        </article>

        <article className="admin-stat-card admin-stat-card--blue">
          <header className="admin-stat-card__header">
            <span className="admin-stat-card__title">Survey Missions</span>
            <span className="admin-stat-card__icon-box"><Plane size={18} /></span>
          </header>
          <div className="admin-stat-card__metric">{data.missions.total}</div>
          <footer className="admin-stat-card__footer">
            <span className="admin-stat-tag admin-stat-tag--neutral">{data.missions.by_status.in_progress} In Flight</span>
            <span className="admin-stat-subtext">{data.missions.by_status.completed} Completed</span>
          </footer>
        </article>

        <article className="admin-stat-card admin-stat-card--purple">
          <header className="admin-stat-card__header">
            <span className="admin-stat-card__title">Validation Progress</span>
            <span className="admin-stat-card__icon-box"><ClipboardCheck size={18} /></span>
          </header>
          <div className="admin-stat-card__metric">{validationRate}%</div>
          <footer className="admin-stat-card__footer">
            <span className="admin-stat-tag admin-stat-tag--positive">{data.validation.ground_truth_records} Ground Truth</span>
            <span className="admin-stat-subtext">{data.validation.open_sessions} Open Sessions</span>
          </footer>
        </article>

        <article className="admin-stat-card admin-stat-card--amber">
          <header className="admin-stat-card__header">
            <span className="admin-stat-card__title">Active Processing</span>
            <span className="admin-stat-card__icon-box"><Activity size={18} /></span>
          </header>
          <div className="admin-stat-card__metric">{activeJobs}</div>
          <footer className="admin-stat-card__footer">
            <span className="admin-stat-tag admin-stat-tag--accent">{data.processing.completed} Succeeded</span>
            <span className="admin-stat-subtext">{data.processing.failed} Exceptions</span>
          </footer>
        </article>
      </section>

      {/* Three Executive Intelligence Panels */}
      <section className="role-analytics-pillars-grid">
        {/* Pillar 1: Missions */}
        <article className="panel role-pillar-panel">
          <header className="role-pillar-panel__header">
            <div className="role-pillar-icon-box role-pillar-icon-box--blue">
              <Compass size={18} />
            </div>
            <div>
              <span className="section-kicker">Survey Execution</span>
              <h3 className="role-pillar-title">Mission Airborne Operations</h3>
            </div>
          </header>
          <div className="role-pillar-body">
            <div className="role-pillar-metric-row">
              <span className="role-pillar-big-num">{data.missions.by_status.in_progress}</span>
              <span className="role-pillar-big-label">active airborne surveys currently deployed</span>
            </div>
            <div className="role-progress-bar-wrap">
              <div
                className="role-progress-bar role-progress-bar--blue"
                style={{
                  width: `${data.missions.total ? Math.round(((data.missions.by_status.in_progress + data.missions.by_status.completed) / data.missions.total) * 100) : 0}%`,
                }}
              />
            </div>
            <div className="role-pillar-sub-metrics">
              <span><strong>{data.missions.by_status.planned}</strong> Planned</span>
              <span><strong>{data.missions.by_status.completed}</strong> Completed</span>
              <span><strong>{data.missions.by_status.cancelled + data.missions.by_status.failed}</strong> Archived</span>
            </div>
          </div>
          <footer className="role-pillar-footer">
            {canReadMissions ? (
              <Link className="role-pillar-link" to={specialist ? "/environment/missions" : "/research/missions"}>
                View All Survey Missions <ArrowRight size={14} />
              </Link>
            ) : (
              <span aria-disabled="true" className="role-pillar-link" style={{ opacity: 0.5, cursor: "not-allowed" }} title="Requires missions.read permission">
                View All Survey Missions <ArrowRight size={14} />
              </span>
            )}
          </footer>
        </article>

        {/* Pillar 2: Validation */}
        <article className="panel role-pillar-panel">
          <header className="role-pillar-panel__header">
            <div className="role-pillar-icon-box role-pillar-icon-box--purple">
              <ClipboardCheck size={18} />
            </div>
            <div>
              <span className="section-kicker">Ecological Quality</span>
              <h3 className="role-pillar-title">Ground-Truth Certification</h3>
            </div>
          </header>
          <div className="role-pillar-body">
            <div className="role-pillar-metric-row">
              <span className="role-pillar-big-num">{validationRate}%</span>
              <span className="role-pillar-big-label">of canonical canopy observations verified</span>
            </div>
            <div className="role-progress-bar-wrap">
              <div
                className="role-progress-bar role-progress-bar--purple"
                style={{ width: `${validationRate}%` }}
              />
            </div>
            <div className="role-pillar-sub-metrics">
              <span><strong>{data.trees.unvalidated.toLocaleString()}</strong> Pending</span>
              <span><strong>{data.trees.rejected.toLocaleString()}</strong> Rejected</span>
              <span><strong>{data.validation.completed_sessions}</strong> Sessions</span>
            </div>
          </div>
          <footer className="role-pillar-footer">
            {canReadValidation ? (
              <Link className="role-pillar-link" to={specialist ? "/environment/validation" : "/research/validation"}>
                Inspect Ground Evidence <ArrowRight size={14} />
              </Link>
            ) : canReadResults ? (
              <Link className="role-pillar-link" to={specialist ? "/environment/analysis/tree-detection" : "/research/analysis/tree-detection"}>
                Inspect Ground Evidence <ArrowRight size={14} />
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className="role-pillar-link"
                style={{ opacity: 0.5, cursor: "not-allowed" }}
                title="Requires ground-truth validation or monitoring results permission"
              >
                Inspect Ground Evidence <ArrowRight size={14} />
              </span>
            )}
          </footer>
        </article>

        {/* Pillar 3: AI Processing */}
        <article className="panel role-pillar-panel">
          <header className="role-pillar-panel__header">
            <div className="role-pillar-icon-box role-pillar-icon-box--amber">
              <Activity size={18} />
            </div>
            <div>
              <span className="section-kicker">Neural Telemetry</span>
              <h3 className="role-pillar-title">Processing & Detection Health</h3>
            </div>
          </header>
          <div className="role-pillar-body">
            <div className="role-pillar-metric-row">
              <span className="role-pillar-big-num">{data.processing.jobs}</span>
              <span className="role-pillar-big-label">total asynchronous computer vision jobs</span>
            </div>
            <div className="role-progress-bar-wrap">
              <div
                className="role-progress-bar role-progress-bar--amber"
                style={{
                  width: `${data.processing.jobs ? Math.round((data.processing.completed / data.processing.jobs) * 100) : 100}%`,
                }}
              />
            </div>
            <div className="role-pillar-sub-metrics">
              <span><strong>{data.processing.running}</strong> Running</span>
              <span><strong>{data.processing.queued}</strong> Queued</span>
              <span><strong>{data.processing.completed}</strong> Finished</span>
            </div>
          </div>
          <footer className="role-pillar-footer">
            {canManageJobs ? (
              <Link className="role-pillar-link" to="/admin/processing-jobs">
                View Inference Jobs <ArrowRight size={14} />
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className="role-pillar-link"
                style={{ opacity: 0.5, cursor: "not-allowed" }}
                title="Requires processing_jobs.manage permission"
              >
                View Inference Jobs <ArrowRight size={14} />
              </span>
            )}
          </footer>
        </article>
      </section>

      {/* Recent Survey Missions Roster */}
      <section className="panel role-recent-missions-panel">
        <header className="role-recent-missions-panel__header">
          <div>
            <span className="section-kicker">Field Operations</span>
            <h2>Active Survey Missions & Spatial Flights</h2>
            <p>Direct inspection of flight envelopes, team rosters, and geospatial canopy models.</p>
          </div>
          <Link className="admin-panel-action-link" to={specialist ? "/environment/missions" : "/research/missions"}>
            Mission Directory <ArrowRight size={15} />
          </Link>
        </header>

        {recentMissions.length ? (
          <div className="admin-services-table-wrap">
            <table className="admin-services-table">
              <thead>
                <tr>
                  <th>Mission</th>
                  <th>Site Target</th>
                  <th>Coverage Area</th>
                  <th>Lifecycle</th>
                  <th>Timeline</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recentMissions.map((mission) => (
                  <tr key={mission.mission_id}>
                    <td>
                      <div className="admin-service-identity">
                        <span className="approval-mission-code">{mission.mission_code}</span>
                        <div>
                          <strong>{mission.mission_title}</strong>
                          <small className="table-subtext">{mission.mission_objective ? mission.mission_objective.slice(0, 55) + "..." : "No objective"}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="approval-mono-site">Site {mission.site_id.slice(0, 8)}...</span>
                    </td>
                    <td>
                      <strong>{mission.coverage_target_hectares ? `${mission.coverage_target_hectares} ha` : "—"}</strong>
                    </td>
                    <td>
                      <StatusBadge status={mission.status} />
                    </td>
                    <td>
                      <span className="admin-checked-time">
                        {mission.planned_start_at ? formatDateTime(mission.planned_start_at) : "Flexible"}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <Button
                          icon={<Eye size={13} />}
                          onClick={() => void openInspectModal(mission)}
                          size="sm"
                          variant="outline"
                        >
                          Inspect
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="inspect-empty-text" style={{ padding: "20px" }}>No survey missions recorded in current scope.</p>
        )}
      </section>

      {/* Role Contextual Shortcuts / Operational Launchpad */}
      <section className="admin-modules-section">
        <header className="admin-modules-section__header">
          <div>
            <span className="section-kicker">Operational Launchpad</span>
            <h2>{specialist ? "Environmental Specialist Workspaces" : researcher ? "Ecological Research Toolsets" : "Operator Flight Controls"}</h2>
            <p>Access high-priority tools for canopy verification, species indexing, and geospatial reporting.</p>
          </div>
        </header>

        <div className="admin-modules-grid">
          {specialist ? (
            <>
              <Link className="admin-module-card admin-module-card--teal" to="/environment/missions">
                <div className="admin-module-card__top">
                  <div className="admin-module-card__icon-squircle"><Plane size={24}/></div>
                  <div className="admin-module-card__arrow"><ArrowRight size={18}/></div>
                </div>
                <div className="admin-module-card__content">
                  <h3 className="admin-module-card__title">Survey Missions & Approvals</h3>
                  <p className="admin-module-card__detail">Review flight plans, authorize field operations, and inspect drone coverage boundaries.</p>
                </div>
                <div className="admin-module-card__tags">
                  <span className="admin-module-tag">Mission Authorization</span>
                  <span className="admin-module-tag">Airborne Coverage</span>
                </div>
              </Link>

              <Link className="admin-module-card admin-module-card--blue" to="/environment/analysis/species-classification">
                <div className="admin-module-card__top">
                  <div className="admin-module-card__icon-squircle"><Sparkles size={24}/></div>
                  <div className="admin-module-card__arrow"><ArrowRight size={18}/></div>
                </div>
                <div className="admin-module-card__content">
                  <h3 className="admin-module-card__title">Biodiversity & Species Analytics</h3>
                  <p className="admin-module-card__detail">Analyze fine-grained mangrove species composition, Shannon diversity index, and canopy health.</p>
                </div>
                <div className="admin-module-card__tags">
                  <span className="admin-module-tag">Taxa Breakdown</span>
                  <span className="admin-module-tag">Diversity Indices</span>
                </div>
              </Link>

              <Link className="admin-module-card admin-module-card--purple" to="/environment/reports">
                <div className="admin-module-card__top">
                  <div className="admin-module-card__icon-squircle"><FileText size={24}/></div>
                  <div className="admin-module-card__arrow"><ArrowRight size={18}/></div>
                </div>
                <div className="admin-module-card__content">
                  <h3 className="admin-module-card__title">Compliance & Ecological Reports</h3>
                  <p className="admin-module-card__detail">Generate certified environmental compliance documentation for DENR and conservation stakeholders.</p>
                </div>
                <div className="admin-module-card__tags">
                  <span className="admin-module-tag">Audit Export</span>
                  <span className="admin-module-tag">Regulatory PDF/CSV</span>
                </div>
              </Link>
            </>
          ) : (
            <>
              {canReadSites && (
                <Link className="admin-module-card admin-module-card--teal" to="/research/sites">
                  <div className="admin-module-card__top">
                    <div className="admin-module-card__icon-squircle"><MapPin size={24}/></div>
                    <div className="admin-module-card__arrow"><ArrowRight size={18}/></div>
                  </div>
                  <div className="admin-module-card__content">
                    <h3 className="admin-module-card__title">Survey Sites & Geofences</h3>
                    <p className="admin-module-card__detail">Manage coastal study sites, define spatial plot boundaries, and monitor permanent sample plots.</p>
                  </div>
                  <div className="admin-module-card__tags">
                    <span className="admin-module-tag">Study Sites</span>
                    <span className="admin-module-tag">Permanent Plots</span>
                  </div>
                </Link>
              )}

              {canCreateMissions && (
                <Link className="admin-module-card admin-module-card--blue" to="/research/missions/new">
                  <div className="admin-module-card__top">
                    <div className="admin-module-card__icon-squircle"><Plane size={24}/></div>
                    <div className="admin-module-card__arrow"><ArrowRight size={18}/></div>
                  </div>
                  <div className="admin-module-card__content">
                    <h3 className="admin-module-card__title">Plan Research Survey Mission</h3>
                    <p className="admin-module-card__detail">Configure flight altitude, target hectares, and assign multi-role drone flight crews.</p>
                  </div>
                  <div className="admin-module-card__tags">
                    <span className="admin-module-tag">Mission Design</span>
                    <span className="admin-module-tag">Crew Rostering</span>
                  </div>
                </Link>
              )}

              {canReadResults && (
                <Link className="admin-module-card admin-module-card--purple" to="/research/analysis/canopy-height">
                  <div className="admin-module-card__top">
                    <div className="admin-module-card__icon-squircle"><Trees size={24}/></div>
                    <div className="admin-module-card__arrow"><ArrowRight size={18}/></div>
                  </div>
                  <div className="admin-module-card__content">
                    <h3 className="admin-module-card__title">Canopy Density & Biomass Modeling</h3>
                    <p className="admin-module-card__detail">Explore structural crown area metrics, estimated carbon stocks, and allometric height models.</p>
                  </div>
                  <div className="admin-module-card__tags">
                    <span className="admin-module-tag">Canopy Height</span>
                    <span className="admin-module-tag">Biomass Estimates</span>
                  </div>
                </Link>
              )}
            </>
          )}
        </div>
      </section>
    </> : null}

    {inspectMission ? (
      <Modal
        open={Boolean(inspectMission)}
        onClose={closeInspectModal}
        title={`${inspectMission.mission_code} · Ecological & Mission Review`}
        description="Verify flight parameters, assigned field personnel, and ecological target area before granting authorization."
        eyebrow="Specialist Mission Sign-Off"
        size="lg"
      >
        <div className="mission-inspect-modal-body">
          {inspectLoading ? (
            <LoadingState label="Retrieving mission dossier and sortie schedules..." rows={4} />
          ) : inspectError ? (
            <section className="enterprise-error" role="alert">
              <div>
                <strong>Failed to load mission details</strong>
                <p>{inspectError}</p>
              </div>
            </section>
          ) : inspectDetail ? (
            <>
              {/* Mission Summary Banner */}
              <div className="inspect-section inspect-section--highlight">
                <div className="inspect-highlight-header">
                  <div>
                    <span className="approval-mission-code">{inspectMission.mission_code}</span>
                    <h3 className="inspect-mission-title">{inspectMission.mission_title}</h3>
                  </div>
                  <StatusBadge status={inspectMission.status} />
                </div>
                <div className="inspect-objective-text" style={{ marginTop: "10px" }}>
                  <strong style={{ display: "block", marginBottom: "4px", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--text-muted)" }}>Operational Objective:</strong>
                  <MarkdownContent emptyText="No objective recorded." value={inspectMission.mission_objective} />
                </div>
                <div className="inspect-metrics-strip">
                  <div className="inspect-metric-pill">
                    <Target size={14} />
                    <span>Target Coverage: <strong>{inspectMission.coverage_target_hectares ? `${inspectMission.coverage_target_hectares} ha` : "Boundary unmeasured"}</strong></span>
                  </div>
                  <div className="inspect-metric-pill">
                    <Calendar size={14} />
                    <span>Schedule: <strong>{inspectMission.planned_start_at ? formatDateTime(inspectMission.planned_start_at) : "TBD"}</strong></span>
                  </div>
                  <div className="inspect-metric-pill">
                    <MapPin size={14} />
                    <span>Site ID: <code>{inspectMission.site_id}</code></span>
                  </div>
                </div>
              </div>

              {/* Assigned Team */}
              <div className="inspect-section">
                <h4 className="inspect-section-title">
                  <Users size={16} />
                  <span>Assigned Mission Personnel ({inspectDetail.team.length})</span>
                </h4>
                {inspectDetail.team.length ? (
                  <div className="inspect-team-grid">
                    {inspectDetail.team.map((member) => (
                      <div key={member.mission_team_id} className="inspect-team-card">
                        <div className="inspect-team-avatar">
                          {(member.user_name || member.user_email || member.team_role).slice(0, 2).toUpperCase()}
                        </div>
                        <div className="inspect-team-info">
                          <strong>{member.user_name || member.user_email || `User: ${member.user_id.slice(0, 8)}...`}</strong>
                          <span className={`inspect-role-tag inspect-role-tag--${member.team_role}`}>
                            {member.team_role.toUpperCase()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="inspect-empty-text">No field crew has been assigned to this mission yet.</p>
                )}
              </div>

              {/* Scheduled Sorties / Flights */}
              <div className="inspect-section">
                <h4 className="inspect-section-title">
                  <Plane size={16} />
                  <span>Planned Flight Sorties ({inspectFlights.length})</span>
                </h4>
                {inspectFlights.length ? (
                  <div className="inspect-flight-list">
                    {inspectFlights.map((flight) => (
                      <div key={flight.flight_session_id} className="inspect-flight-item">
                        <div className="inspect-flight-left">
                          <span className="inspect-flight-code">{flight.flight_code}</span>
                          <span className="inspect-flight-meta">
                            Mode: <strong>{flight.flight_mode}</strong> · Planned Alt: <strong>{flight.planned_altitude_meters ?? "—"}m</strong>
                          </span>
                        </div>
                        <div className="inspect-flight-right">
                          <StatusBadge status={flight.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="inspect-empty-text">No drone flight sorties have been scheduled yet.</p>
                )}
              </div>

              {/* Ecological Prerequisites Checklist */}
              <div className="inspect-prereq-strip">
                <div className="inspect-prereq-item">
                  <CheckCircle2 size={16} className="text-success" />
                  <span>Mission bounds & objective documented</span>
                </div>
                <div className="inspect-prereq-item">
                  <CheckCircle2 size={16} className="text-success" />
                  <span>Compliance scope verified for Environmental Review</span>
                </div>
                <div className="inspect-prereq-item">
                  {inspectDetail.team.length ? (
                    <CheckCircle2 size={16} className="text-success" />
                  ) : (
                    <AlertCircle size={16} className="text-warning" />
                  )}
                  <span>{inspectDetail.team.length ? "Team roster populated" : "Team roster empty"}</span>
                </div>
              </div>

              {/* Rejection Note Form if active */}
              {profile?.role === APP_ROLE.environmentalSpecialist &&
              profile.permissions.includes("missions.approve") &&
              inspectMission.status === "planned" &&
              !inspectMission.approved_by &&
              showRejectForm ? (
                <div className="inspect-reject-drawer">
                  <label htmlFor="inspect-rejection-notes" style={{ display: "block", marginBottom: "8px" }}>
                    <strong>Specify Rejection Reason / Operational Feedback:</strong>
                  </label>
                  <RichTextEditor
                    ariaLabel="Rejection notes"
                    compact
                    id="inspect-rejection-notes"
                    maxLength={10_000}
                    onChange={setRejectionNotes}
                    placeholder="Provide detailed feedback on what adjustments are required (e.g. flight altitude, insufficient coverage, missing personnel)…"
                    value={rejectionNotes}
                  />
                  <div className="inspect-reject-actions" style={{ marginTop: "12px" }}>
                    <Button variant="ghost" onClick={() => setShowRejectForm(false)}>
                      Cancel Rejection
                    </Button>
                    <Button
                      variant="danger"
                      loading={approvalBusy === inspectMission.mission_id}
                      onClick={() => void decideMission(inspectMission.mission_id, "rejected", rejectionNotes)}
                    >
                      Confirm Mission Rejection
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Action Buttons in Modal */}
              <div className="inspect-modal-footer">
                <Button variant="ghost" onClick={closeInspectModal} disabled={Boolean(approvalBusy)}>
                  Close
                </Button>
                {profile?.role === APP_ROLE.environmentalSpecialist &&
                profile.permissions.includes("missions.approve") &&
                inspectMission.status === "planned" &&
                !inspectMission.approved_by ? (
                  <div className="inspect-modal-actions-right">
                    {!showRejectForm ? (
                      <Button
                        variant="danger"
                        icon={<X size={15} />}
                        disabled={Boolean(approvalBusy)}
                        onClick={() => setShowRejectForm(true)}
                      >
                        Reject Mission
                      </Button>
                    ) : null}
                    <Button
                      icon={<Check size={15} />}
                      loading={approvalBusy === inspectMission.mission_id}
                      onClick={() => void decideMission(inspectMission.mission_id, "approved")}
                    >
                      Authorize & Approve Mission
                    </Button>
                  </div>
                ) : (
                  <div className="inspect-modal-actions-right" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <StatusBadge
                      status={
                        inspectMission.status === "planned" && inspectMission.approved_by
                          ? "approved"
                          : inspectMission.status
                      }
                    />
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </Modal>
    ) : null}
  </div>;
}
