-- Mission-centric operational workflow, fourth role, flight review, and secure mutations.
alter table public.roles drop constraint if exists roles_code_check;
alter table public.roles add constraint roles_code_check check(code in(
 'system_administrator','researcher','drone_operator','environmental_specialist'
));
insert into public.roles(code,display_name) values('drone_operator','Drone Operator')
on conflict(code) do update set display_name=excluded.display_name;
insert into public.permissions(code,description) select code,description from (values
 ('assigned_missions.read','View missions assigned to the operator'),
 ('flight_sessions.create','Create flights for assigned missions'),
 ('flight_sessions.update_own','Update own flights'),
 ('flight_checklists.manage_own','Manage own flight checklists'),
 ('flight_waypoints.manage_own','Manage own flight waypoints'),
 ('flight_environment.manage_own','Manage own flight environment logs'),
 ('battery_usage.manage_own','Manage own battery usage'),
 ('captured_data.upload_own','Upload data for own flights'),
 ('flight_sessions.submit_for_review','Submit own flights for specialist review'),
 ('flight_reviews.read','View flight review queues'),
 ('flight_reviews.manage','Approve, reject, or request recapture'),
 ('processing_jobs.read','View processing-job health'),
 ('processing_jobs.create','Create processing for approved flights')
)v(code,description) on conflict(code) do update set description=excluded.description;
with grants(role_code,permission_code) as(values
 ('drone_operator','assigned_missions.read'),('drone_operator','flight_sessions.create'),
 ('drone_operator','flight_sessions.read'),
 ('drone_operator','flight_sessions.update_own'),('drone_operator','flight_checklists.manage_own'),
 ('drone_operator','flight_waypoints.manage_own'),('drone_operator','flight_environment.manage_own'),
 ('drone_operator','battery_usage.manage_own'),('drone_operator','captured_data.upload_own'),
 ('drone_operator','flight_sessions.submit_for_review'),
 ('environmental_specialist','flight_reviews.read'),('environmental_specialist','flight_reviews.manage'),
 ('environmental_specialist','processing_jobs.create'),('researcher','processing_jobs.read'),
 ('system_administrator','processing_jobs.read')
)
insert into public.role_permissions(role_id,permission_id)
select r.role_id,p.permission_id from grants g join public.roles r on r.code=g.role_code join public.permissions p on p.code=g.permission_code
on conflict do nothing;

alter table public.survey_missions
  add column if not exists actual_start timestamptz,
  add column if not exists actual_end timestamptz,
  add column if not exists coverage_completed_ha numeric(12,3) not null default 0,
  add column if not exists approved_by uuid references public.users;
alter table public.survey_missions drop constraint if exists survey_missions_status_check;
alter table public.survey_missions add constraint survey_missions_status_check check(status in(
 'draft','planned','ready_for_flight','in_progress','awaiting_processing','processing',
 'results_ready','under_validation','completed','cancelled'
));
alter table public.flight_sessions
  add column if not exists pilot_user_id uuid references public.users,
  add column if not exists actual_avg_altitude_m numeric(8,2),
  add column if not exists duration_minutes numeric(8,2),
  add column if not exists quality_status text not null default 'pending',
  add column if not exists notes text,
  add column if not exists submitted_for_review_at timestamptz,
  add column if not exists review_status text not null default 'not_submitted',
  add column if not exists reviewed_by uuid references public.users,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_notes text,
  add column if not exists recapture_of_flight_id uuid references public.flight_sessions;
alter table public.flight_sessions add constraint flight_review_status_check
  check(review_status in('not_submitted','pending_review','approved_for_processing','needs_recapture','rejected'));
alter table public.validation_sessions add column if not exists flight_session_id uuid references public.flight_sessions;
alter table public.ground_truth_tree_records
  add column if not exists estimated_age_years numeric(8,2),
  add column if not exists diameter_cm numeric(8,2),
  add column if not exists health_status text,
  add column if not exists photo_path text;

create table public.flight_checklists(
 checklist_id uuid primary key default gen_random_uuid(),flight_session_id uuid not null references public.flight_sessions on delete cascade,
 checklist_type text not null check(checklist_type in('pre_flight','post_flight')),battery_ok boolean not null,
 weather_ok boolean not null,gps_ok boolean not null,camera_ok boolean not null,depth_sensor_ok boolean not null,
 storage_ok boolean not null,overall_status text not null check(overall_status in('passed','failed','conditional')),
 remarks text,checked_by uuid not null references public.users,created_at timestamptz not null default now(),
 unique(flight_session_id,checklist_type)
);
create table public.flight_environment_logs(
 environment_log_id uuid primary key default gen_random_uuid(),flight_session_id uuid not null references public.flight_sessions on delete cascade,
 recorded_at timestamptz not null default now(),weather_condition text not null,wind_speed_mps numeric,
 temperature_c numeric,humidity_percent numeric,visibility_status text,notes text,recorded_by uuid not null references public.users
);
create table public.battery_usage_logs(
 battery_usage_id uuid primary key default gen_random_uuid(),battery_id uuid not null references public.battery_packs,
 flight_session_id uuid not null references public.flight_sessions on delete cascade,start_percent numeric not null,
 end_percent numeric not null,usage_minutes numeric,notes text,recorded_by uuid not null references public.users,
 created_at timestamptz not null default now(),check(start_percent between 0 and 100),check(end_percent between 0 and 100)
);
alter table public.flight_checklists enable row level security;
alter table public.flight_environment_logs enable row level security;
alter table public.battery_usage_logs enable row level security;

