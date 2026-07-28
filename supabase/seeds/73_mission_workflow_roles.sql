insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,confirmation_token,recovery_token,
 email_change_token_new,email_change,email_change_token_current,reauthentication_token,phone_change,phone_change_token,
 raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values('00000000-0000-0000-0000-000000000000','21000000-0000-4000-8000-000000000004','authenticated','authenticated',
 'seed.operator@example.test',extensions.crypt('MangroScan-Dev-2026!',extensions.gen_salt('bf')),now(),'','','','','','','','',
 '{"provider":"email","providers":["email"]}','{"name":"Seed Drone Operator","development_account":true}',now(),now())
on conflict(id) do update set encrypted_password=excluded.encrypted_password,updated_at=now();
insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
values('21000000-0000-4000-8000-000000000004','21000000-0000-4000-8000-000000000004','seed.operator@example.test',
 '{"sub":"21000000-0000-4000-8000-000000000004","email":"seed.operator@example.test"}','email',now(),now(),now())
on conflict(provider_id,provider) do nothing;
update public.users set organization_id='20000000-0000-4000-8000-000000000001' where user_id='21000000-0000-4000-8000-000000000004';
insert into public.user_roles(user_id,role_id) select '21000000-0000-4000-8000-000000000004',role_id from public.roles where code='drone_operator'
on conflict(user_id) do update set role_id=excluded.role_id;

insert into public.mission_team_members(mission_id,user_id,team_role,assigned_by) values
('50000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002','researcher','21000000-0000-4000-8000-000000000002'),
('50000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000003','environmental_specialist','21000000-0000-4000-8000-000000000002'),
('50000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000004','drone_operator','21000000-0000-4000-8000-000000000002')
on conflict(mission_id,user_id) do update set team_role=excluded.team_role;
insert into public.mission_drone_assignments(assignment_id,mission_id,drone_id,assigned_by)
values('74000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002')
on conflict(mission_id,drone_id) do update set unassigned_at=null;
insert into public.mission_sensor_assignments(assignment_id,mission_id,sensor_id,assigned_by)
values('74100000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002')
on conflict(mission_id,sensor_id) do update set unassigned_at=null;
insert into public.mission_battery_assignments(assignment_id,mission_id,battery_id,assigned_by)
values('74200000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','43000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002')
on conflict(mission_id,battery_id) do update set unassigned_at=null;

update public.flight_sessions set pilot_user_id='21000000-0000-4000-8000-000000000004',
 review_status=case sortie_code when 'FLIGHT-SIIT-001' then 'approved_for_processing' when 'FLIGHT-SIIT-002' then 'pending_review' else 'needs_recapture' end,
 submitted_for_review_at='2026-07-10 11:00+08',
 reviewed_by=case when sortie_code<>'FLIGHT-SIIT-002' then '21000000-0000-4000-8000-000000000003'::uuid end,
 reviewed_at=case when sortie_code<>'FLIGHT-SIIT-002' then '2026-07-10 12:00+08'::timestamptz end,
 review_notes=case when sortie_code='FLIGHT-SIIT-003' then 'Synthetic recapture request: motion blur exceeds the development quality threshold.' end,
 quality_status=case when sortie_code='FLIGHT-SIIT-003' then 'needs_recapture' else 'acceptable' end,
 duration_minutes=28,actual_avg_altitude_m=44.3
where mission_id='50000000-0000-4000-8000-000000000001';
insert into public.flight_checklists(checklist_id,flight_session_id,checklist_type,battery_ok,weather_ok,gps_ok,camera_ok,depth_sensor_ok,storage_ok,overall_status,remarks,checked_by)
select ('74300000-0000-4000-8000-'||lpad(((f*10)+c)::text,12,'0'))::uuid,
 ('51000000-0000-4000-8000-'||lpad(f::text,12,'0'))::uuid,
 (array['pre_flight','post_flight'])[c],true,true,true,true,true,true,'passed','Synthetic development checklist.',
 '21000000-0000-4000-8000-000000000004'
from generate_series(1,3)f cross join generate_series(1,2)c on conflict(flight_session_id,checklist_type) do update set overall_status=excluded.overall_status;
insert into public.flight_environment_logs(environment_log_id,flight_session_id,weather_condition,wind_speed_mps,temperature_c,humidity_percent,visibility_status,notes,recorded_by)
select ('74400000-0000-4000-8000-'||lpad(f::text,12,'0'))::uuid,
 ('51000000-0000-4000-8000-'||lpad(f::text,12,'0'))::uuid,'partly_cloudy',3.2+f*.3,29.1,78,'good',
 'Synthetic operational environment log.','21000000-0000-4000-8000-000000000004'
from generate_series(1,3)f on conflict(environment_log_id) do update set wind_speed_mps=excluded.wind_speed_mps;
insert into public.battery_usage_logs(battery_usage_id,battery_id,flight_session_id,start_percent,end_percent,usage_minutes,notes,recorded_by)
select ('74500000-0000-4000-8000-'||lpad(f::text,12,'0'))::uuid,'43000000-0000-4000-8000-000000000001',
 ('51000000-0000-4000-8000-'||lpad(f::text,12,'0'))::uuid,100,38-f,28,'Synthetic battery usage.',
 '21000000-0000-4000-8000-000000000004' from generate_series(1,3)f
on conflict(battery_usage_id) do update set end_percent=excluded.end_percent;
