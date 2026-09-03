import {apiClient} from "./client";import{createHardwareApi}from"./hardwareCore";
export const hardwareApi=createHardwareApi(apiClient);export{createHardwareApi}from"./hardwareCore";export type{DroneCreate,DroneDetail,DroneResource,SensorCalibrationCreate,SensorCalibrationResource,SensorCreate,SensorResource}from"./hardwareCore";
