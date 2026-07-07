-- Seed data for schema-v2.sql, translated 1:1 from src/data/mockData.ts.
-- Run once after schema-v2.sql.

insert into public.survey_sites (id, code, name, barangay, city, province, area_hectares, environment_type, boundary_defined, monitoring_plots, access_notes, access_permission, status, latitude, longitude)
values
  ('site-01','SIT-NBD-01','North Bais Bay Mangrove Reserve','Okiot','Bais City','Negros Oriental',42.8,'Estuarine mangrove',true,8,'Coordinate boat access with the coastal resource office.','LGU research permit active','active',9.59718,123.11842),
  ('site-02','SIT-DPL-02','Dauin Coastal Monitoring Site','Masaplod Norte','Dauin','Negros Oriental',18.4,'Fringing mangrove',true,5,'Low tide access preferred; shallow mudflat on eastern edge.','DENR endorsement recorded','active',9.1798,123.2674),
  ('site-03','SIT-MNJ-03','Manjuyod Restoration Block','Campuyo','Manjuyod','Negros Oriental',27.6,'Restoration plantation',false,4,'Boundary confirmation pending with barangay environment officer.','Provisional site access','inactive',9.7995,123.1965),
  ('site-04','SIT-STN-04','Siit Mangrove Ecopark','Bonbonon','Siaton','Negros Oriental',15.2,'Ecotourism mangrove boardwalk',true,3,'Coordinate with the ecopark caretakers before flights; boardwalk stays open to visitors.','LGU tourism office endorsement','active',9.1346,123.2378)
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

insert into public.species_references (scientific_name, common_name, local_name, growth_rate, description, active, label_class, class_index, identifying_marks, target_count)
values
  ('Rhizophora apiculata','Tall-stilt mangrove','Bakhaw lalaki',62,'Dominant stilt-root species in protected tidal channels.',true,'Rhizophora apiculata',2,array['Prominent stilt roots and aerial prop roots descending from trunk or branches','Opposite leathery leaves; close-ups should capture the leaf tip and leaf base','Long, pointed, cylindrical propagules / hypocotyls','Dark grey to brown bark on mature trunks','Common on wet muddy or silty tidal mangrove zones and channel edges','Can be confused with other Rhizophora; roots plus propagules are the strongest evidence'],400),
  ('Avicennia marina','Grey mangrove','Bungalon / Api-api / Miapi',48,'Salt-tolerant pioneer species common on seaward margins.',true,'Avicennia marina',0,array['Pencil-like pneumatophores / breathing roots around the trunk, not stilt roots','Opposite, thick leaves: glossy green above and pale, silvery, or greyish underneath','Smooth light-grey to whitish bark that may flake in thin brittle pieces','Small white, cream, or golden-yellow flowers in small clusters','Open grey-green crown; often a pioneer on muddy intertidal flats','Best evidence: root field plus close-up of the pale leaf underside'],400),
  ('Sonneratia alba','Mangrove apple','Pagatpat',71,'Fast-growing seaward species with pneumatophores.',true,'Sonneratia alba',3,array['Thick blunt or finger-like pneumatophores, usually stouter than Avicennia pencil roots','Rounded to obovate leaves on a seaward or creek-side crown','White flowers with many stamens, often with pinkish color at the base','Round, flattened, dark-green fruit that may reach about 5 cm long','Cracked to fissured brownish bark that can turn grey below the tidal mark','Common on sheltered sandy seashores, tidal creeks, and seaward mangrove edges'],400),
  ('Bruguiera gymnorhiza','Large-leafed orange mangrove','Pototan / Busain',53,'Back-mangrove species found in less frequently inundated plots.',true,'Bruguiera gymnorhiza',1,array['Knee-like or looped breathing roots; short prop roots rather than tall stilt roots','Large glossy elliptic to obovate leaves, often 5-15 cm long','Solitary hanging flowers with pinkish-green to reddish-brown calyx and pale petals that brown with age','Turbinate fruit and straight spindle or cigar-shaped hypocotyl/propagule','Reddish-brown, light-brown, or grey-brown bark','Usually middle or inner mangrove zones, often on less exposed intertidal mud-flats or estuaries'],400),
  ('Non-mangrove','Non-mangrove / background / unknown','Negative sample',0,'Negative class for background, incorrect objects, and unknown samples.',true,'Non-mangrove',4,array['Negative sample','Background vegetation','Incorrect object','Unknown object'],400)
