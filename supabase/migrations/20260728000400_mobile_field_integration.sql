-- Offline-capable mobile field integration.
-- Keeps the existing mission, flight, checklist, validation, and media entities
-- canonical while adding only the revision/idempotency and access contracts
-- required by the React Native field client.

create table if not exists public.flight_checklist_templates (
  template_id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  checklist_type text not null check (checklist_type in ('pre_flight', 'post_flight')),
  template_code text not null,
  name text not null,
  version integer not null default 1 check (version > 0),
  items jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_by uuid references public.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, template_code, version),
  check (jsonb_typeof(items) = 'array')
);

alter table public.flight_checklist_templates enable row level security;

drop trigger if exists flight_checklist_templates_updated_at on public.flight_checklist_templates;
create trigger flight_checklist_templates_updated_at
before update on public.flight_checklist_templates
for each row execute function public.set_updated_at();

alter table public.flight_checklists
  add column if not exists client_generated_id uuid,
  add column if not exists template_id uuid references public.flight_checklist_templates on delete set null,
  add column if not exists responses jsonb not null default '[]'::jsonb,
  add column if not exists revision integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists flight_checklists_client_generated_key
  on public.flight_checklists(client_generated_id)
  where client_generated_id is not null;
create index if not exists flight_checklists_updated_at_idx
  on public.flight_checklists(updated_at);

drop trigger if exists flight_checklists_updated_at on public.flight_checklists;
create trigger flight_checklists_updated_at
before update on public.flight_checklists
for each row execute function public.set_updated_at();

