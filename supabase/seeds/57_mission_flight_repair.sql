-- New-file repair because Supabase does not re-execute previously recorded seed files.
insert into public.survey_missions(mission_id,organization_id,site_id,mission_code,title,objective,planned_start,planned_end,status,created_by)
select '50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
 '30000000-0000-4000-8000-000000000001','MISSION-SIIT-BASELINE-001','Si-it Baseline Full-Pipeline Survey',
 'Detection, counting, species, canopy height, and approximate age.','2026-07-10 06:00+08','2026-07-10 10:00+08','completed',u.user_id
from public.users u where u.email='researcher@example.test'
on conflict(mission_id) do update set site_id=excluded.site_id,mission_code=excluded.mission_code,title=excluded.title,
 objective=excluded.objective,status=excluded.status;
insert into public.survey_missions(mission_id,organization_id,site_id,mission_code,title,objective,planned_start,planned_end,status,created_by)
select v.id,'20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',v.code,v.title,v.objective,v.starts,v.ends,v.status,u.user_id
from (values
 ('50000000-0000-4000-8000-000000000002'::uuid,'MISSION-SIIT-VALIDATION-002','Si-it Ground Validation Survey','Ground-truth comparison for all four AI outputs.','2026-07-17 06:00+08'::timestamptz,'2026-07-17 10:00+08'::timestamptz,'completed'),
 ('50000000-0000-4000-8000-000000000003'::uuid,'MISSION-SIIT-MONITORING-003','Si-it Seasonal Monitoring Survey','Development demonstration of repeat monitoring.','2026-08-15 06:00+08'::timestamptz,'2026-08-15 10:00+08'::timestamptz,'planned')
)v(id,code,title,objective,starts,ends,status) cross join public.users u where u.email='researcher@example.test'
on conflict(mission_id) do update set mission_code=excluded.mission_code,title=excluded.title,status=excluded.status;
insert into public.flight_sessions(flight_session_id,mission_id,drone_id,sortie_code,planned_altitude_m,takeoff_location,landing_location,started_at,ended_at,status,created_by)
select ('51000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'50000000-0000-4000-8000-000000000001',
 '40000000-0000-4000-8000-000000000001',format('FLIGHT-SIIT-%s',lpad(i::text,3,'0')),45,
 st_setsrid(st_makepoint(123.13805,9.06840),4326),st_setsrid(st_makepoint(123.13810,9.06845),4326),
 '2026-07-10 06:00+08'::timestamptz+(i||' hours')::interval,'2026-07-10 06:28+08'::timestamptz+(i||' hours')::interval,
 'completed','21000000-0000-4000-8000-000000000002'
from generate_series(1,3)i on conflict(flight_session_id) do update set status=excluded.status;
insert into public.flight_waypoints(waypoint_id,flight_session_id,sequence_no,waypoint_location,altitude_m)
select ('51100000-0000-4000-8000-'||lpad(((f*10)+w)::text,12,'0'))::uuid,
 ('51000000-0000-4000-8000-'||lpad(f::text,12,'0'))::uuid,w,
 st_setsrid(st_makepoint(123.13810+(w*.00022),9.06845+(f*.00045)),4326),45
from generate_series(1,3)f cross join generate_series(1,7)w
on conflict(flight_session_id,sequence_no) do update set waypoint_location=excluded.waypoint_location;