on conflict (scientific_name) do update set
  common_name = excluded.common_name,
  local_name = excluded.local_name,
  label_class = excluded.label_class,
  class_index = excluded.class_index,
  identifying_marks = excluded.identifying_marks,
  target_count = excluded.target_count,
  active = excluded.active;

insert into public.tree_observations
  (id, tree_code, mission_code, flight_code, source_image, location, latitude, longitude, crown_polygon, bounding_box, detection_confidence, final_species, common_name, final_height, estimated_age, age_range, validation_status, classification_confidence)
values
  ('tree-demo-001','TREE-NBB-0001','MSN-2026-009','FLT-2026-038','okiot_sortie_01_rgb.zip','9.59691, 123.11821',9.59691,123.11821,true,'x:421 y:188 w:74 h:69',93.4,'Rhizophora apiculata','Tall-stilt mangrove',11.8,19,'17-21 years','matched',91.2),
  ('tree-demo-002','TREE-NBB-0002','MSN-2026-009','FLT-2026-038','okiot_sortie_01_rgb.zip','9.59695, 123.11825',9.59695,123.11825,true,'x:508 y:210 w:69 h:64',88.9,'Avicennia marina','Grey mangrove',8.6,18,'16-20 years','unvalidated',78.4),
  ('tree-demo-003','TREE-NBB-0003','MSN-2026-009','FLT-2026-038','okiot_sortie_01_rgb.zip','9.59702, 123.11832',9.59702,123.11832,true,'x:613 y:244 w:83 h:77',95.1,'Sonneratia alba','Mangrove apple',13.4,19,'18-21 years','matched',89.8),
  ('tree-demo-004','TREE-NBB-0004','MSN-2026-009','FLT-2026-038','okiot_sortie_01_rgb.zip','9.59708, 123.11837',9.59708,123.11837,false,'x:704 y:309 w:58 h:54',72.6,'Bruguiera gymnorhiza','Large-leafed orange mangrove',7.9,15,'13-17 years','needs_validation',66.7),
  ('tree-demo-005','TREE-DAU-0001','MSN-2026-007','FLT-2026-032','dauin_post_storm_rgb.zip','9.18410, 123.27100',9.18410,123.27100,true,'x:322 y:176 w:66 h:61',82.3,'Avicennia marina','Grey mangrove',6.4,13,'11-15 years','corrected',74.1),
  ('tree-demo-006','TREE-DAU-0002','MSN-2026-007','FLT-2026-032','dauin_post_storm_rgb.zip','9.18417, 123.27109',9.18417,123.27109,false,'x:379 y:226 w:52 h:49',69.5,'Rhizophora apiculata','Tall-stilt mangrove',5.8,9,'8-11 years','false_positive',61.9)
on conflict (tree_code) do nothing;

insert into public.processing_jobs
  (id, mission_code, job_type, status, run_type, model_version, progress, input_summary, output_summary, started_at, completed_at, parameters, target_tree_code, provider, candidate_summary)
values
  ('job-demo-001','MSN-2026-009','Species classification','completed','species_classification','plantnet-interim',100,'Target tree TREE-NBB-0001 - organ: leaf','Rhizophora apiculata - 91.2% (Pl@ntNet interim classifier)','2026-06-20 12:31','2026-06-20 12:33','organ=leaf','TREE-NBB-0001','plantnet','[{"rank":1,"scientificName":"Rhizophora apiculata","commonName":"Tall-stilt mangrove","confidence":91.2}]'::jsonb),
  ('job-demo-002','MSN-2026-009','Species classification','completed','species_classification','plantnet-interim',100,'Target tree TREE-NBB-0004 - organ: leaf','Bruguiera gymnorhiza - 66.7% (Pl@ntNet interim classifier)','2026-06-20 12:42','2026-06-20 12:44','organ=leaf','TREE-NBB-0004','plantnet','[{"rank":1,"scientificName":"Bruguiera gymnorhiza","commonName":"Large-leafed orange mangrove","confidence":66.7}]'::jsonb),
  ('job-demo-003','MSN-2026-007','Species classification','failed','species_classification','plantnet-interim',40,'Target tree TREE-DAU-0002 - organ: leaf','Awaiting retry','2026-06-12 09:12',null,'organ=leaf','TREE-DAU-0002','plantnet','[]'::jsonb),
  ('job-demo-004','MSN-2026-009','Species classification','completed','species_classification','plantnet-interim',100,'Target tree TREE-NBB-0002 - organ: leaf','Avicennia marina - 78.4% (Pl@ntNet interim classifier)','2026-06-20 12:36','2026-06-20 12:38','organ=leaf','TREE-NBB-0002','plantnet','[{"rank":1,"scientificName":"Avicennia marina","commonName":"Grey mangrove","confidence":78.4}]'::jsonb),
  ('job-demo-005','MSN-2026-009','Species classification','completed','species_classification','plantnet-interim',100,'Target tree TREE-NBB-0003 - organ: leaf','Sonneratia alba - 89.8% (Pl@ntNet interim classifier)','2026-06-20 12:39','2026-06-20 12:41','organ=leaf','TREE-NBB-0003','plantnet','[{"rank":1,"scientificName":"Sonneratia alba","commonName":"Mangrove apple","confidence":89.8}]'::jsonb)
