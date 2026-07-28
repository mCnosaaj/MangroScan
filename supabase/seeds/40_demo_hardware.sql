insert into public.drones(drone_id,organization_id,asset_code,name,manufacturer,model,serial_number) values
('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','DRONE-DEMO-01','Capstone Mapping Drone','Fictional Robotics','Surveyor X','DEMO-NOT-A-REAL-SERIAL')
on conflict(organization_id,asset_code) do nothing;
insert into public.drone_sensors(sensor_id,organization_id,drone_id,asset_code,name,sensor_type) values
('41000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','SENSOR-DEMO-01','Capstone RGB Sensor','RGB')
on conflict(organization_id,asset_code) do nothing;
insert into public.sensor_calibrations(calibration_id,sensor_id,calibrated_at,calibrated_by,method,valid_until,notes) values
('42000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001','2026-01-01','Capstone Lab','Synthetic checkerboard','2027-01-01','Fictional calibration')
on conflict(calibration_id) do nothing;
insert into public.battery_packs(battery_id,organization_id,asset_code,serial_number,health_percent) values
('43000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','BATTERY-DEMO-01','DEMO-BATTERY',98)
on conflict(organization_id,asset_code) do nothing;
