import { BatteryCharging, Plane, RadioTower, Wrench } from "lucide-react";
import { Button } from "../components/common/Button";
import { PageHeader } from "../components/common/PageHeader";
import { StatCard } from "../components/common/StatCard";
import { StatusBadge } from "../components/common/StatusBadge";
import { useApp } from "../context/AppContext";

export function FleetManagerPage() {
  const { drones, toggleDroneMaintenance } = useApp();
  const ready = drones.filter((drone) =>
    ["In Flight", "Standby"].includes(drone.status),
  ).length;
  const averageBattery = Math.round(
    drones.reduce((total, drone) => total + drone.battery, 0) / drones.length,
  );

  return (
    <div className="page">
      <PageHeader
        description="Aircraft readiness, battery, connectivity, sensor payload, and maintenance controls."
        eyebrow="Drone operations"
        title="Fleet Manager"
      />
      <section className="stats-grid stats-grid--three">
        <StatCard
          detail={`${drones.length} registered aircraft`}
          icon={Plane}
          label="Mission-ready"
          value={`${ready}`}
        />
        <StatCard
          accent="cyan"
          detail="Across all connected aircraft"
          icon={BatteryCharging}
          progress={averageBattery}
          label="Average battery"
          value={`${averageBattery}%`}
        />
        <StatCard
          accent="gold"
          detail="Grounded or scheduled for service"
          icon={Wrench}
          label="Maintenance queue"
          value={`${drones.filter((drone) => ["Maintenance", "Grounded"].includes(drone.status)).length}`}
        />
      </section>

      <section className="fleet-grid">
        {drones.map((drone) => (
          <article className="panel drone-card" key={drone.id}>
            <div className="drone-card__top">
              <span className="drone-card__icon">
                <Plane size={23} />
              </span>
              <StatusBadge status={drone.status} />
            </div>
            <div>
              <span className="eyebrow">{drone.id}</span>
              <h3>{drone.model}</h3>
              <p>{drone.sensor}</p>
            </div>
            <div className="drone-card__metrics">
              <div>
                <BatteryCharging size={16} />
                <span>Battery</span>
                <strong>{drone.battery}%</strong>
              </div>
              <div>
                <RadioTower size={16} />
                <span>Signal</span>
                <strong>{drone.signal} dBm</strong>
              </div>
              <div>
                <Wrench size={16} />
                <span>Health</span>
                <strong>{drone.health}%</strong>
              </div>
            </div>
            <div className="progress">
              <span style={{ width: `${drone.health}%` }} />
            </div>
            <div className="drone-card__footer">
              <small>{drone.flightHours} flight hours · {drone.lastSync}</small>
              <Button
                onClick={() => toggleDroneMaintenance(drone.id)}
                variant={drone.status === "Maintenance" ? "secondary" : "outline"}
              >
                {drone.status === "Maintenance"
                  ? "Return to Standby"
                  : "Start Maintenance"}
              </Button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