create or replace function public.is_assigned_to_mission(p_mission uuid) returns boolean language sql stable security definer
set search_path=public as $$select exists(select 1 from mission_team_members where mission_id=p_mission and user_id=public.current_app_user_id())$$;
create or replace function public.owns_flight(p_flight uuid) returns boolean language sql stable security definer
set search_path=public as $$select exists(select 1 from flight_sessions where flight_session_id=p_flight and pilot_user_id=public.current_app_user_id())$$;

create policy operator_assigned_missions on public.survey_missions for select to authenticated
 using(public.has_role('drone_operator') and public.is_assigned_to_mission(mission_id));
create policy operator_own_flights_read on public.flight_sessions for select to authenticated
 using(public.has_role('drone_operator') and pilot_user_id=public.current_app_user_id() and public.is_assigned_to_mission(mission_id));
create policy specialist_flights_read on public.flight_sessions for select to authenticated
 using(public.has_permission('flight_reviews.read'));
create policy own_checklists on public.flight_checklists for all to authenticated
 using(public.owns_flight(flight_session_id)) with check(public.owns_flight(flight_session_id) and checked_by=public.current_app_user_id());
create policy specialist_checklists_read on public.flight_checklists for select to authenticated using(public.has_permission('flight_reviews.read'));
create policy own_environment on public.flight_environment_logs for all to authenticated
 using(public.owns_flight(flight_session_id)) with check(public.owns_flight(flight_session_id) and recorded_by=public.current_app_user_id());
create policy specialist_environment_read on public.flight_environment_logs for select to authenticated using(public.has_permission('flight_reviews.read'));
create policy own_battery_usage on public.battery_usage_logs for all to authenticated
 using(public.owns_flight(flight_session_id)) with check(public.owns_flight(flight_session_id) and recorded_by=public.current_app_user_id());
create policy specialist_battery_read on public.battery_usage_logs for select to authenticated using(public.has_permission('flight_reviews.read'));

create or replace function public.create_assigned_flight(p_mission uuid,p_sortie_code text,p_drone uuid,p_altitude numeric)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if not public.has_permission('flight_sessions.create') or not public.is_assigned_to_mission(p_mission) then raise exception 'forbidden' using errcode='42501';end if;
 if not exists(select 1 from mission_drone_assignments where mission_id=p_mission and drone_id=p_drone and unassigned_at is null) then raise exception 'drone is not assigned to mission';end if;
 insert into flight_sessions(mission_id,drone_id,sortie_code,planned_altitude_m,status,created_by,pilot_user_id)
 values(p_mission,p_drone,trim(p_sortie_code),p_altitude,'planned',public.current_app_user_id(),public.current_app_user_id()) returning flight_session_id into v_id;
 return v_id;
end$$;
create or replace function public.submit_flight_for_review(p_flight uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.has_permission('flight_sessions.submit_for_review') or not public.owns_flight(p_flight) then raise exception 'forbidden' using errcode='42501';end if;
 if not exists(select 1 from flight_checklists where flight_session_id=p_flight and checklist_type='post_flight' and overall_status='passed') then raise exception 'passed post-flight checklist required';end if;
 if not exists(select 1 from media_assets where flight_session_id=p_flight) then raise exception 'captured media required';end if;
 update flight_sessions set submitted_for_review_at=now(),review_status='pending_review' where flight_session_id=p_flight;
end$$;
create or replace function public.review_flight(p_flight uuid,p_decision text,p_notes text)
returns void language plpgsql security definer set search_path=public as $$
declare v_pilot uuid;
begin
 if not public.has_permission('flight_reviews.manage') then raise exception 'forbidden' using errcode='42501';end if;
 if p_decision not in('approved_for_processing','needs_recapture','rejected') then raise exception 'invalid review decision';end if;
 if p_decision in('needs_recapture','rejected') and nullif(trim(p_notes),'') is null then raise exception 'review reason required';end if;
 select pilot_user_id into v_pilot from flight_sessions where flight_session_id=p_flight and review_status='pending_review' for update;
 if v_pilot is null then raise exception 'flight is not pending review';end if;
 if v_pilot=public.current_app_user_id() then raise exception 'pilot cannot review own flight';end if;
 update flight_sessions set review_status=p_decision,reviewed_by=public.current_app_user_id(),reviewed_at=now(),review_notes=p_notes where flight_session_id=p_flight;
end$$;
create or replace function public.create_processing_job_for_flight(p_flight uuid,p_job_type text,p_input jsonb default '{}')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_job uuid;v_mission uuid;
begin
 if not public.has_permission('processing_jobs.create') then raise exception 'forbidden' using errcode='42501';end if;
 select mission_id into v_mission from flight_sessions where flight_session_id=p_flight and review_status='approved_for_processing';
 if v_mission is null then raise exception 'flight is not approved for processing';end if;
 insert into processing_jobs(mission_id,flight_session_id,job_type,job_status,input_summary,created_by)
 values(v_mission,p_flight,p_job_type,'queued',p_input,public.current_app_user_id()) returning processing_job_id into v_job;
 return v_job;
end$$;
revoke all on function public.create_assigned_flight(uuid,text,uuid,numeric),public.submit_flight_for_review(uuid),public.review_flight(uuid,text,text),public.create_processing_job_for_flight(uuid,text,jsonb) from public,anon;
grant execute on function public.create_assigned_flight(uuid,text,uuid,numeric),public.submit_flight_for_review(uuid),public.review_flight(uuid,text,text),public.create_processing_job_for_flight(uuid,text,jsonb) to authenticated;