alter table public.media_assets
  add column if not exists client_generated_id uuid,
  add column if not exists uploaded_by uuid references public.users,
  add column if not exists file_size_bytes bigint,
  add column if not exists checksum_sha256 text,
  add column if not exists upload_status text not null default 'uploaded',
  add column if not exists processing_status text not null default 'ready_for_processing';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='media_assets_upload_status_check'
      and conrelid='public.media_assets'::regclass
  ) then
    alter table public.media_assets add constraint media_assets_upload_status_check
      check(upload_status in('uploaded','ready_for_processing','upload_failed'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname='media_assets_processing_status_check'
      and conrelid='public.media_assets'::regclass
  ) then
    alter table public.media_assets add constraint media_assets_processing_status_check
      check(processing_status in('ready_for_processing','processing','processed','processing_failed'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname='media_assets_file_size_check'
      and conrelid='public.media_assets'::regclass
  ) then
    alter table public.media_assets add constraint media_assets_file_size_check
      check(file_size_bytes is null or file_size_bytes >= 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname='media_assets_checksum_check'
      and conrelid='public.media_assets'::regclass
  ) then
    alter table public.media_assets add constraint media_assets_checksum_check
      check(checksum_sha256 is null or checksum_sha256 ~ '^[0-9a-f]{64}$');
  end if;
end
$$;

create unique index if not exists media_assets_client_generated_key
  on public.media_assets(client_generated_id)
  where client_generated_id is not null;
create index if not exists media_assets_uploaded_by_idx
  on public.media_assets(uploaded_by,created_at desc);

alter table public.ground_truth_tree_records
  add column if not exists client_generated_id uuid;

create unique index if not exists ground_truth_client_generated_key
  on public.ground_truth_tree_records(client_generated_id)
  where client_generated_id is not null;

-- Field media may include both images and video. Supabase's project-level
-- storage limit remains authoritative even though this bucket permits 5 GiB.
update storage.buckets
set file_size_limit=5368709120,
    allowed_mime_types=array[
      'image/jpeg','image/png','image/tiff','image/webp',
      'video/mp4','video/quicktime','video/webm'
    ]
where id='media-assets';

create or replace function public.mobile_media_path_is_authorized(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path=public,storage
as $$
declare
  v_parts text[];
  v_flight uuid;
begin
  if auth.uid() is null or public.current_app_user_id() is null then
    return false;
  end if;
  v_parts:=storage.foldername(p_name);
  if coalesce(array_length(v_parts,1),0)<5
     or v_parts[4]<>auth.uid()::text
     or v_parts[3] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    return false;
  end if;
  v_flight:=v_parts[3]::uuid;
  return public.has_permission('captured_data.upload_own')
    and public.owns_flight(v_flight);
exception when others then
  return false;
end
$$;

drop policy if exists operator_own_flights_update on public.flight_sessions;
create policy operator_own_flights_update
on public.flight_sessions for update to authenticated
using(
  public.has_permission('flight_sessions.update_own')
  and pilot_user_id=public.current_app_user_id()
  and public.is_assigned_to_mission(mission_id)
)
with check(
  public.has_permission('flight_sessions.update_own')
  and pilot_user_id=public.current_app_user_id()
  and public.is_assigned_to_mission(mission_id)
);

drop policy if exists mobile_checklist_templates_read on public.flight_checklist_templates;
create policy mobile_checklist_templates_read
on public.flight_checklist_templates for select to authenticated
using(
  organization_id=public.current_user_organization_id()
  and (
    public.has_permission('flight_checklists.manage_own')
    or public.has_permission('flight_reviews.read')
    or public.has_permission('flight_sessions.manage')
  )
);

drop policy if exists mobile_media_read on public.media_assets;
create policy mobile_media_read
on public.media_assets for select to authenticated
using(
  uploaded_by=public.current_app_user_id()
  or public.owns_flight(flight_session_id)
  or public.has_permission('dashboard.analytics.read')
);

drop policy if exists mobile_media_insert on public.media_assets;
create policy mobile_media_insert
on public.media_assets for insert to authenticated
with check(
  uploaded_by=public.current_app_user_id()
  and public.has_permission('captured_data.upload_own')
  and public.owns_flight(flight_session_id)
  and public.mobile_media_path_is_authorized(storage_path)
);

drop policy if exists mobile_media_update on public.media_assets;
create policy mobile_media_update
on public.media_assets for update to authenticated
using(
  uploaded_by=public.current_app_user_id()
  and public.has_permission('captured_data.upload_own')
  and public.owns_flight(flight_session_id)
)
with check(
  uploaded_by=public.current_app_user_id()
  and public.has_permission('captured_data.upload_own')
  and public.owns_flight(flight_session_id)
  and public.mobile_media_path_is_authorized(storage_path)
);

drop policy if exists storage_mobile_media_read on storage.objects;
create policy storage_mobile_media_read
on storage.objects for select to authenticated
using(
  bucket_id='media-assets'
  and (
    (storage.foldername(name))[4]=auth.uid()::text
    or public.has_permission('dashboard.analytics.read')
  )
);

drop policy if exists storage_mobile_media_insert on storage.objects;
create policy storage_mobile_media_insert
on storage.objects for insert to authenticated
with check(
  bucket_id='media-assets'
  and public.mobile_media_path_is_authorized(name)
);

drop policy if exists storage_mobile_media_update on storage.objects;
create policy storage_mobile_media_update
on storage.objects for update to authenticated
using(
  bucket_id='media-assets'
  and public.mobile_media_path_is_authorized(name)
)
with check(
  bucket_id='media-assets'
  and public.mobile_media_path_is_authorized(name)
);

insert into public.flight_checklist_templates(
  organization_id,checklist_type,template_code,name,version,items
)
select o.organization_id,t.checklist_type,t.template_code,t.name,1,t.items
from public.organizations o
cross join (
  values
  (
    'pre_flight',
    'standard-pre-flight',
    'Standard pre-flight readiness',
    '[
      {"key":"battery_ok","label":"Battery OK","required":true},
      {"key":"weather_ok","label":"Weather OK","required":true},
      {"key":"gps_ok","label":"GPS OK","required":true},
      {"key":"camera_ok","label":"Camera OK","required":true},
      {"key":"depth_sensor_ok","label":"LiDAR/depth sensor OK","required":true},
      {"key":"storage_ok","label":"Storage OK","required":true},
      {"key":"body_ok","label":"Propellers/body condition OK","required":true},
      {"key":"takeoff_safe","label":"Takeoff area safe","required":true},
      {"key":"route_verified","label":"Mission route verified","required":true},
      {"key":"rth_checked","label":"Emergency return-to-home checked","required":true}
    ]'::jsonb
  ),
  (
    'post_flight',
    'standard-post-flight',
    'Standard post-flight closeout',
    '[
      {"key":"battery_ok","label":"Battery condition recorded","required":true},
      {"key":"weather_ok","label":"Weather changes recorded","required":true},
      {"key":"gps_ok","label":"GPS log retained","required":true},
      {"key":"camera_ok","label":"Camera media retained","required":true},
      {"key":"depth_sensor_ok","label":"Depth/LiDAR media retained","required":false},
      {"key":"storage_ok","label":"Storage integrity verified","required":true},
      {"key":"body_ok","label":"Aircraft condition inspected","required":true},
      {"key":"takeoff_safe","label":"Landing area cleared","required":true},
      {"key":"route_verified","label":"Actual route reviewed","required":true},
      {"key":"rth_checked","label":"Incidents and RTH events recorded","required":true}
    ]'::jsonb
  )
) as t(checklist_type,template_code,name,items)
on conflict(organization_id,template_code,version) do update set
  name=excluded.name,
  items=excluded.items,
  is_active=true;

create or replace function public.get_mobile_assigned_mission_packages(
  p_mission_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,extensions
as $$
declare
  v_payload jsonb;
begin
  if auth.uid() is null or public.current_app_user_id() is null then
    raise exception 'authentication required' using errcode='42501';
  end if;

  with visible_missions as (
    select m.*
    from public.survey_missions m
    where m.organization_id=public.current_user_organization_id()
      and (p_mission_id is null or m.mission_id=p_mission_id)
      and (
        exists(
          select 1 from public.mission_team_members mt
          where mt.mission_id=m.mission_id
            and mt.user_id=public.current_app_user_id()
        )
        or exists(
          select 1 from public.flight_sessions f
          where f.mission_id=m.mission_id
            and f.pilot_user_id=public.current_app_user_id()
        )
      )
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'mission',jsonb_build_object(
        'mission_id',m.mission_id,'mission_code',m.mission_code,'title',m.title,
        'objective',m.objective,'status',m.status,'priority',m.priority,
        'planned_start',m.planned_start,'planned_end',m.planned_end,
        'actual_start',m.actual_start,'actual_end',m.actual_end,
        'coverage_target_ha',m.coverage_target_ha,
        'coverage_completed_ha',m.coverage_completed_ha,
        'notes',m.notes,'updated_at',m.updated_at
      ),
      'site',jsonb_build_object(
        'site_id',s.site_id,'site_code',s.site_code,'name',s.name,
        'description',s.description,'country',s.country,'province',s.province,
        'city_municipality',s.city_municipality,'barangay',s.barangay,
        'area_hectares',s.area_hectares,'access_notes',s.access_notes,
        'latitude',st_y(s.center_point),'longitude',st_x(s.center_point),
        'updated_at',s.updated_at
      ),
      'team',(
        select coalesce(jsonb_agg(jsonb_build_object(
          'user_id',u.user_id,'display_name',u.display_name,'email',u.email,
          'team_role',mt.team_role
        ) order by mt.team_role,u.display_name),'[]'::jsonb)
        from public.mission_team_members mt
        join public.users u using(user_id)
        where mt.mission_id=m.mission_id
      ),
      'drones',(
        select coalesce(jsonb_agg(jsonb_build_object(
          'drone_id',d.drone_id,'asset_code',d.asset_code,'name',d.name,
          'manufacturer',d.manufacturer,'model',d.model,'status',d.status
        ) order by d.asset_code),'[]'::jsonb)
        from public.mission_drone_assignments a
        join public.drones d using(drone_id)
        where a.mission_id=m.mission_id and a.unassigned_at is null
      ),
      'sensors',(
        select coalesce(jsonb_agg(jsonb_build_object(
          'sensor_id',d.sensor_id,'asset_code',d.asset_code,'name',d.name,
          'sensor_type',d.sensor_type,'status',d.status
        ) order by d.asset_code),'[]'::jsonb)
        from public.mission_sensor_assignments a
        join public.drone_sensors d using(sensor_id)
        where a.mission_id=m.mission_id and a.unassigned_at is null
      ),
      'batteries',(
        select coalesce(jsonb_agg(jsonb_build_object(
          'battery_id',b.battery_id,'asset_code',b.asset_code,
          'health_percent',b.health_percent,'cycle_count',b.cycle_count,
          'status',b.status
        ) order by b.asset_code),'[]'::jsonb)
        from public.mission_battery_assignments a
        join public.battery_packs b using(battery_id)
        where a.mission_id=m.mission_id and a.unassigned_at is null
      ),
      'flights',(
        select coalesce(jsonb_agg(jsonb_build_object(
          'flight_session_id',f.flight_session_id,'mission_id',f.mission_id,
          'sortie_code',f.sortie_code,'drone_id',f.drone_id,
          'drone_name',coalesce(d.asset_code||' '||d.name,d.asset_code,d.name),
          'pilot_user_id',f.pilot_user_id,
          'pilot_name',coalesce(p.display_name,p.email),
          'planned_altitude_m',f.planned_altitude_m,'planned_start',f.planned_start,
          'takeoff_latitude',case when f.takeoff_location is null then null else st_y(f.takeoff_location) end,
          'takeoff_longitude',case when f.takeoff_location is null then null else st_x(f.takeoff_location) end,
          'landing_latitude',case when f.landing_location is null then null else st_y(f.landing_location) end,
          'landing_longitude',case when f.landing_location is null then null else st_x(f.landing_location) end,
          'started_at',f.started_at,'ended_at',f.ended_at,
          'duration_minutes',f.duration_minutes,'status',f.status,
          'quality_status',f.quality_status,'review_status',f.review_status,
          'notes',f.notes,'updated_at',f.updated_at,
          'environment_logs',(
            select coalesce(jsonb_agg(to_jsonb(e) order by e.recorded_at desc),'[]'::jsonb)
            from public.flight_environment_logs e
            where e.flight_session_id=f.flight_session_id
          )
        ) order by coalesce(f.planned_start,f.created_at),f.sortie_code),'[]'::jsonb)
        from public.flight_sessions f
        left join public.drones d using(drone_id)
        left join public.users p on p.user_id=f.pilot_user_id
        where f.mission_id=m.mission_id
      ),
      'checklist_templates',(
        select coalesce(jsonb_agg(to_jsonb(t) order by t.checklist_type,t.version desc),'[]'::jsonb)
        from public.flight_checklist_templates t
        where t.organization_id=m.organization_id and t.is_active
      ),
      'checklists',(
        select coalesce(jsonb_agg(to_jsonb(c) order by c.updated_at desc),'[]'::jsonb)
        from public.flight_checklists c
        join public.flight_sessions f using(flight_session_id)
        where f.mission_id=m.mission_id
          and (c.checked_by=public.current_app_user_id()
            or f.pilot_user_id=public.current_app_user_id())
      ),
      'validation_sessions',(
        select coalesce(jsonb_agg(jsonb_build_object(
          'validation_session_id',v.validation_session_id,
          'mission_id',v.mission_id,'flight_session_id',v.flight_session_id,
          'plot_id',v.plot_id,'plot_code',p.plot_code,'session_name',v.session_name,
          'status',v.status,'validation_method',v.validation_method,
          'validation_date',v.validation_date,'assigned_to',v.assigned_to,
          'updated_at',v.updated_at
        ) order by v.validation_date desc nulls last,v.created_at desc),'[]'::jsonb)
        from public.validation_sessions v
        left join public.monitoring_plots p using(plot_id)
        where v.mission_id=m.mission_id
          and (
            v.assigned_to=public.current_app_user_id()
            or v.created_by=public.current_app_user_id()
          )
      ),
      'species',(
        select coalesce(jsonb_agg(jsonb_build_object(
          'species_id',sp.species_id,'scientific_name',sp.scientific_name,
          'common_name',sp.common_name,'local_name',sp.local_name
        ) order by sp.scientific_name),'[]'::jsonb)
        from public.mangrove_species sp where sp.is_active
      ),
      'server_updated_at',greatest(m.updated_at,s.updated_at),
      'mission_revision',extract(epoch from greatest(m.updated_at,s.updated_at))::bigint
    )
    order by m.planned_start desc
  ),'[]'::jsonb)
  into v_payload
  from visible_missions m
  join public.survey_sites s using(site_id);

  return v_payload;
