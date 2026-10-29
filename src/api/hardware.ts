import {apiClient} from "./client";import{createHardwareApi}from"./hardwareCore";
export const hardwareApi=createHardwareApi(apiClient);export{createHardwareApi}from"./hardwareCore";export type{DroneCreate,DroneDetail,DroneResource,SensorCreate,SensorResource,CalibrationResource,CalibrationCreate,BatteryResource,BatteryCreate}from"./hardwareCore";
