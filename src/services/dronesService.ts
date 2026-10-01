import { hardwareApi, type DroneResource } from "../api/hardware";
import type { Drone } from "../types";
import type { Actor } from "./crudService";

function entity(item: DroneResource, sensors: string[] = []): Drone {
  return {
    id: item.drone_id,
    name: item.drone_name,
    model: item.model ?? "",
    serialNumber: item.serial_number ?? "",
    status: item.status,
    battery: 0,
    cycleCount: 0,
    availability: item.status === "available" ? "Mission-ready" : "Unavailable",
    calibrationStatus: "Not exposed",
    sensors,
    flightHours: 0,
    lastSync: item.updated_at ?? item.created_at ?? "",
    imagePath: item.image_path ?? undefined,
  };
}

export const dronesService = {
  async list(): Promise<Drone[]> {
    const drones = await hardwareApi.listDrones({ per_page: 100 });
    return Promise.all(
      drones.map(async (item) => {
        const detail = await hardwareApi.getDrone(item.drone_id);
        return entity(detail.drone, detail.sensors.map((sensor) => sensor.sensor_name));
      }),
    );
  },

  async create(drone: Drone, actor: Actor): Promise<void> {
    if (!actor.id) throw new Error("An authenticated user is required.");
    if (!["available", "maintenance", "retired"].includes(drone.status)) {
      throw new Error("The selected drone status is not supported by the API.");
    }
    await hardwareApi.createDrone({
      drone_name: drone.name,
      model: drone.model || undefined,
      serial_number: drone.serialNumber || undefined,
      status: drone.status as DroneResource["status"],
      image_path: drone.imagePath || undefined,
    });
  },

  async update(drone: Drone, actor: Actor): Promise<void> {
    if (!actor.id) throw new Error("An authenticated user is required.");
    if (!["available", "maintenance", "retired"].includes(drone.status)) {
      throw new Error("The selected drone status is not supported by the API.");
    }
    await hardwareApi.replaceDrone(drone.id, {
      drone_name: drone.name,
      model: drone.model || undefined,
      serial_number: drone.serialNumber || undefined,
      status: drone.status as DroneResource["status"],
      image_path: drone.imagePath || undefined,
    });
  },

  async remove(id: string): Promise<void> {
    await hardwareApi.deleteDrone(id);
  },
};
