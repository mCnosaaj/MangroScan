import { MapPinned, Satellite, ScanLine, Waypoints } from "lucide-react";
import { StatCard } from "../components/common/StatCard";
import { PageHeader } from "../components/common/PageHeader";
import { MapPanel } from "../components/dashboard/MapPanel";
import { useApp } from "../context/AppContext";

export function MapExplorerPage() {
  const { drones, missions } = useApp();
  const activeMissions = missions.filter(
    (mission) => mission.status === "Active",
  ).length;
  const connectedDrones = drones.filter(
    (drone) => drone.status !== "Grounded",
  ).length;

  return (
    <div className="page">
      <PageHeader
        description="Inspect survey coverage, flight paths, live aircraft position, and ecological visualization layers."
        eyebrow="Geospatial operations"
        title="3D Map Explorer"
      />

      <section className="stats-grid stats-grid--three">
        <StatCard
          detail="Current mapped survey boundary"
          icon={MapPinned}
          label="Coverage area"
          progress={78}
          value="42.8 ha"
        />
        <StatCard
          accent="cyan"
          detail={`${connectedDrones} aircraft connected`}
          icon={Satellite}
          label="Telemetry links"
          progress={86}
          value={`${connectedDrones}/${drones.length}`}
        />
        <StatCard
          accent="gold"
          detail="Satellite, NDVI, LiDAR, and species"
          icon={ScanLine}
          label="Available layers"
          value="04"
        />
      </section>

      <section className="analysis-split">
        <MapPanel compact />
        <article className="panel">
          <div className="panel__header">
            <div>
              <span className="eyebrow">Live survey</span>
              <h3>Map telemetry</h3>
            </div>
            <Waypoints size={20} />
          </div>
          <div className="detail-grid map-explorer-details">
            <div>
              <span>Active missions</span>
              <strong>{activeMissions}</strong>
            </div>
            <div>
              <span>Position lock</span>
              <strong>RTK fixed</strong>
            </div>
            <div>
              <span>Flight altitude</span>
              <strong>120.4 m</strong>
            </div>
            <div>
              <span>Ground speed</span>
              <strong>4.2 m/s</strong>
            </div>
            <div>
              <span>Canopy points</span>
              <strong>1.84 M</strong>
            </div>
            <div>
              <span>Spatial accuracy</span>
              <strong>2.7 cm</strong>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
