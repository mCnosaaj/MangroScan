-- Seed data for schema-v2.sql, translated 1:1 from src/data/mockData.ts.
-- Run once after schema-v2.sql.

insert into public.survey_sites (id, code, name, barangay, city, province, area_hectares, environment_type, boundary_defined, monitoring_plots, access_notes, access_permission, status, latitude, longitude)
values
  ('site-01','SIT-NBD-01','North Bais Bay Mangrove Reserve','Okiot','Bais City','Negros Oriental',42.8,'Estuarine mangrove',true,8,'Coordinate boat access with the coastal resource office.','LGU research permit active','active',9.59718,123.11842),
  ('site-02','SIT-DPL-02','Dauin Coastal Monitoring Site','Masaplod Norte','Dauin','Negros Oriental',18.4,'Fringing mangrove',true,5,'Low tide access preferred; shallow mudflat on eastern edge.','DENR endorsement recorded','active',9.1798,123.2674),
  ('site-03','SIT-MNJ-03','Manjuyod Restoration Block','Campuyo','Manjuyod','Negros Oriental',27.6,'Restoration plantation',false,4,'Boundary confirmation pending with barangay environment officer.','Provisional site access','inactive',9.7995,123.1965)
on conflict (id) do nothing;

insert into public.drones (id, name, model, serial_number, status, battery, cycle_count, availability, calibration_status, sensors, flight_hours, last_sync)
values
  ('DRN-M350-01','Bakawan One','Matrice 350 RTK','M350-8821-X','in_flight',78,64,'Assigned to MSN-2026-014','current',array['Zenmuse L2 LiDAR','RGB mapping camera'],184,'2 min ago'),
  ('DRN-M3E-02','Pagatpat Two','Mavic 3 Enterprise','M3E-7740-P','available',96,41,'Mission-ready','current',array['Mechanical shutter RGB','RTK GPS/IMU'],138,'8 min ago'),
  ('DRN-VTOL-03','Bungalon VTOL','Custom Coastal VTOL','VTOL-0012-A','maintenance',22,112,'Unavailable','overdue',array['Depth module','GPS/IMU'],311,'3 days ago')
on conflict (id) do nothing;

insert into public.sensors (id, name, type, model, serial_number, status, calibration_status, last_calibrated)
values
  ('SNS-L2-01','Canopy LiDAR L2','LiDAR','Zenmuse L2','L2-0922','active','current','2026-06-03'),
  ('SNS-RGB-01','Mapping RGB P1','RGB camera','Zenmuse P1','P1-4418','active','current','2026-05-29'),
  ('SNS-RGB-02','M3E RGB Camera','RGB camera','M3E Wide','RGB-7740','active','current','2026-06-15'),
  ('SNS-GPS-03','VTOL GPS/IMU','GPS/IMU','Cube Orange+','GPS-2210','maintenance','overdue','2026-02-18')
on conflict (id) do nothing;

insert into public.battery_packs (id, serial_number, percentage, cycle_count, health, status, last_used)
values
  ('BAT-TB65-01','TB65-A103',92,64,96,'available','MSN-2026-014'),
  ('BAT-TB65-02','TB65-A104',78,67,94,'in_use','MSN-2026-014'),
  ('BAT-M3-03','M3E-B209',100,41,98,'available','MSN-2026-009')
on conflict (id) do nothing;

