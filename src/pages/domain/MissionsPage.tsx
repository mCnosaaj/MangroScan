import {
  ArrowUpDown,
  Button,
  Empty,
  Eye,
  Filter,
  MISSION_SORTS,
  Mission,
  MissionSort,
  MissionStatus,
  Modal,
  PageHeader,
  Plus,
  Progress,
  RefreshCw,
  StatusBadge,
  Toolbar,
  label,
  useApp,
  useAuth,
  useState,
} from "./shared";
import { RowActionsMenu } from "../../components/common/RowActionsMenu";
import { RichTextEditor } from "../../components/common/RichTextEditor";
import { ConfirmDeleteModal } from "../../components/common/ConfirmDeleteModal";
import { formatDateTime } from "../../utils/date";

export function MissionsPage() {
  const { missions, openMissionModal, transitionMission, updateMission, deleteMission } = useApp();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [sortBy, setSortBy] = useState<MissionSort>("date");
  const [selected, setSelected] = useState<Mission | null>(null);
  const [action, setAction] = useState<{ mission: Mission; status: MissionStatus } | null>(null);
  const [reason, setReason] = useState("");
  const [newDate, setNewDate] = useState("");
  const [missionToDelete, setMissionToDelete] = useState<Mission | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const { profile } = useAuth();
  const canEditMissions = profile?.permissions.includes("missions.update") || (profile?.permissions.includes("missions.manage") ?? false);
  const canDeleteMissions = profile?.permissions.includes("missions.delete") || (profile?.permissions.includes("missions.manage") ?? false);

  const rows = missions
    .filter((mission) =>
      `${mission.code} ${mission.title} ${mission.siteName} ${mission.team.join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase()) && (status === "all" || mission.status === status),
    )
    .slice()
    .sort((a, b) =>
      sortBy === "status"
        ? a.status.localeCompare(b.status)
        : sortBy === "site"
          ? a.siteName.localeCompare(b.siteName)
          : b.plannedStart.localeCompare(a.plannedStart),
    );

  const execute = () => {
    if (!action || !reason.trim()) return;
    transitionMission(action.mission.id, action.status, reason, newDate || undefined);
    setAction(null);
    setReason("");
    setNewDate("");
  };

  const handleConfirmDelete = async () => {
    if (!missionToDelete) return;
    setIsDeleting(true);
    try {
      await deleteMission(missionToDelete.id);
      setMissionToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        actions={canEditMissions ? <Button icon={<Plus size={17} />} onClick={openMissionModal}>Create Mission</Button> : undefined}
        description="Plan, approve, assign, and track drone survey missions, including sudden schedule changes."
        eyebrow="survey_missions - mission_team_members"
        title="Mission Planning"
      />
      <Toolbar query={query} setQuery={setQuery} placeholder="Search mission, site, or team">
        <label className="toolbar__select">
          <Filter size={16} />
          <select aria-label="Mission status filter" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            {(["planned", "in_progress", "completed", "cancelled", "failed"] as MissionStatus[]).map((item) => (
              <option key={item} value={item}>{label(item)}</option>
            ))}
          </select>
        </label>
        <label className="toolbar__select">
          <ArrowUpDown size={16} />
          <select aria-label="Sort missions by" value={sortBy} onChange={(event) => setSortBy(event.target.value as MissionSort)}>
            {Object.entries(MISSION_SORTS).map(([value, name]) => <option key={value} value={value}>Sort: {name}</option>)}
          </select>
        </label>
      </Toolbar>
      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Mission</th>
                <th>Survey site</th>
                <th>Schedule</th>
                <th>Assignment</th>
                <th>Coverage</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((mission) => (
                <tr key={mission.id}>
                  <td><span className="table-primary"><span><strong>{mission.title}</strong><small>{mission.code} - {mission.objective}</small></span></span></td>
                  <td>{mission.siteName}</td>
                  <td>{formatDateTime(mission.plannedStart)}<small className="table-subtext">to {formatDateTime(mission.plannedEnd)}</small></td>
                  <td>{mission.droneId}<small className="table-subtext">{mission.team.join(", ")}</small></td>
                  <td><Progress value={Math.round((mission.coverageCompleted / mission.coverageTarget) * 100)} /><small className="table-subtext">{mission.coverageCompleted}/{mission.coverageTarget} ha</small></td>
                  <td><StatusBadge status={mission.status} /></td>
                  <td>
                    <RowActionsMenu
                      actions={[
                        { label: "View mission", icon: Eye, onSelect: () => setSelected(mission) },
                        ...(canEditMissions && !(["completed", "cancelled", "failed"] as MissionStatus[]).includes(mission.status)
                          ? [{ label: "Change lifecycle state", icon: RefreshCw, onSelect: () => setAction({ mission, status: mission.status === "planned" ? "in_progress" : "completed" }) }]
                          : []),
                        ...(canDeleteMissions
                          ? [
                              {
                                label: "Archive / Delete mission",
                                tone: "danger" as const,
                                onSelect: () => setMissionToDelete(mission),
                              },
                            ]
                          : []),
                      ]}
                      label={`Actions for ${mission.code}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Empty show={!rows.length} />
      </section>
      <Modal title={selected?.title || "Mission"} open={Boolean(selected)} onClose={() => setSelected(null)} size="lg">
        {selected && (
          <>
            <div className="detail-grid">
              <div><span>Objective</span><strong>{selected.objective}</strong></div>
              <div><span>Approved by</span><strong>{selected.approvedBy}</strong></div>
              <div><span>Drone and sensors</span><strong>{selected.droneId} - {selected.sensorIds.join(", ")}</strong></div>
              <div><span>Coverage</span><strong>{selected.coverageCompleted} / {selected.coverageTarget} ha</strong></div>
              <div className="detail-grid__wide"><span>Notes</span><p>{selected.notes}</p></div>
            </div>
            <h3>Mission activity history</h3>
            <div className="history-list">
              {selected.history.map((history) => (
                <div key={history.id}>
                  <StatusBadge status={history.status} />
                  <span>
                    <strong>{history.changedBy}</strong>
                    <small>
                      {formatDateTime(history.changedAt)}
                      {history.reason ? ` - ${history.reason}` : ""}
                      {history.newPlannedDate ? ` - New date: ${history.newPlannedDate}` : ""}
                    </small>
                  </span>
                </div>
              ))}
            </div>
            {canEditMissions && (
              <div className="modal-actions">
                <Button
                  variant="outline"
                  onClick={() => {
                    updateMission({ ...selected, notes: `${selected.notes} Reviewed by administrator.` });
                    setSelected(null);
                  }}
                >
                  Mark Reviewed
                </Button>
              </div>
            )}
          </>
        )}
      </Modal>
      <Modal title="Update mission status" description="A reason is required and will be recorded in the mission activity history." open={Boolean(action)} onClose={() => setAction(null)}>
        {action && (
          <div className="form-grid">
            <label className="field field--wide">
              <span>New status</span>
              <select aria-label="New mission status" value={action.status} onChange={(event) => setAction({ ...action, status: event.target.value as MissionStatus })}>
                {(["in_progress", "rescheduled", "completed"] as MissionStatus[]).map((item) => <option key={item} value={item}>{label(item)}</option>)}
              </select>
            </label>
            {action.status === "rescheduled" && (
              <label className="field field--wide">
                <span>New planned date</span>
                <input aria-label="New planned date" required type="date" value={newDate} onChange={(event) => setNewDate(event.target.value)} />
              </label>
            )}
            <div className="field field--wide">
              <span>Reason <b>*</b></span>
              <RichTextEditor
                ariaLabel="Status change reason"
                compact
                id="mission-status-reason"
                maxLength={5_000}
                onChange={setReason}
                placeholder="Operational justification for the mission status update…"
                value={reason}
              />
            </div>
            <div className="modal-actions field--wide">
              <Button variant="ghost" onClick={() => setAction(null)}>Cancel</Button>
              <Button disabled={!reason.trim() || (action.status === "rescheduled" && !newDate)} onClick={execute}>Save Status Change</Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(missionToDelete)}
        onClose={() => setMissionToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Archive Survey Mission"
        itemName={missionToDelete?.title || missionToDelete?.code || "Mission"}
        itemType="Survey Mission"
        loading={isDeleting}
        message="Are you sure you want to soft-delete this survey mission? Any flight telemetry and completed media assets will remain archived in data logs."
      />
    </div>
  );
}
