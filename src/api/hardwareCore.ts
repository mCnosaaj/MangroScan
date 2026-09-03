import type { ApiClient, ApiQuery } from "./client";
interface Envelope<T>{data:T;meta?:Record<string,unknown>}
export interface DroneResource {drone_id:string;organization_id:string;drone_name:string;model?:string|null;serial_number?:string|null;firmware_version?:string|null;max_flight_minutes?:number|null;payload_capacity_grams?:number|null;status:"available"|"maintenance"|"retired";created_at?:string;updated_at?:string}
export interface SensorResource {sensor_id:string;drone_id:string;sensor_name:string;sensor_type:"rgb_camera"|"lidar"|"depth"|"gps"|"imu";manufacturer?:string|null;model?:string|null;serial_number?:string|null;resolution?:string|null;range_meters?:number|null;calibration_required:boolean;status:"active"|"inactive"|"maintenance";created_at?:string;updated_at?:string}
export interface SensorCalibrationResource {calibration_id:string;sensor_id:string;calibration_date:string;calibration_method:string;calibration_file_path?:string|null;has_calibration_file?:boolean;calibration_notes?:string|null;is_valid:boolean;sensor?:{sensor_id:string;sensor_name:string;sensor_type:SensorResource["sensor_type"];calibration_required:boolean;drone?:{drone_id:string;drone_name:string}|null};created_at?:string;updated_at?:string}
export interface DroneDetail {drone:DroneResource;sensors:SensorResource[]}
export interface DroneCreate {drone_name:string;model?:string;serial_number?:string;firmware_version?:string;max_flight_minutes?:number;payload_capacity_grams?:number;status:DroneResource["status"]}
export interface SensorCreate {sensor_name:string;sensor_type:SensorResource["sensor_type"];manufacturer?:string;model?:string;serial_number?:string;resolution?:string;range_meters?:number;calibration_required:boolean;status:SensorResource["status"]}
export interface SensorCalibrationCreate {calibration_date:string;calibration_method:string;calibration_file_path?:string;calibration_notes?:string;is_valid:boolean}
export function createHardwareApi(client:ApiClient){const unwrap=async<T>(request:Promise<Envelope<T>>)=>(await request).data;return{
 listDrones:(query:ApiQuery={})=>unwrap(client.request<Envelope<DroneResource[]>>("/drones",{query})),
 createDrone:(body:DroneCreate)=>unwrap(client.request<Envelope<DroneResource>>("/drones",{method:"POST",body})),
 getDrone:(id:string)=>unwrap(client.request<Envelope<DroneDetail>>(`/drones/${id}`)),
 createSensor:(droneId:string,body:SensorCreate)=>unwrap(client.request<Envelope<SensorResource>>(`/drones/${droneId}/sensors`,{method:"POST",body})),
 listCalibrations:(query:ApiQuery={})=>unwrap(client.request<Envelope<SensorCalibrationResource[]>>("/sensor-calibrations",{query})),
 createCalibration:(sensorId:string,body:SensorCalibrationCreate)=>unwrap(client.request<Envelope<SensorCalibrationResource>>(`/sensors/${sensorId}/calibrations`,{method:"POST",body})),
};}