on conflict (id) do nothing;

insert into public.annotation_projects
  (id, code, name, description, mission_code, target_labels, annotation_type, status, train_split, valid_split, test_split)
values
  (
    '00000000-0000-4000-8000-000000000101',
    'ANN-NBB-2026-001',
    'North Bais species training set',
    'Training-grade labels for mangrove crowns and species review using corrected Roboflow detections plus field validation.',
    'MSN-2026-009',
    array['Avicennia marina','Bruguiera gymnorhiza','Rhizophora apiculata','Sonneratia alba','Non-mangrove'],
    'mixed',
    'active',
    70,
    20,
    10
  )
on conflict (code) do nothing;

insert into public.annotation_items
  (id, project_id, source_image, image_width, image_height, split, status, priority, notes, upload_source)
values
  ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000101','okiot_sortie_01_rgb_0001.jpg',1600,900,'train','review',2,'Image type: Drone canopy. Seed item from completed Okiot RGB sortie.','drone'),
  ('00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000101','okiot_sortie_01_rgb_0002.jpg',1600,900,'valid','review',3,'Image type: Drone canopy. Hold for second validator review.','drone')
on conflict (id) do nothing;

insert into public.annotation_objects
  (id, item_id, tree_observation_id, label, common_name, annotation_kind, bbox, bbox_format, polygon, confidence, source, model_provider, model_version, review_status, is_occluded, is_truncated, quality_flags, notes)
values
  (
    '00000000-0000-4000-8000-000000000301',
    '00000000-0000-4000-8000-000000000201',
    'tree-demo-001',
    'Rhizophora apiculata',
    'Tall-stilt mangrove',
    'bbox',
    '{"x":0.263125,"y":0.208889,"width":0.04625,"height":0.076667}'::jsonb,
    'normalized',
    '[{"x":417,"y":190},{"x":456,"y":174},{"x":499,"y":204},{"x":481,"y":252},{"x":430,"y":250}]'::jsonb,
    91.2,
    'human',
    'roboflow',
    'mangrove-dataset/2',
    'approved',
    false,
    false,
    array['field_matched'],
    'Model proposal corrected and approved from field match TREE-NBB-0001.'
  ),
  (
    '00000000-0000-4000-8000-000000000302',
    '00000000-0000-4000-8000-000000000201',
    'tree-demo-004',
    'Bruguiera gymnorhiza',
    'Large-leafed orange mangrove',
    'bbox',
    '{"x":0.44,"y":0.343333,"width":0.03625,"height":0.06}'::jsonb,
    'normalized',
    '[]'::jsonb,
    66.7,
    'model',
    'plantnet',
    'plantnet-interim',
    'corrected',
    true,
    false,
    array['low_confidence','occluded'],
    'Needs species confirmation; crown partly hidden by neighboring canopy.'
  ),
  (
    '00000000-0000-4000-8000-000000000303',
    '00000000-0000-4000-8000-000000000202',
    'tree-demo-002',
    'Avicennia marina',
    'Grey mangrove',
    'bbox',
    '{"x":0.3175,"y":0.233333,"width":0.043125,"height":0.071111}'::jsonb,
    'normalized',
    '[{"x":501,"y":211},{"x":538,"y":193},{"x":578,"y":222},{"x":563,"y":270},{"x":514,"y":268}]'::jsonb,
    78.4,
    'human',
    'plantnet',
    'plantnet-interim',
    'approved',
    false,
    false,
    array['field_matched'],
    'Bungalon class seed for Avicennia marina species training.'
  ),
  (
    '00000000-0000-4000-8000-000000000304',
    '00000000-0000-4000-8000-000000000202',
    'tree-demo-003',
    'Sonneratia alba',
    'Mangrove apple',
    'bbox',
    '{"x":0.383125,"y":0.271111,"width":0.051875,"height":0.085556}'::jsonb,
    'normalized',
    '[{"x":608,"y":247},{"x":651,"y":226},{"x":700,"y":261},{"x":684,"y":318},{"x":626,"y":316}]'::jsonb,
    89.8,
    'human',
    'plantnet',
    'plantnet-interim',
    'approved',
    false,
    false,
    array['field_matched'],
    'Pagatpat class seed for Sonneratia alba species training.'
  )
