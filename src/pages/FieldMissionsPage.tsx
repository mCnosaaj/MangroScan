import { Eye, Filter, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "../components/common/Button";
import { Modal } from "../components/common/Modal";
import { PageHeader } from "../components/common/PageHeader";
import { StatusBadge } from "../components/common/StatusBadge";
import { useApp } from "../context/AppContext";
import type { Mission } from "../types";

export function FieldMissionsPage() {
  const { deleteMission, missions, openMissionModal, updateMission } = useApp();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [selected, setSelected] = useState<Mission | null>(null);
  const [editing, setEditing] = useState<Mission | null>(null);

  const filteredMissions = useMemo(
    () =>
      missions.filter((mission) => {
        const matchesQuery = `${mission.name} ${mission.location} ${mission.pilot}`
          .toLowerCase()
          .includes(query.toLowerCase());
        return matchesQuery && (status === "All" || mission.status === status);
      }),
    [missions, query, status],
  );

  const submitEdit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    updateMission(editing);
    setEditing(null);
  };

  return (
    <div className="page">
      <PageHeader
        actions={
          <Button icon={<Plus size={17} />} onClick={openMissionModal}>
            Add Mission
          </Button>
        }
        description="Plan, monitor, update, and archive drone surveys across mangrove field sites."
        eyebrow="Field operations"
        title="Mission Control"
      />

      <section className="panel toolbar">
        <div className="toolbar__search">
          <Search size={17} />
          <input
            aria-label="Search field missions"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search missions, pilots, or locations"
            value={query}
          />
        </div>
        <label className="toolbar__select">
          <Filter size={16} />
          <select
            aria-label="Filter missions by status"
            onChange={(event) => setStatus(event.target.value)}
            value={status}
          >
            <option>All</option>
            <option>Active</option>
            <option>Scheduled</option>
            <option>Completed</option>
            <option>Maintenance</option>
          </select>
        </label>
      </section>

      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Mission</th>
                <th>Schedule</th>
                <th>Aircraft</th>
                <th>Pilot</th>
                <th>Status</th>
                <th>Progress</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {filteredMissions.map((mission) => (
                <tr key={mission.id}>
                  <td>
                    <span className="table-primary">
                      <span>
                        <strong>{mission.name}</strong>
                        <small>
                          {mission.id} · {mission.location}
                        </small>
                      </span>
                    </span>
                  </td>
                  <td>
                    {mission.date}
                    <small className="table-subtext">{mission.startTime}</small>
                  </td>
                  <td>{mission.droneId}</td>
                  <td>{mission.pilot}</td>
                  <td>
                    <StatusBadge status={mission.status} />
                  </td>
                  <td>
                    <span className="table-progress">
                      <span className="progress">
                        <span style={{ width: `${mission.progress}%` }} />
                      </span>
                      {mission.progress}%
                    </span>
                  </td>
                  <td>
                    <div className="table-actions">
                      <Button
                        aria-label={`View ${mission.name}`}
                        icon={<Eye size={16} />}
                        onClick={() => setSelected(mission)}
                        size="icon"
                        variant="ghost"
                      />
                      <Button
                        aria-label={`Edit ${mission.name}`}
                        icon={<Pencil size={16} />}
                        onClick={() => setEditing(mission)}
                        size="icon"
                        variant="ghost"
                      />
                      <Button
                        aria-label={`Delete ${mission.name}`}
                        icon={<Trash2 size={16} />}
                        onClick={() => deleteMission(mission.id)}
                        size="icon"
                        variant="ghost"
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filteredMissions.length ? (
          <div className="empty-state">No missions match this view.</div>
        ) : null}
      </section>

      <Modal
        onClose={() => setSelected(null)}
        open={Boolean(selected)}
        title={selected?.name ?? "Mission details"}
      >
        {selected ? (
          <div className="detail-grid">
            <div>
              <span>Objective</span>
              <strong>{selected.objective}</strong>
            </div>
            <div>
              <span>Priority</span>
              <strong>{selected.priority}</strong>
            </div>
            <div>
              <span>Location</span>
              <strong>{selected.location}</strong>
            </div>
            <div>
              <span>Duration</span>
              <strong>{selected.durationMinutes} minutes</strong>
            </div>
            <div className="detail-grid__wide">
              <span>Mission brief</span>
              <p>{selected.description}</p>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        description="Update the mission plan stored in this browser."
        onClose={() => setEditing(null)}
        open={Boolean(editing)}
        title="Edit mission"
      >
        {editing ? (
          <form className="form-grid" onSubmit={submitEdit}>
            <label className="field field--wide">
              <span>Mission name</span>
              <input
                onChange={(event) =>
                  setEditing({ ...editing, name: event.target.value })
                }
                required
                value={editing.name}
              />
            </label>
            <label className="field">
              <span>Pilot</span>
              <input
                onChange={(event) =>
                  setEditing({ ...editing, pilot: event.target.value })
                }
                required
                value={editing.pilot}
              />
            </label>
            <label className="field">
              <span>Status</span>
              <select
                onChange={(event) =>
                  setEditing({
                    ...editing,
                    status: event.target.value as Mission["status"],
                  })
                }
                value={editing.status}
              >
                <option>Active</option>
                <option>Scheduled</option>
                <option>Completed</option>
                <option>Maintenance</option>
              </select>
            </label>
            <label className="field field--wide">
              <span>Description</span>
              <textarea
                onChange={(event) =>
                  setEditing({ ...editing, description: event.target.value })
                }
                rows={3}
                value={editing.description}
              />
            </label>
            <div className="modal-actions field--wide">
              <Button onClick={() => setEditing(null)} type="button" variant="ghost">
                Cancel
              </Button>
              <Button type="submit">Save Changes</Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
