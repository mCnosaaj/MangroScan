import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AppToolbar } from "../../components/common/AppToolbar";
import { Button } from "../../components/common/Button";
import { ConfirmDeleteModal } from "../../components/common/ConfirmDeleteModal";
import { EmptyState } from "../../components/common/EmptyState";
import { ExpandableText } from "../../components/common/ExpandableText";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ViewToggle, useCollectionView } from "../../components/common/ViewToggle";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { operationsApi } from "../../api/operations";
import { APP_ROLE } from "../../lib/authz";
import { queryClient } from "../../lib/queryClient";
import { queryKeys } from "../../lib/queryKeys";
import { loadMissionDirectory, type MissionDirectoryRow } from "../../services/missionDirectoryService";

export function MissionIndexPage() {
  const { profile } = useAuth();
  const { showToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [rows, setRows] = useState<MissionDirectoryRow[]>([]);
  const [siteLookupUnavailable, setSiteLookupUnavailable] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [missionToDelete, setMissionToDelete] = useState<MissionDirectoryRow | null>(null);
  const [view, setView] = useCollectionView("missions");

  useEffect(() => {
    void loadMissionDirectory(profile?.permissions ?? []).then((result) => {
      setRows(result.rows);
      setSiteLookupUnavailable(result.siteLookup === "unavailable");
    }).catch((failure) => setError(failure instanceof Error ? failure.message : "Missions could not be loaded."))
      .finally(() => setLoading(false));
  }, [profile?.permissions]);

  const operator = profile?.role === APP_ROLE.droneOperator;
  const specialist = profile?.role === APP_ROLE.environmentalSpecialist;
  const isAdminPath = location.pathname.startsWith("/admin");
  const isResearchMissionIndex = location.pathname === "/research/missions";
  const resourceView = location.pathname.endsWith("/resources");
  const flightView = location.pathname.endsWith("/flight-progress");
  const canDeleteMissions = isResearchMissionIndex && Boolean(profile?.permissions.includes("missions.delete"));
  const title = operator ? "Assigned Missions" : specialist ? "Mission context" : resourceView ? "Team & Resources" : flightView ? "Flight Progress" : "Survey Missions";
  const description = operator
    ? "Missions visible to this authenticated identity."
    : specialist
      ? "Open mission, flight, capture, result, and validation evidence without exposing planning controls."
      : resourceView
        ? "Open a mission to inspect its team and sorties."
        : flightView
          ? "Open mission workspaces to monitor sorties and completed coverage."
          : "Plan and open mission-scoped flights, data, processing, results, validation, and reports.";
  const rolePrefix = operator ? "/operator" : specialist ? "/environment" : isAdminPath ? "/admin" : "/research";
  const missionPath = (id: string) => `${rolePrefix}/missions/${id}`;
  const canArchiveMission = (mission: MissionDirectoryRow) => ["planned", "approved"].includes(mission.status);

  const handleDeleteMission = async () => {
    if (!missionToDelete) return;

    await operationsApi.deleteMission(missionToDelete.mission_id);
    setRows((current) => current.filter((mission) => mission.mission_id !== missionToDelete.mission_id));
    queryClient.removeQueries({ queryKey: queryKeys.missions.detail(missionToDelete.mission_id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.missions.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    showToast(`${missionToDelete.mission_code} was archived.`, "success");
  };

  return <div className="page">
    <PageHeader
      actions={!operator && profile?.permissions.includes("missions.create")
        ? <Link className="button button--primary" to="/research/missions/new"><Plus size={16} /> Create Mission</Link>
        : undefined}
      description={description}
      eyebrow={operator ? "Assigned operations" : specialist ? "Read-only mission evidence" : "Mission management"}
      title={title}
    />
    <AppToolbar actions={<ViewToggle onChange={setView} value={view} />} aria-label="Mission display controls" />
    {siteLookupUnavailable ? <div className="prototype-warning" role="status"><strong>Site names are temporarily unavailable.</strong> Mission records remain available by their linked site identifiers.</div> : null}
    {error ? <div className="enterprise-error" role="alert"><strong>Missions could not be loaded</strong><p>{error}</p></div> : null}
    {loading ? <LoadingState label="Loading visible missions" rows={4} /> : view === "list" ? <section className="panel table-panel">
      <div className="table-scroll"><table><thead><tr><th>Mission</th><th>Site</th><th>Planned start</th><th>Coverage</th><th>Status</th>{flightView ? <th>Flight Progress</th> : null}{canDeleteMissions ? <th>Actions</th> : null}</tr></thead><tbody>
        {rows.map((mission) => {
          const isApproved = Boolean(mission.approved_by) || ["approved", "in_progress", "completed"].includes(mission.status);
          const isFlightRestricted = flightView && !isApproved;
          const displayStatus = (mission.status === "planned" && Boolean(mission.approved_by)) || mission.status === "approved" ? "approved" : mission.status;

          return <tr
            key={mission.mission_id}
            data-clickable={!isFlightRestricted}
            title={isFlightRestricted ? `Flight progress locked: Mission "${mission.mission_title}" must be approved before flight operations.` : undefined}
            style={isFlightRestricted ? { opacity: 0.6, cursor: "not-allowed" } : undefined}
            onClick={() => {
              if (isFlightRestricted) {
                showToast(`Flight progress is locked: Mission "${mission.mission_title}" requires approval from an Environmental Specialist before flight operations can be tracked or initiated.`, "error");
                return;
              }
              navigate(missionPath(mission.mission_id));
            }}
          >
            <td>
              <Link
                to={missionPath(mission.mission_id)}
                onClick={(e) => {
                  if (isFlightRestricted) {
                    e.preventDefault();
                    showToast(`Flight progress is locked: Mission "${mission.mission_title}" requires approval before flight operations.`, "error");
                  }
                }}
              >
                <strong>{mission.mission_title}</strong>
                <small className="table-subtext table-subtext--mission-objective">
                  {mission.mission_code}
                  {mission.mission_objective ? (
                    <>
                      {" · "}
                      <ExpandableText inline maxChars={110} stopPropagation text={mission.mission_objective} />
                    </>
                  ) : null}
                </small>
              </Link>
            </td>
            <td>{mission.site_name ?? "Linked site"}<small className="table-subtext">{mission.site_name ? mission.site_id : `ID ${mission.site_id}`}</small></td>
            <td>{mission.planned_start_at ? new Date(mission.planned_start_at).toLocaleString() : "—"}</td>
            <td>{mission.coverage_target_hectares ?? 0} ha</td>
            <td><StatusBadge status={displayStatus} /></td>
            {flightView ? (
              <td>
                {isApproved ? (
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); navigate(missionPath(mission.mission_id)); }}>
                    Track flights
                  </Button>
                ) : (
                  <Button disabled size="sm" variant="ghost" title="Approval required before flight progress">
                    Flight locked
                  </Button>
                )}
              </td>
            ) : null}
            {canDeleteMissions ? (
              <td>
                <Button
                  aria-label={`Delete ${mission.mission_title}`}
                  disabled={!canArchiveMission(mission)}
                  icon={<Trash2 size={15} />}
                  onClick={(event) => {
                    event.stopPropagation();
                    setMissionToDelete(mission);
                  }}
                  size="sm"
                  title={canArchiveMission(mission) ? `Archive ${mission.mission_code}` : "Only planned missions can be archived."}
                  variant="danger"
                >
                  Delete
                </Button>
              </td>
            ) : null}
          </tr>;
        })}
      </tbody></table></div>
      {!rows.length && !error ? <EmptyState description={specialist ? "No mission context is currently visible to your account." : "Create a survey mission after registering a site."} title="No missions are visible" /> : null}
    </section> : rows.length ? <section className="collection-grid" aria-label="Missions grid">
      {rows.map((mission) => {
        const isApproved = Boolean(mission.approved_by) || ["approved", "in_progress", "completed"].includes(mission.status);
        const isFlightRestricted = flightView && !isApproved;
        const displayStatus = (mission.status === "planned" && Boolean(mission.approved_by)) || mission.status === "approved" ? "approved" : mission.status;

        return <article
          className="collection-card collection-card--mission"
          key={mission.mission_id}
          style={isFlightRestricted ? { opacity: 0.7 } : undefined}
        >
          <div className="collection-card__header">
            <div>
              <span className="collection-card__code">{mission.mission_code}</span>
              <h2>{mission.mission_title}</h2>
            </div>
            <StatusBadge status={displayStatus} />
          </div>
          <ExpandableText
            className="collection-card__summary"
            fallback="No objective recorded."
            maxChars={150}
            text={mission.mission_objective}
          />
          <dl className="collection-card__facts">
            <div><dt>Survey site</dt><dd>{mission.site_name ?? mission.site_id}</dd></div>
            <div><dt>Planned start</dt><dd>{mission.planned_start_at ? new Date(mission.planned_start_at).toLocaleString() : "—"}</dd></div>
            <div><dt>Coverage</dt><dd>{mission.coverage_target_hectares ?? 0} ha</dd></div>
          </dl>
          <div className="collection-card__footer">
            {flightView ? (
              isApproved ? (
                <Button size="sm" variant="outline" onClick={() => navigate(missionPath(mission.mission_id))}>
                  Track flights
                </Button>
              ) : (
                <Button disabled size="sm" variant="ghost" title="Approval required before flight operations">
                  Flight progress locked
                </Button>
              )
            ) : (
              <Button size="sm" variant="outline" onClick={() => navigate(missionPath(mission.mission_id))}>
                Open mission
              </Button>
            )}
            {canDeleteMissions ? (
              <Button
                aria-label={`Delete ${mission.mission_title}`}
                disabled={!canArchiveMission(mission)}
                icon={<Trash2 size={15} />}
                onClick={() => setMissionToDelete(mission)}
                size="sm"
                title={canArchiveMission(mission) ? `Archive ${mission.mission_code}` : "Only planned missions can be archived."}
                variant="danger"
              >
                Delete
              </Button>
            ) : null}
          </div>
        </article>;
      })}
    </section> : !error ? <EmptyState description={specialist ? "No mission context is currently visible to your account." : "Create a survey mission after registering a site."} title="No missions are visible" /> : null}
    <ConfirmDeleteModal
      itemName={missionToDelete ? `${missionToDelete.mission_code} — ${missionToDelete.mission_title}` : "Mission"}
      itemType="mission"
      key={missionToDelete?.mission_id ?? "no-mission-selected"}
      message="This archives the mission and removes it from active mission views. Linked operational history and audit records are retained."
      onClose={() => setMissionToDelete(null)}
      onConfirm={handleDeleteMission}
      open={Boolean(missionToDelete)}
      title="Delete survey mission?"
    />
  </div>;
}