on conflict (id) do nothing;

insert into public.annotation_reviews
  (id, object_id, decision, corrected_label, notes)
values
  ('00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000301','approved','Rhizophora apiculata','Approved after transect/GNSS match.'),
  ('00000000-0000-4000-8000-000000000402','00000000-0000-4000-8000-000000000303','approved','Avicennia marina','Approved as Bungalon training example.'),
  ('00000000-0000-4000-8000-000000000403','00000000-0000-4000-8000-000000000304','approved','Sonneratia alba','Approved as Pagatpat training example.'),
  ('00000000-0000-4000-8000-000000000404','00000000-0000-4000-8000-000000000302','corrected','Bruguiera gymnorhiza','Corrected and retained as a Pototan training example with occlusion flag.')
on conflict (id) do nothing;

insert into public.ground_truth_records
  (id, validation_session_id, tree_observation_id, annotation_object_id, field_code, species, common_name, latitude, longitude, height_m, crown_diameter_m, decision, validator_name, evidence_notes, captured_at)
values
  (
    '00000000-0000-4000-8000-000000000501',
    'VAL-2026-018',
    'tree-demo-001',
    '00000000-0000-4000-8000-000000000301',
    'NBB-P03-T001',
    'Rhizophora apiculata',
    'Tall-stilt mangrove',
    9.59691,
    123.11821,
    11.8,
    4.2,
    'matched',
    'Ana Lim',
    'Stilt roots and leaf morphology confirmed in plot P03.',
    '2026-06-24'
  ),
  (
    '00000000-0000-4000-8000-000000000502',
    'VAL-2026-018',
    'tree-demo-002',
    '00000000-0000-4000-8000-000000000303',
    'NBB-P03-T002',
    'Avicennia marina',
    'Grey mangrove',
    9.59695,
    123.11825,
    8.6,
    3.7,
    'matched',
    'Ana Lim',
    'Bungalon field tag matched to crown box and species reference.',
    '2026-06-24'
  ),
  (
    '00000000-0000-4000-8000-000000000503',
    'VAL-2026-018',
    'tree-demo-003',
    '00000000-0000-4000-8000-000000000304',
    'NBB-P03-T003',
    'Sonneratia alba',
    'Mangrove apple',
    9.59702,
    123.11832,
    13.4,
    4.8,
    'matched',
    'Ana Lim',
    'Pagatpat field tag matched to crown box and species reference.',
    '2026-06-24'
  ),
  (
    '00000000-0000-4000-8000-000000000504',
    'VAL-2026-018',
    'tree-demo-004',
    '00000000-0000-4000-8000-000000000302',
    'NBB-P03-T004',
    'Bruguiera gymnorhiza',
    'Large-leafed orange mangrove',
    9.59708,
    123.11837,
    7.9,
    3.2,
    'corrected',
    'Ana Lim',
    'Pototan label retained but marked for second review because the crown is occluded.',
    '2026-06-24'
  )
on conflict (id) do nothing;

insert into public.annotation_exports
  (id, project_id, format, status, item_count, object_count, manifest)
values
  (
    '00000000-0000-4000-8000-000000000601',
    '00000000-0000-4000-8000-000000000101',
    'coco',
    'generated',
    2,
    4,
    '{"labels":["Avicennia marina","Bruguiera gymnorhiza","Rhizophora apiculata","Sonneratia alba","Non-mangrove"],"splits":{"train":1,"valid":1,"test":0}}'::jsonb
  )
on conflict (id) do nothing;
