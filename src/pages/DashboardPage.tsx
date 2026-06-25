import {
  Activity,
  AlertTriangle,
  Filter,
  Leaf,
  Plus,
  SortAsc,
  Trees,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../components/common/Button";
import { Modal } from "../components/common/Modal";
import { PageHeader } from "../components/common/PageHeader";
import { StatCard } from "../components/common/StatCard";
import { MapPanel } from "../components/dashboard/MapPanel";
import { WeatherCard } from "../components/dashboard/WeatherCard";
import { FleetHealthCard } from "../components/fleet/FleetHealthCard";
import { MissionCard } from "../components/missions/MissionCard";
import { useApp } from "../context/AppContext";
import { fleetHealth, weatherData } from "../data/mockData";
import type { Mission, MissionStatus } from "../types";

const filterOrder: Array<"All" | MissionStatus> = [
  "All",
  "Active",
  "Scheduled",
  "Maintenance",
  "Completed",
];

export function DashboardPage() {
  const { missions, openMissionModal, settings } = useApp();
  const [selectedMission, setSelectedMission] = useState<Mission | null>(null);
  const [showError, setShowError] = useState(false);
  const [filter, setFilter] = useState<(typeof filterOrder)[number]>("All");
  const [sortNewest, setSortNewest] = useState(true);

  const visibleMissions = useMemo(() => {
    const filtered =
      filter === "All"
        ? missions
        : missions.filter((mission) => mission.status === filter);
    return [...filtered]
      .sort((a, b) =>
        sortNewest ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
      )
      .slice(0, 3);
  }, [filter, missions, sortNewest]);

  const cycleFilter = () => {
    const nextIndex = (filterOrder.indexOf(filter) + 1) % filterOrder.length;
    setFilter(filterOrder[nextIndex]);
  };

  return (
    <div className="page">
      <PageHeader
        actions={
          <Button icon={<Plus size={17} />} onClick={openMissionModal}>
            New Mission
          </Button>
        }
        description="Live drone mapping, ecological intelligence, and mission readiness in one operational view."
        eyebrow="Command overview · June 25, 2026"
        title="Mangrove Monitoring Dashboard"
      />

      <section className="stats-grid">
        <StatCard
          detail="+8.4% from the previous survey"
          icon={Trees}
          label="Mapped canopy"
          progress={78}
          value="42.8 ha"
        />
        <StatCard
          accent="cyan"
          detail="AI classification confidence"
          icon={Leaf}
          label="Trees identified"
          progress={92}
          value="12,482"
        />
        <StatCard
          accent="gold"
          detail="1 active · 2 scheduled today"
          icon={Activity}
          label="Field missions"
          progress={64}
          value={`${missions.length}`}
        />
        <StatCard
          accent="red"
          detail="Gimbal calibration needs review"
          icon={AlertTriangle}
          label="Open alerts"
          progress={28}
          value="02"
        />
      </section>

      <section className="dashboard-hero">
        <MapPanel />
        <div className="dashboard-hero__side">
          {settings.showWeather ? <WeatherCard weather={weatherData} /> : null}
          {settings.showFleetHealth ? <FleetHealthCard fleet={fleetHealth} /> : null}
        </div>
      </section>

      <section>
        <div className="section-heading">
          <div>
            <span className="eyebrow">Flight operations</span>
            <h2>Active & scheduled missions</h2>
          </div>
          <div className="section-heading__actions">
            <Button
              icon={<Filter size={16} />}
              onClick={cycleFilter}
              variant="outline"
            >
              {filter === "All" ? "Filter" : filter}
            </Button>
            <Button
              icon={<SortAsc size={16} />}
              onClick={() => setSortNewest((current) => !current)}
              variant="outline"
            >
              {sortNewest ? "Newest" : "Oldest"}
            </Button>
          </div>
        </div>
        <div className="mission-grid">
          {visibleMissions.map((mission) => (
            <MissionCard
              key={mission.id}
              mission={mission}
              onView={setSelectedMission}
            />
          ))}
          {!visibleMissions.length ? (
            <div className="empty-state">No missions match the current filter.</div>
          ) : null}
        </div>
      </section>

      <section className="alert-strip">
        <div className="alert-strip__icon">
          <AlertTriangle size={21} />
        </div>
        <div>
          <span className="eyebrow">Maintenance flag · DRN-V3-05</span>
          <h3>Gimbal sensor mismatch interrupted the Delta Point survey.</h3>
          <p>Automated recalibration failed twice. Manual inspection is advised.</p>
        </div>
        <Button onClick={() => setShowError(true)} variant="danger">
          Review Error Logs
        </Button>
      </section>

      <Modal
        description="Live mission details from the mock telemetry stream."
        onClose={() => setSelectedMission(null)}
        open={Boolean(selectedMission)}
        title={selectedMission?.name ?? "Mission telemetry"}
      >
        {selectedMission ? (
          <div className="detail-grid">
            <div>
              <span>Mission ID</span>
              <strong>{selectedMission.id}</strong>
            </div>
            <div>
              <span>Status</span>
              <strong>{selectedMission.status}</strong>
            </div>
            <div>
              <span>Aircraft</span>
              <strong>{selectedMission.droneId}</strong>
            </div>
            <div>
              <span>Pilot</span>
              <strong>{selectedMission.pilot}</strong>
            </div>
            <div>
              <span>Altitude</span>
              <strong>120.4 m</strong>
            </div>
            <div>
              <span>Ground speed</span>
              <strong>4.2 m/s</strong>
            </div>
            <div className="detail-grid__wide">
              <span>Coverage progress</span>
              <div className="progress">
                <span style={{ width: `${selectedMission.progress}%` }} />
              </div>
              <strong>{selectedMission.progress}%</strong>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        description="Diagnostic output captured after the failed automated calibration."
        onClose={() => setShowError(false)}
        open={showError}
        title="DRN-V3-05 error log"
      >
        <div className="log-view">
          <code>10:16:04 GIMBAL_IMU_OFFSET exceeds tolerance (+2.81°)</code>
          <code>10:16:09 AUTO_CALIBRATION attempt 1 failed</code>
          <code>10:16:22 MOTOR_PITCH response timeout at 420 ms</code>
          <code>10:16:40 AUTO_CALIBRATION attempt 2 failed</code>
          <code>10:16:44 AIRCRAFT_GROUNDED maintenance lock enabled</code>
        </div>
      </Modal>
    </div>
  );
}
