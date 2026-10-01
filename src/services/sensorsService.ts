import { hardwareApi, type SensorResource } from "../api/hardware";
import type { Sensor } from "../types";
import type { Actor } from "./crudService";

const sensorType: Record<SensorResource["sensor_type"], Sensor["type"]> = {
  rgb_camera: "RGB camera",
  lidar: "LiDAR",
  depth: "Depth",
  gps: "GPS/IMU",
  imu: "GPS/IMU",
};

function entity(item: SensorResource): Sensor {
  return {
    id: item.sensor_id,
    name: item.sensor_name,
    type: sensorType[item.sensor_type],
    model: item.model ?? "",
    serialNumber: item.serial_number ?? "",
    status: item.status,
    calibrationStatus: item.calibration_required ? "Required" : "Not required",
    lastCalibrated: "",
  };
}

export const sensorsService = {
  async list(): Promise<Sensor[]> {
    const drones = await hardwareApi.listDrones({ per_page: 100 });
    const details = await Promise.all(drones.map((drone) => hardwareApi.getDrone(drone.drone_id)));
    return details.flatMap((detail) => detail.sensors.map(entity));
  },

  async create(sensor: Sensor, actor: Actor, droneId?: string): Promise<void> {
    if (!actor.id) throw new Error("An authenticated user is required.");
    if (!droneId) throw new Error("Select the drone that will carry this sensor.");
    const type = Object.entries(sensorType).find(([, label]) => label === sensor.type)?.[0] as
      | SensorResource["sensor_type"]
      | undefined;
    if (!type) throw new Error("Unsupported sensor type.");
    await hardwareApi.createSensor(droneId, {
      sensor_name: sensor.name,
      sensor_type: type,
      model: sensor.model || undefined,
      serial_number: sensor.serialNumber || undefined,
      calibration_required: true,
      status: "active",
    });
  },

  async update(sensor: Sensor, actor: Actor): Promise<void> {
    if (!actor.id) throw new Error("An authenticated user is required.");
    const type = Object.entries(sensorType).find(([, label]) => label === sensor.type)?.[0] as
      | SensorResource["sensor_type"]
      | undefined;
    await hardwareApi.updateSensor(sensor.id, {
      sensor_name: sensor.name,
      ...(type ? { sensor_type: type } : {}),
      model: sensor.model || undefined,
      serial_number: sensor.serialNumber || undefined,
      status: (sensor.status as SensorResource["status"]) || "active",
    });
  },

  async remove(id: string): Promise<void> {
    await hardwareApi.deleteSensor(id);
  },
};
