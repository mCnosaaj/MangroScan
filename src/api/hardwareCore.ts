import type { ApiClient, ApiQuery } from "./client";

interface Envelope<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export interface DroneResource {
  drone_id: string;
  organization_id: string;
  drone_name: string;
  model?: string | null;
  serial_number?: string | null;
  firmware_version?: string | null;
  max_flight_minutes?: number | null;
  payload_capacity_grams?: number | null;
  status: "available" | "maintenance" | "retired";
  image_path?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SensorResource {
  sensor_id: string;
  drone_id: string;
  sensor_name: string;
  sensor_type: "rgb_camera" | "lidar" | "depth" | "gps" | "imu";
  manufacturer?: string | null;
  model?: string | null;
  serial_number?: string | null;
  resolution?: string | null;
  range_meters?: number | null;
  calibration_required: boolean;
  status: "active" | "inactive" | "maintenance";
  created_at?: string;
  updated_at?: string;
}

export interface DroneDetail {
  drone: DroneResource;
  sensors: SensorResource[];
}

export interface DroneCreate {
  drone_name: string;
  model?: string;
  serial_number?: string;
  firmware_version?: string;
  max_flight_minutes?: number;
  payload_capacity_grams?: number;
  status: DroneResource["status"];
  image_path?: string;
}

export interface SensorCreate {
  sensor_name: string;
  sensor_type: SensorResource["sensor_type"];
  manufacturer?: string;
  model?: string;
  serial_number?: string;
  resolution?: string;
  range_meters?: number;
  calibration_required: boolean;
  status: SensorResource["status"];
}

export interface CalibrationResource {
  calibration_id: string;
  sensor_id: string;
  sensor_name?: string;
  calibration_date: string;
  calibration_method: string;
  calibration_file_path?: string | null;
  calibration_notes?: string | null;
  is_valid: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CalibrationCreate {
  calibration_date: string;
  calibration_method: string;
  calibration_file_path?: string;
  calibration_notes?: string;
  is_valid: boolean;
}

export interface BatteryResource {
  battery_id: string;
  organization_id: string;
  battery_code: string;
  battery_type: string;
  capacity_mah?: number | null;
  voltage?: number | null;
  status: string;
  created_at?: string;
  updated_at?: string;
}

export interface BatteryCreate {
  battery_code: string;
  battery_type: string;
  capacity_mah?: number | null;
  voltage?: number | null;
  status?: string;
}

export function createHardwareApi(client: ApiClient) {
  const unwrap = async <T>(request: Promise<Envelope<T>>) => (await request).data;

  return {
    listDrones: (query: ApiQuery = {}) =>
      unwrap(client.request<Envelope<DroneResource[]>>("/drones", { query })),
    createDrone: (body: DroneCreate) =>
      unwrap(client.request<Envelope<DroneResource>>("/drones", { method: "POST", body })),
    getDrone: (id: string) =>
      unwrap(client.request<Envelope<DroneDetail>>(`/drones/${id}`)),
    updateDrone: (id: string, body: Partial<DroneCreate>) =>
      unwrap(client.request<Envelope<DroneResource>>(`/drones/${id}`, { method: "PATCH", body })),
    replaceDrone: (id: string, body: DroneCreate) =>
      unwrap(client.request<Envelope<DroneResource>>(`/drones/${id}`, { method: "PUT", body })),
    deleteDrone: (id: string) =>
      client.request<void>(`/drones/${id}`, { method: "DELETE" }),

    listDroneSensors: (droneId: string) =>
      unwrap(client.request<Envelope<SensorResource[]>>(`/drones/${droneId}/sensors`)),
    createSensor: (droneId: string, body: SensorCreate) =>
      unwrap(client.request<Envelope<SensorResource>>(`/drones/${droneId}/sensors`, { method: "POST", body })),
    getSensor: (id: string) =>
      unwrap(client.request<Envelope<SensorResource>>(`/sensors/${id}`)),
    updateSensor: (id: string, body: Partial<SensorCreate>) =>
      unwrap(client.request<Envelope<SensorResource>>(`/sensors/${id}`, { method: "PATCH", body })),
    replaceSensor: (id: string, body: SensorCreate) =>
      unwrap(client.request<Envelope<SensorResource>>(`/sensors/${id}`, { method: "PUT", body })),
    deleteSensor: (id: string) =>
      client.request<void>(`/sensors/${id}`, { method: "DELETE" }),

    listCalibrations: (query: ApiQuery = {}) =>
      unwrap(client.request<Envelope<CalibrationResource[]>>("/calibrations", { query })),
    listSensorCalibrations: (sensorId: string, query: ApiQuery = {}) =>
      unwrap(client.request<Envelope<CalibrationResource[]>>(`/sensors/${sensorId}/calibrations`, { query })),
    createCalibration: (sensorId: string, body: CalibrationCreate) =>
      unwrap(client.request<Envelope<CalibrationResource>>(`/sensors/${sensorId}/calibrations`, { method: "POST", body })),

    listBatteries: (query: ApiQuery = {}) =>
      unwrap(client.request<Envelope<BatteryResource[]>>("/batteries", { query })),
    createBattery: (body: BatteryCreate) =>
      unwrap(client.request<Envelope<BatteryResource>>("/batteries", { method: "POST", body })),
    getBattery: (id: string) =>
      unwrap(client.request<Envelope<BatteryResource>>(`/batteries/${id}`)),
    updateBattery: (id: string, body: BatteryCreate) =>
      unwrap(client.request<Envelope<BatteryResource>>(`/batteries/${id}`, { method: "PUT", body })),
    patchBattery: (id: string, body: Partial<BatteryCreate>) =>
      unwrap(client.request<Envelope<BatteryResource>>(`/batteries/${id}`, { method: "PATCH", body })),
    deleteBattery: (id: string) =>
      client.request<void>(`/batteries/${id}`, { method: "DELETE" }),
  };
}