insert into public.flight_sessions (code, mission_code, drone_id, pilot, takeoff, landing, planned_altitude, average_altitude, started_at, ended_at, duration_minutes, status, quality_status, waypoints, environment, notes, checklist_passed)
values
  ('FLT-2026-041','MSN-2026-014','DRN-M350-01','Paolo Reyes','9.5969, 123.1182','9.5971, 123.1185',80,78.6,'2026-07-02 06:42',null,46,'flying','pending',38,'Wind 9 km/h · 29°C · visibility good','RTK fixed; sortie 2 of 3.',true),
  ('FLT-2026-038','MSN-2026-009','DRN-M350-01','Miguel Santos','9.5970, 123.1180','9.5968, 123.1181',85,84.2,'2026-06-20 06:10','2026-06-20 07:02',52,'completed','acceptable',44,'Wind 7 km/h · 28°C · humidity 82%','RGB and LiDAR synchronized.',true),
  ('FLT-2026-032','MSN-2026-007','DRN-M3E-02','Carlo Dizon','9.1841, 123.2710','9.1840, 123.2708',70,31.4,'2026-06-12 07:11','2026-06-12 07:29',18,'failed','needs_recapture',6,'Wind 14 km/h · GPS degraded','Return-to-home triggered by IMU disagreement.',true),
  ('FLT-2026-043','MSN-2026-014','DRN-M3E-02','Carlo Dizon','9.5969, 123.1182','9.5969, 123.1182',75,0,'Not started',null,0,'aborted','pending',0,'Wind gusts exceeding 25 km/h','Pre-flight weather check failed; flight has not departed.',false)
on conflict (code) do nothing;

insert into public.checklists (flight_id, flight_code, type, battery_ok, weather_ok, gps_ok, camera_ok, depth_sensor_ok, storage_ok, overall_status, remarks, checked_by)
select f.id, h.flight_code, h.type, h.battery_ok, h.weather_ok, h.gps_ok, h.camera_ok, h.depth_sensor_ok, h.storage_ok, h.overall_status, h.remarks, h.checked_by
from public.flight_sessions f
join (values
  ('FLT-2026-041','pre-flight',true,true,true,true,true,true,'passed','All systems mission-ready.','Paolo Reyes'),
  ('FLT-2026-043','pre-flight',true,false,true,true,true,true,'failed','Wind gusts exceed 25 km/h. Flight cannot proceed.','Carlo Dizon')
) as h(flight_code, type, battery_ok, weather_ok, gps_ok, camera_ok, depth_sensor_ok, storage_ok, overall_status, remarks, checked_by) on h.flight_code = f.code
where not exists (
  select 1 from public.checklists existing where existing.flight_id = f.id and existing.type = h.type
);

insert into public.validation_sessions (id, site, mission_code, plot, validated_by, method, date, ground_truth_records, matched, false_positive, false_negative, corrected, status)
values
  ('VAL-2026-018','North Bais Bay Mangrove Reserve','MSN-2026-009','NBB-P03','Ana Lim','Transect and GNSS matching','2026-06-24',126,112,5,7,14,'in_review'),
  ('VAL-2026-015','Dauin Coastal Monitoring Site','MSN-2026-007','DCM-P02','Josefina Uy','Plot census','2026-06-15',84,69,8,7,11,'completed')
on conflict (id) do nothing;

insert into public.reports (id, title, type, audience, mission_code, status, generated_at, formats)
values
  ('RPT-026','North Bais Q2 Mangrove Monitoring Summary','Monitoring summary report','LGU / DENR','MSN-2026-009','approved','2026-06-26',array['PDF','Excel','GeoJSON']),
  ('RPT-024','Okiot Species Classification and Confidence Review','Species classification report','Research / Capstone','MSN-2026-009','draft','2026-06-23',array['PDF','CSV']),
  ('RPT-021','Dauin Post-Storm Mission Summary','Mission summary report','Project monitoring','MSN-2026-007','approved','2026-06-14',array['PDF','KML'])
on conflict (id) do nothing;

insert into public.species_references (scientific_name, common_name, local_name, growth_rate, description, active)
values
  ('Rhizophora apiculata','Tall-stilt mangrove','Bakawan lalaki',62,'Dominant stilt-root species in protected tidal channels.',true),
  ('Avicennia marina','Grey mangrove','Bungalon',48,'Salt-tolerant pioneer species common on seaward margins.',true),
  ('Sonneratia alba','Mangrove apple','Pagatpat',71,'Fast-growing seaward species with pneumatophores.',true),
  ('Bruguiera gymnorhiza','Large-leafed orange mangrove','Pototan',53,'Back-mangrove species found in less frequently inundated plots.',true)
on conflict (scientific_name) do nothing;
