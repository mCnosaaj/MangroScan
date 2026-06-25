import { Clock3, MapPin, Plane, UserRound } from "lucide-react";
import type { Mission } from "../../types";
import { Button } from "../common/Button";
import { StatusBadge } from "../common/StatusBadge";

interface MissionCardProps {
  mission: Mission;
  onView: (mission: Mission) => void;
}

export function MissionCard({ mission, onView }: MissionCardProps) {
  return (
    <article className="mission-card">
      <div className="mission-card__header">
        <StatusBadge status={mission.status} />
        <span className="mission-card__id">{mission.id}</span>
      </div>
      <div>
        <h3>{mission.name}</h3>
        <p>{mission.description}</p>
      </div>
      <dl className="mission-card__meta">
        <div>
          <MapPin size={15} />
          <dt>Location</dt>
          <dd>{mission.location}</dd>
        </div>
        <div>
          <UserRound size={15} />
          <dt>Pilot</dt>
          <dd>{mission.pilot}</dd>
        </div>
        <div>
          <Plane size={15} />
          <dt>Drone</dt>
          <dd>{mission.droneId}</dd>
        </div>
        <div>
          <Clock3 size={15} />
          <dt>Start</dt>
          <dd>{mission.startTime}</dd>
        </div>
      </dl>
      <div className="mission-card__progress">
        <span>
          Mission progress <strong>{mission.progress}%</strong>
        </span>
        <div className="progress">
          <span style={{ width: `${mission.progress}%` }} />
        </div>
      </div>
      <Button onClick={() => onView(mission)} variant="outline">
        View Telemetry
      </Button>
    </article>
  );
}
