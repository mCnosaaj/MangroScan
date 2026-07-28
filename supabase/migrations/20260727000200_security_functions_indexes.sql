-- RBAC helpers, PostGIS RPCs, immutable auditing, storage, and indexes.
-- Rollback: drop policies first, then functions/triggers/indexes created here.
create or replace function public.handle_new_auth_user() returns trigger language plpgsql security definer
set search_path=public,auth as $$ declare v_org uuid; begin
  select organization_id into v_org from public.organizations order by created_at limit 1;
  insert into public.users(user_id,organization_id,email,display_name)
  values(new.id,v_org,new.email,coalesce(new.raw_user_meta_data->>'name',split_part(new.email,'@',1)))
  on conflict(user_id) do nothing; return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();

create or replace function public.current_app_user_id() returns uuid language sql stable security definer
set search_path=public as $$ select user_id from public.users where user_id=auth.uid() and status='active' and deleted_at is null $$;
create or replace function public.current_user_organization_id() returns uuid language sql stable security definer
set search_path=public as $$ select organization_id from public.users where user_id=public.current_app_user_id() $$;
create or replace function public.has_role(p_role text) returns boolean language sql stable security definer
set search_path=public as $$ select exists(select 1 from public.user_roles ur join public.roles r using(role_id)
where ur.user_id=public.current_app_user_id() and r.code=p_role) $$;
create or replace function public.has_permission(p_code text) returns boolean language sql stable security definer
set search_path=public as $$ select exists(select 1 from public.user_roles ur join public.role_permissions rp using(role_id)
join public.permissions p using(permission_id) where ur.user_id=public.current_app_user_id() and p.code=p_code) $$;
create or replace function public.get_current_authorization()
returns table(user_id uuid,name text,email text,organization text,status text,role_code text,permissions text[])
language sql stable security definer set search_path=public as $$
select u.user_id,u.display_name,u.email,coalesce(o.name,''),u.status,r.code,
coalesce(array_agg(p.code order by p.code) filter(where p.code is not null),'{}')
from public.users u left join public.organizations o using(organization_id)
left join public.user_roles ur using(user_id) left join public.roles r using(role_id)
left join public.role_permissions rp using(role_id) left join public.permissions p using(permission_id)
where u.user_id=auth.uid() group by u.user_id,u.display_name,u.email,o.name,u.status,r.code $$;
grant execute on function public.get_current_authorization() to authenticated;

create or replace function public.list_users_with_roles()
returns table(user_id uuid,name text,email text,organization text,status text,role_code text,last_login_at timestamptz)
language sql stable security definer set search_path=public as $$
select u.user_id,u.display_name,u.email,coalesce(o.name,''),u.status,r.code,u.last_login_at
from public.users u left join public.organizations o using(organization_id)
left join public.user_roles ur using(user_id) left join public.roles r using(role_id)
where public.has_permission('users.read') order by u.display_name $$;
create or replace function public.assign_user_role(p_user_id uuid,p_role_code text) returns void
language plpgsql security definer set search_path=public as $$ declare v_role uuid; begin
 if not public.has_permission('users.manage') then raise exception 'forbidden' using errcode='42501'; end if;
 select role_id into v_role from public.roles where code=p_role_code;
 if v_role is null then raise exception 'invalid canonical role'; end if;
 insert into public.user_roles(user_id,role_id,assigned_by) values(p_user_id,v_role,auth.uid())
 on conflict(user_id) do update set role_id=excluded.role_id,assigned_by=auth.uid(),assigned_at=now();
end $$;
grant execute on function public.list_users_with_roles() to authenticated;
grant execute on function public.assign_user_role(uuid,text) to authenticated;

create table public.audit_logs (
  audit_id bigint generated always as identity primary key, actor_user_id uuid, action text not null,
  table_name text not null, record_id text, old_values jsonb, new_values jsonb, occurred_at timestamptz not null default now()
);
create or replace function public.audit_row_change() returns trigger language plpgsql security definer set search_path=public as $$
declare old_row jsonb; new_row jsonb; rid text; begin
 old_row=case when tg_op in('UPDATE','DELETE') then to_jsonb(old) end;
 new_row=case when tg_op in('INSERT','UPDATE') then to_jsonb(new) end;
 rid=coalesce(new_row->>tg_argv[0],old_row->>tg_argv[0]);
 insert into public.audit_logs(actor_user_id,action,table_name,record_id,old_values,new_values)
 values(auth.uid(),lower(tg_op),tg_table_name,rid,old_row,new_row);
 return case when tg_op='DELETE' then old else new end;
