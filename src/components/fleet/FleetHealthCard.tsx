import { BatteryCharging, Plane, RadioTower, Wrench } from "lucide-react";
import type { FleetHealth } from "../../types";

interface FleetHealthCardProps {
  fleet: FleetHealth;
}

export function FleetHealthCard({ fleet }: FleetHealthCardProps) {
  return (
    <article className="panel fleet-health">
      <div className="panel__header">
        <div>
          <span className="eyebrow">Fleet health</span>
          <h3>{fleet.operational} aircraft mission-ready</h3>
        </div>
        <span className="panel__icon">
          <Plane size={21} />
        </span>
      </div>
      <div className="fleet-health__summary">
        <div>
          <BatteryCharging size={17} />
          <span>Average battery</span>
          <strong>{fleet.averageBattery}%</strong>
        </div>
        <div>
          <RadioTower size={17} />
          <span>Signal strength</span>
          <strong>{fleet.signalStrength} dBm</strong>
        </div>
      </div>
      <div className="progress">
        <span style={{ width: `${fleet.averageBattery}%` }} />
      </div>
      <div className="fleet-health__footer">
        <span>
          <Wrench size={15} /> {fleet.maintenanceRequired} maintenance flags
        </span>
        <strong>
          {fleet.operational}/{fleet.total} online
        </strong>
      </div>
    </article>
  );
}