end
$$;

create or replace function public.upsert_mobile_flight_checklist(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_client_id uuid:=(p_payload->>'client_generated_id')::uuid;
  v_flight uuid:=(p_payload->>'flight_session_id')::uuid;
  v_type text:=p_payload->>'checklist_type';
  v_base timestamptz:=nullif(p_payload->>'base_server_updated_at','')::timestamptz;
  v_existing public.flight_checklists;
  v_saved public.flight_checklists;
begin
  if not public.has_permission('flight_checklists.manage_own')
     or not public.owns_flight(v_flight) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if v_type not in('pre_flight','post_flight') then
    raise exception 'invalid checklist type' using errcode='22023';
  end if;

  select * into v_existing
  from public.flight_checklists
  where client_generated_id=v_client_id
     or (flight_session_id=v_flight and checklist_type=v_type)
  order by (client_generated_id=v_client_id) desc
  limit 1
  for update;

  if found and v_base is not null and v_existing.updated_at>v_base
     and v_existing.client_generated_id is distinct from v_client_id then
    return jsonb_build_object(
      'status','conflict',
      'message','The server checklist changed after this offline draft was downloaded.',
      'server_record',to_jsonb(v_existing)
    );
  end if;

  if found then
    update public.flight_checklists set
      client_generated_id=coalesce(client_generated_id,v_client_id),
      template_id=nullif(p_payload->>'template_id','')::uuid,
      battery_ok=coalesce((p_payload->>'battery_ok')::boolean,false),
      weather_ok=coalesce((p_payload->>'weather_ok')::boolean,false),
      gps_ok=coalesce((p_payload->>'gps_ok')::boolean,false),
      camera_ok=coalesce((p_payload->>'camera_ok')::boolean,false),
      depth_sensor_ok=coalesce((p_payload->>'depth_sensor_ok')::boolean,false),
      storage_ok=coalesce((p_payload->>'storage_ok')::boolean,false),
      overall_status=p_payload->>'overall_status',
      remarks=p_payload->>'remarks',
      responses=coalesce(p_payload->'responses','[]'::jsonb),
      revision=revision+1,
      checked_by=public.current_app_user_id()
    where checklist_id=v_existing.checklist_id
    returning * into v_saved;
  else
    insert into public.flight_checklists(
      client_generated_id,flight_session_id,template_id,checklist_type,
      battery_ok,weather_ok,gps_ok,camera_ok,depth_sensor_ok,storage_ok,
      overall_status,remarks,responses,checked_by
    ) values(
      v_client_id,v_flight,nullif(p_payload->>'template_id','')::uuid,v_type,
      coalesce((p_payload->>'battery_ok')::boolean,false),
      coalesce((p_payload->>'weather_ok')::boolean,false),
      coalesce((p_payload->>'gps_ok')::boolean,false),
      coalesce((p_payload->>'camera_ok')::boolean,false),
      coalesce((p_payload->>'depth_sensor_ok')::boolean,false),
      coalesce((p_payload->>'storage_ok')::boolean,false),
      p_payload->>'overall_status',p_payload->>'remarks',
      coalesce(p_payload->'responses','[]'::jsonb),public.current_app_user_id()
    ) returning * into v_saved;
  end if;
  return jsonb_build_object('status','synced','record',to_jsonb(v_saved));
end
$$;

create or replace function public.register_mobile_media_asset(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public,storage
as $$
declare
  v_client_id uuid:=(p_payload->>'client_generated_id')::uuid;
  v_flight uuid:=(p_payload->>'flight_session_id')::uuid;
  v_path text:=p_payload->>'storage_path';
  v_saved public.media_assets;
begin
  if not public.has_permission('captured_data.upload_own')
     or not public.owns_flight(v_flight)
     or not public.mobile_media_path_is_authorized(v_path) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if not exists(
    select 1 from storage.objects
    where bucket_id='media-assets' and name=v_path
  ) then
    raise exception 'uploaded storage object was not found' using errcode='22023';
  end if;

  insert into public.media_assets(
    client_generated_id,flight_session_id,sensor_id,file_name,storage_path,
    file_type,mime_type,captured_at,altitude_m,quality_status,metadata,
    uploaded_by,file_size_bytes,checksum_sha256,upload_status,processing_status
  ) values(
    v_client_id,v_flight,nullif(p_payload->>'sensor_id','')::uuid,
    p_payload->>'file_name',v_path,p_payload->>'file_type',p_payload->>'mime_type',
    coalesce(nullif(p_payload->>'captured_at','')::timestamptz,now()),
    nullif(p_payload->>'altitude_m','')::numeric,
    coalesce(nullif(p_payload->>'quality_status',''),'pending'),
    coalesce(p_payload->'metadata','{}'::jsonb),public.current_app_user_id(),
    nullif(p_payload->>'file_size_bytes','')::bigint,
    nullif(lower(p_payload->>'checksum_sha256'),''),
    'uploaded','ready_for_processing'
  )
  on conflict(client_generated_id) where client_generated_id is not null
  do update set
    storage_path=excluded.storage_path,
    file_name=excluded.file_name,
    mime_type=excluded.mime_type,
    file_size_bytes=excluded.file_size_bytes,
    checksum_sha256=excluded.checksum_sha256,
    metadata=excluded.metadata,
    upload_status='uploaded',
    processing_status='ready_for_processing'
  returning * into v_saved;

  return jsonb_build_object('status','synced','record',to_jsonb(v_saved));
end
$$;

create or replace function public.upsert_mobile_ground_truth_record(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public,extensions
as $$
declare
  v_client_id uuid:=(p_payload->>'client_generated_id')::uuid;
  v_session uuid:=(p_payload->>'validation_session_id')::uuid;
  v_mission uuid;
  v_assigned uuid;
  v_base timestamptz:=nullif(p_payload->>'base_server_updated_at','')::timestamptz;
  v_existing public.ground_truth_tree_records;
  v_saved public.ground_truth_tree_records;
  v_location geometry;
begin
  select mission_id,assigned_to into v_mission,v_assigned
  from public.validation_sessions where validation_session_id=v_session;
  if v_mission is null
     or not public.has_permission('ground_truth_records.manage')
     or not public.can_view_mission(v_mission)
     or (v_assigned is not null and v_assigned<>public.current_app_user_id()
       and not public.has_role('researcher')) then
    raise exception 'forbidden' using errcode='42501';
  end if;

  v_location:=st_setsrid(st_makepoint(
    (p_payload->>'longitude')::double precision,
    (p_payload->>'latitude')::double precision
  ),4326);

  select * into v_existing from public.ground_truth_tree_records
  where client_generated_id=v_client_id
  for update;
  if found and v_base is not null and v_existing.updated_at>v_base then
    return jsonb_build_object(
      'status','conflict',
      'message','The server field record changed after this offline draft was downloaded.',
      'server_record',to_jsonb(v_existing)
    );
  end if;

  if found then
    update public.ground_truth_tree_records set
      species_id=nullif(p_payload->>'species_id','')::uuid,
      ground_location=v_location,
      height_m=nullif(p_payload->>'height_m','')::numeric,
      estimated_age_years=nullif(p_payload->>'estimated_age_years','')::numeric,
      health_status=p_payload->>'health_status',
      photo_path=p_payload->>'photo_path',
      age_notes=p_payload->>'age_notes',
      notes=p_payload->>'notes'
    where ground_truth_id=v_existing.ground_truth_id
    returning * into v_saved;
  else
    insert into public.ground_truth_tree_records(
      client_generated_id,validation_session_id,field_code,species_id,
      ground_location,height_m,estimated_age_years,health_status,photo_path,
      age_notes,notes,recorded_by,recorded_at,is_tree
    ) values(
      v_client_id,v_session,p_payload->>'field_code',
      nullif(p_payload->>'species_id','')::uuid,v_location,
      nullif(p_payload->>'height_m','')::numeric,
      nullif(p_payload->>'estimated_age_years','')::numeric,
      p_payload->>'health_status',p_payload->>'photo_path',
      p_payload->>'age_notes',p_payload->>'notes',
      public.current_app_user_id(),
      coalesce(nullif(p_payload->>'recorded_at','')::timestamptz,now()),true
    ) returning * into v_saved;
  end if;

  update public.validation_sessions set status='in_progress'
  where validation_session_id=v_session and status='planned';
  return jsonb_build_object('status','synced','record',to_jsonb(v_saved));
end
$$;

revoke all on function public.mobile_media_path_is_authorized(text) from public,anon;
revoke all on function public.get_mobile_assigned_mission_packages(uuid) from public,anon;
revoke all on function public.upsert_mobile_flight_checklist(jsonb) from public,anon;
revoke all on function public.register_mobile_media_asset(jsonb) from public,anon;
revoke all on function public.upsert_mobile_ground_truth_record(jsonb) from public,anon;

grant execute on function public.mobile_media_path_is_authorized(text) to authenticated;
grant execute on function public.get_mobile_assigned_mission_packages(uuid) to authenticated;
grant execute on function public.upsert_mobile_flight_checklist(jsonb) to authenticated;
grant execute on function public.register_mobile_media_asset(jsonb) to authenticated;
grant execute on function public.upsert_mobile_ground_truth_record(jsonb) to authenticated;

create index if not exists mission_team_members_user_mission_idx
  on public.mission_team_members(user_id,mission_id);
create index if not exists flight_sessions_pilot_mission_idx
  on public.flight_sessions(pilot_user_id,mission_id);
create index if not exists validation_sessions_assignee_mission_idx
  on public.validation_sessions(assigned_to,mission_id);

