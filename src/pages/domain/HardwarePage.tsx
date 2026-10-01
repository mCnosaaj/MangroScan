import { Link, useNavigate } from "react-router-dom";
import { Plus, useState, Button, PageHeader, StatusBadge, useApp, useAuth, label } from "./shared";
import { Wrench, Edit, Trash2, Battery } from "lucide-react";
import { resolveStorageUrl } from "../../utils/storage";
import { DroneFormModal } from "../../components/hardware/DroneFormModal";
import { SensorFormModal } from "../../components/hardware/SensorFormModal";
import { BatteryFormModal } from "../../components/hardware/BatteryFormModal";
import { ConfirmDeleteModal } from "../../components/common/ConfirmDeleteModal";
import type { Drone, Sensor, BatteryPack } from "../../types";

export function HardwarePage() {
  const navigate = useNavigate();
  const { drones, sensors, batteryPacks, deleteDrone, deleteSensor, deleteBatteryPack } = useApp();
  const { profile } = useAuth();

  const canManageDrones = profile?.permissions.includes("drones.manage") ?? false;
  const canDeleteDrones = (profile?.permissions.includes("drones.delete") || canManageDrones);
  const canManageSensors = profile?.permissions.includes("sensors.manage") ?? false;
  const canDeleteSensors = (profile?.permissions.includes("sensors.delete") || canManageSensors);
  const canManageBatteries = profile?.permissions.includes("batteries.manage") ?? false;
  const canManageCalibrations = profile?.permissions.includes("sensor_calibrations.manage") ?? false;

  // Drone modal states
  const [addingDrone, setAddingDrone] = useState(false);
  const [editingDrone, setEditingDrone] = useState<Drone | null>(null);
  const [droneToDelete, setDroneToDelete] = useState<Drone | null>(null);

  // Sensor modal states
  const [addingSensor, setAddingSensor] = useState(false);
  const [editingSensor, setEditingSensor] = useState<Sensor | null>(null);
  const [sensorToDelete, setSensorToDelete] = useState<Sensor | null>(null);

  // Battery modal states
  const [addingBattery, setAddingBattery] = useState(false);
  const [editingBattery, setEditingBattery] = useState<BatteryPack | null>(null);
  const [batteryToDelete, setBatteryToDelete] = useState<BatteryPack | null>(null);

  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDeleteDrone = async () => {
    if (!droneToDelete) return;
    setIsDeleting(true);
    try {
      await deleteDrone(droneToDelete.id);
      setDroneToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmDeleteSensor = async () => {
    if (!sensorToDelete) return;
    setIsDeleting(true);
    try {
      await deleteSensor(sensorToDelete.id);
      setSensorToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmDeleteBattery = async () => {
    if (!batteryToDelete) return;
    setIsDeleting(true);
    try {
      await deleteBatteryPack(batteryToDelete.id);
      setBatteryToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="drones · sensors · batteries"
        title="Hardware & Fleet Operations"
        description="Review registered aircraft, attached sensors, and battery packs. Manage operational readiness, soft-archives, and calibration history."
        actions={
          <>
            {canManageCalibrations ? (
              <Link className="button button--outline" to="/admin/hardware/calibrations">
                <Wrench size={16} /> Calibrations
              </Link>
            ) : null}
            {canManageBatteries ? (
              <Button variant="outline" icon={<Battery size={17} />} onClick={() => setAddingBattery(true)}>
                Add battery
              </Button>
            ) : null}
            {canManageSensors ? (
              <Button variant="outline" icon={<Plus size={17} />} onClick={() => setAddingSensor(true)}>
                Attach sensor
              </Button>
            ) : null}
            {canManageDrones ? (
              <Button icon={<Plus size={17} />} onClick={() => setAddingDrone(true)}>
                Register drone
              </Button>
            ) : null}
          </>
        }
      />

      {/* Drones Grid */}
      <section className="hardware-grid">
        {drones.map((drone) => (
          <article className="panel hardware-card" key={drone.id} style={{ display: "flex", flexDirection: "column" }}>
            {drone.imagePath ? (
              <div
                style={{
                  height: 120,
                  overflow: "hidden",
                  borderRadius: "var(--radius-sm, 6px)",
                  marginBottom: 10,
                  background: "var(--surface-muted)",
                }}
              >
                <img
                  src={resolveStorageUrl(drone.imagePath)}
                  alt={drone.name}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  onError={(e) => {
                    (e.currentTarget as HTMLElement).style.display = "none";
                  }}
                />
              </div>
            ) : null}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <span className="drone-icon">✦</span>
                <StatusBadge status={drone.status} />
              </div>
              <div style={{ display: "flex", gap: 4 }}>
                {canManageDrones && (
                  <button
                    className="button button--ghost button--icon"
                    title="Edit drone"
                    aria-label="Edit drone"
                    onClick={() => setEditingDrone(drone)}
                    style={{ padding: "4px 8px" }}
                  >
                    <Edit size={14} />
                  </button>
                )}
                {canDeleteDrones && (
                  <button
                    className="button button--ghost button--icon"
                    title="Delete drone"
                    aria-label="Delete drone"
                    onClick={() => setDroneToDelete(drone)}
                    style={{ padding: "4px 8px", color: "var(--color-danger, #ef4444)" }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
            <h3>{drone.name}</h3>
            <p>
              {drone.model || "Model not recorded"} · {drone.serialNumber || "No serial"}
            </p>
            <dl>
              <div>
                <dt>Availability</dt>
                <dd>{drone.availability}</dd>
              </div>
              <div>
                <dt>Attached sensors</dt>
                <dd>{drone.sensors.length}</dd>
              </div>
            </dl>
            <small style={{ marginTop: "auto", paddingTop: 8 }}>{drone.sensors.join(" · ") || "No sensors attached"}</small>
          </article>
        ))}
      </section>

      {/* Attached Sensors Table */}
      <section className="panel table-panel">
        <div className="panel__header">
          <div>
            <span className="eyebrow">payload sensors</span>
            <h2>Attached sensors</h2>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {canManageCalibrations ? (
              <Link className="button button--outline button--sm" to="/admin/hardware/calibrations">
                Calibration registry
              </Link>
            ) : null}
            {canManageSensors ? (
              <Button size="sm" variant="outline" onClick={() => setAddingSensor(true)}>
                Attach sensor
              </Button>
            ) : null}
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Sensor</th>
                <th>Type / model</th>
                <th>Serial</th>
                <th>Status</th>
                <th>Calibration</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sensors.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "2rem", color: "var(--color-text-muted)" }}>
                    No sensors recorded. Attach a sensor to get started.
                  </td>
                </tr>
              ) : (
                sensors.map((sensor) => (
                  <tr
                    key={sensor.id}
                    data-clickable="true"
                    onClick={() => navigate(`/admin/hardware/calibrations?sensor=${sensor.id}`)}
                  >
                    <td>
                      <strong>{sensor.name}</strong>
                    </td>
                    <td>
                      {sensor.type}
                      <small className="table-subtext">{sensor.model}</small>
                    </td>
                    <td>{sensor.serialNumber || "—"}</td>
                    <td>
                      <StatusBadge status={sensor.status} />
                    </td>
                    <td>{label(sensor.calibrationStatus)}</td>
                    <td onClick={(e) => e.stopPropagation()} style={{ textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: 6 }}>
                        {canManageCalibrations ? (
                          <Link className="button button--outline button--sm" to={`/admin/hardware/calibrations?sensor=${sensor.id}`}>
                            Calibrate
                          </Link>
                        ) : null}
                        {canManageSensors && (
                          <button
                            className="button button--ghost button--sm button--icon"
                            title="Edit sensor"
                            onClick={() => setEditingSensor(sensor)}
                          >
                            <Edit size={14} />
                          </button>
                        )}
                        {canDeleteSensors && (
                          <button
                            className="button button--ghost button--sm button--icon"
                            title="Delete sensor"
                            onClick={() => setSensorToDelete(sensor)}
                            style={{ color: "var(--color-danger, #ef4444)" }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Battery Packs Fleet Section */}
      <section className="panel table-panel">
        <div className="panel__header">
          <div>
            <span className="eyebrow">power packs</span>
            <h2>Battery Fleet & Power Units</h2>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {canManageBatteries ? (
              <Button size="sm" variant="outline" icon={<Plus size={15} />} onClick={() => setAddingBattery(true)}>
                Register battery
              </Button>
            ) : null}
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Battery Code</th>
                <th>Chemistry / Health</th>
                <th>Status</th>
                <th>Cycles</th>
                <th>Last Active</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {batteryPacks.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "2rem", color: "var(--color-text-muted)" }}>
                    No battery packs registered. Register battery units to track health and charge cycles.
                  </td>
                </tr>
              ) : (
                batteryPacks.map((pack) => (
                  <tr key={pack.id}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Battery size={16} style={{ color: "var(--color-primary, #0ea5e9)" }} />
                        <strong>{pack.serialNumber}</strong>
                      </div>
                    </td>
                    <td>
                      {pack.health}% Health
                      <small className="table-subtext">Nominal {pack.percentage}% charge</small>
                    </td>
                    <td>
                      <StatusBadge status={pack.status} />
                    </td>
                    <td>{pack.cycleCount} cycles</td>
                    <td>{pack.lastUsed ? new Date(pack.lastUsed).toLocaleDateString() : "—"}</td>
                    <td style={{ textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: 6 }}>
                        {canManageBatteries && (
                          <button
                            className="button button--ghost button--sm button--icon"
                            title="Edit battery"
                            onClick={() => setEditingBattery(pack)}
                          >
                            <Edit size={14} />
                          </button>
                        )}
                        {canManageBatteries && (
                          <button
                            className="button button--ghost button--sm button--icon"
                            title="Delete battery"
                            onClick={() => setBatteryToDelete(pack)}
                            style={{ color: "var(--color-danger, #ef4444)" }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                        {!canManageBatteries && <span>—</span>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Drone Modals */}
      <DroneFormModal open={addingDrone} onClose={() => setAddingDrone(false)} />
      <DroneFormModal open={Boolean(editingDrone)} drone={editingDrone} onClose={() => setEditingDrone(null)} />
      <ConfirmDeleteModal
        open={Boolean(droneToDelete)}
        onClose={() => setDroneToDelete(null)}
        onConfirm={handleConfirmDeleteDrone}
        title="Remove Drone Aircraft"
        itemName={droneToDelete?.name ?? "Drone"}
        itemType="Drone"
        loading={isDeleting}
        message="Are you sure you want to soft-delete this aircraft? It will be archived and unassigned from active flight plans."
      />

      {/* Sensor Modals */}
      <SensorFormModal open={addingSensor} onClose={() => setAddingSensor(false)} />
      <SensorFormModal open={Boolean(editingSensor)} sensor={editingSensor} onClose={() => setEditingSensor(null)} />
      <ConfirmDeleteModal
        open={Boolean(sensorToDelete)}
        onClose={() => setSensorToDelete(null)}
        onConfirm={handleConfirmDeleteSensor}
        title="Remove Payload Sensor"
        itemName={sensorToDelete?.name ?? "Sensor"}
        itemType="Sensor"
        loading={isDeleting}
        message="Are you sure you want to detach and soft-delete this sensor? Historical calibrations will be retained in logs."
      />

      {/* Battery Modals */}
      <BatteryFormModal open={addingBattery} onClose={() => setAddingBattery(false)} />
      <BatteryFormModal open={Boolean(editingBattery)} battery={editingBattery} onClose={() => setEditingBattery(null)} />
      <ConfirmDeleteModal
        open={Boolean(batteryToDelete)}
        onClose={() => setBatteryToDelete(null)}
        onConfirm={handleConfirmDeleteBattery}
        title="Remove Battery Pack"
        itemName={batteryToDelete?.serialNumber ?? "Battery"}
        itemType="Battery Pack"
        loading={isDeleting}
        message="Are you sure you want to soft-archive this battery unit? It will be removed from flight allocation pools."
      />
    </div>
  );
}
