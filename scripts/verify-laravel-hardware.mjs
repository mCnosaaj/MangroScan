import assert from"node:assert/strict";import{createHardwareApi}from"../src/api/hardwareCore.ts";
const calls=[];const client={baseUrl:"http://localhost:8000/api/v1",setUnauthorizedHandler(){},async request(path,options={}){calls.push({path,options});return{data:{}};}};const api=createHardwareApi(client);
await api.listDrones({status:"available",per_page:100});
await api.createDrone({drone_name:"Mavic 3",model:"M3M",serial_number:"SN-1",status:"available"});
await api.getDrone("drone-1");
await api.createSensor("drone-1",{sensor_name:"RGB",sensor_type:"rgb_camera",calibration_required:true,status:"active"});
assert.deepEqual(calls.map(({path,options})=>[options.method??"GET",path]),[["GET","/drones"],["POST","/drones"],["GET","/drones/drone-1"],["POST","/drones/drone-1/sensors"]]);
assert.deepEqual(calls[3].options.body,{sensor_name:"RGB",sensor_type:"rgb_camera",calibration_required:true,status:"active"});
console.log("Laravel hardware adapter verification passed.");