end $$;
do $$ declare item text[]; begin foreach item slice 1 in array array[
 array['users','user_id'],array['user_roles','user_id'],array['role_permissions','role_id'],
 array['drones','drone_id'],array['drone_sensors','sensor_id'],array['sensor_calibrations','calibration_id'],
 array['ai_models','model_id'],array['ai_model_versions','version_id'],array['survey_sites','site_id'],
 array['site_boundaries','boundary_id'],array['monitoring_plots','plot_id'],array['survey_missions','mission_id'],
 array['mission_team_members','mission_id'],array['mission_drone_assignments','assignment_id'],
 array['mission_sensor_assignments','assignment_id'],array['mission_battery_assignments','assignment_id'],
 array['flight_sessions','flight_session_id'],array['flight_waypoints','waypoint_id'],
 array['confidence_review_flags','flag_id'],array['validation_sessions','validation_session_id'],
 array['ground_truth_tree_records','ground_truth_id'],array['validation_matches','validation_match_id'],
 array['accuracy_metrics','metric_id'],array['mangrove_species','species_id'],
 array['species_growth_models','growth_model_id'],array['reports','report_id'],
 array['exported_files','export_id'],array['public_map_shares','share_id']
] loop execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_row_change(%L)',item[1],item[1],item[2]); end loop; end $$;

create index survey_sites_center_gix on public.survey_sites using gist(center_point);
create index site_boundaries_geom_gix on public.site_boundaries using gist(boundary_geom);
create index monitoring_plots_geom_gix on public.monitoring_plots using gist(plot_geom);
create index flight_takeoff_gix on public.flight_sessions using gist(takeoff_location);
create index flight_landing_gix on public.flight_sessions using gist(landing_location);
create index flight_waypoints_geom_gix on public.flight_waypoints using gist(waypoint_location);
create index tree_location_gix on public.tree_observations using gist(tree_location);
create index tree_crown_gix on public.tree_observations using gist(crown_polygon);
create index ground_truth_location_gix on public.ground_truth_tree_records using gist(ground_location);

create or replace function public.site_boundary_area_hectares(p_boundary_id uuid) returns numeric language sql stable
security invoker set search_path=public as $$ select st_area(boundary_geom::geography)/10000.0 from public.site_boundaries where boundary_id=p_boundary_id $$;
create or replace function public.get_flight_route_geojson(p_flight_session_id uuid) returns jsonb language sql stable
security invoker set search_path=public as $$ select jsonb_build_object('type','FeatureCollection','features',coalesce(jsonb_agg(
jsonb_build_object('type','Feature','geometry',st_asgeojson(waypoint_location)::jsonb,'properties',jsonb_build_object('sequence_no',sequence_no))
order by sequence_no),'[]')) from public.flight_waypoints where flight_session_id=p_flight_session_id $$;
create or replace function public.find_tree_observations_near_point(p_longitude double precision,p_latitude double precision,p_radius_meters double precision,p_mission_id uuid default null)
returns setof public.tree_observations language sql stable security invoker set search_path=public as $$
select t.* from public.tree_observations t where (p_mission_id is null or t.mission_id=p_mission_id)
and p_longitude between -180 and 180 and p_latitude between -90 and 90 and p_radius_meters>0
and st_dwithin(t.tree_location::geography,st_setsrid(st_makepoint(p_longitude,p_latitude),4326)::geography,p_radius_meters) $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('media-assets','media-assets',false,52428800,array['image/jpeg','image/png','image/tiff']),
('validation-photos','validation-photos',false,26214400,array['image/jpeg','image/png']),
('report-exports','report-exports',false,104857600,array['application/pdf','text/csv','application/geo+json','application/vnd.google-earth.kml+xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
('ai-model-artifacts','ai-model-artifacts',false,1073741824,array['application/octet-stream','application/zip'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
