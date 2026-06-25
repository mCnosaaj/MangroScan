import { CalendarDays, Clock3, MapPin, Plane } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useApp } from "../../context/AppContext";
import type { Mission, MissionStatus } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

const initialForm = {
  name: "",
  location: "",
  pilot: "",
  droneId: "",
  date: "",
  startTime: "",
  status: "Scheduled" as MissionStatus,
  objective: "Species Classification",
  description: "",
};

export function MissionFormModal() {
  const { addMission, closeMissionModal, drones, isMissionModalOpen } = useApp();
  const [form, setForm] = useState(initialForm);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const mission: Mission = {
      id: `MSN-${Date.now().toString().slice(-6)}`,
      ...form,
      durationMinutes: 60,
      progress: form.status === "Completed" ? 100 : 0,
      priority: "Medium",
    };
    addMission(mission);
    setForm(initialForm);
  };

  return (
    <Modal
      description="Plan a drone survey and assign an available aircraft."
      onClose={closeMissionModal}
      open={isMissionModalOpen}
      title="Create field mission"
    >
      <form className="form-grid" onSubmit={handleSubmit}>
        <label className="field field--wide">
          <span>Mission name</span>
          <input
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="e.g. Coastal canopy health survey"
            required
            value={form.name}
          />
        </label>
        <label className="field">
          <span>
            <MapPin size={14} /> Survey location
          </span>
          <input
            onChange={(event) => setForm({ ...form, location: event.target.value })}
            placeholder="Sector or field station"
            required
            value={form.location}
          />
        </label>
        <label className="field">
          <span>Pilot in command</span>
          <input
            onChange={(event) => setForm({ ...form, pilot: event.target.value })}
            placeholder="Pilot name"
            required
            value={form.pilot}
          />
        </label>
        <label className="field">
          <span>
            <Plane size={14} /> Assigned drone
          </span>
          <select
            onChange={(event) => setForm({ ...form, droneId: event.target.value })}
            required
            value={form.droneId}
          >
            <option value="">Select drone</option>
            {drones.map((drone) => (
              <option key={drone.id} value={drone.id}>
                {drone.id} · {drone.model}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Objective</span>
          <select
            onChange={(event) => setForm({ ...form, objective: event.target.value })}
            value={form.objective}
          >
            <option>Species Classification</option>
            <option>Biomass Mapping</option>
            <option>Damage Assessment</option>
            <option>Coastal Integrity</option>
          </select>
        </label>
        <label className="field">
          <span>
            <CalendarDays size={14} /> Survey date
          </span>
          <input
            onChange={(event) => setForm({ ...form, date: event.target.value })}
            required
            type="date"
            value={form.date}
          />
        </label>
        <label className="field">
          <span>
            <Clock3 size={14} /> Start time
          </span>
          <input
            onChange={(event) => setForm({ ...form, startTime: event.target.value })}
            required
            type="time"
            value={form.startTime}
          />
        </label>
        <label className="field field--wide">
          <span>Mission brief</span>
          <textarea
            onChange={(event) =>
              setForm({ ...form, description: event.target.value })
            }
            placeholder="Describe the survey objective and expected data capture."
            required
            rows={3}
            value={form.description}
          />
        </label>
        <div className="modal-actions field--wide">
          <Button onClick={closeMissionModal} type="button" variant="ghost">
            Cancel
          </Button>
          <Button type="submit">Submit Mission</Button>
        </div>
      </form>
    </Modal>
  );
}
