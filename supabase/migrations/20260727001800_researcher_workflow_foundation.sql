-- Researcher survey-planning and journey-based mission creation foundation.
-- All browser mutations enter through permission-checked, organization-scoped RPCs.

alter table public.survey_missions
  add column if not exists priority text not null default 'medium',
  add column if not exists notes text not null default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'survey_missions_priority_check'
  ) then
    alter table public.survey_missions
      add constraint survey_missions_priority_check
      check (priority in ('low', 'medium', 'high', 'urgent'));
  end if;
end $$;

alter table public.flight_sessions
  add column if not exists planned_start timestamptz,
  add column if not exists planned_route geometry(LineString, 4326),
  add column if not exists coverage_geom geometry(Polygon, 4326);

create table if not exists public.mission_coverage_areas (
  mission_coverage_id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.survey_missions on delete cascade,
  flight_session_id uuid references public.flight_sessions on delete set null,
  coverage_type text not null
    check (coverage_type in ('planned', 'actual', 'uncovered', 'recapture', 'excluded')),
  coverage_geom geometry(Polygon, 4326) not null,
  area_hectares numeric(12, 4) generated always as
    (st_area(coverage_geom::geography) / 10000.0) stored,
  source text not null default 'manual',
  created_by uuid not null references public.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (st_isvalid(coverage_geom))
);

create table if not exists public.mission_plot_assignments (
  mission_id uuid not null references public.survey_missions on delete cascade,
  plot_id uuid not null references public.monitoring_plots on delete restrict,
  assigned_by uuid not null references public.users,
  assigned_at timestamptz not null default now(),
  primary key (mission_id, plot_id)
);

create index if not exists mission_coverage_mission_type_idx
  on public.mission_coverage_areas(mission_id, coverage_type, created_at);
create index if not exists mission_coverage_flight_idx
  on public.mission_coverage_areas(flight_session_id) where flight_session_id is not null;
create index if not exists mission_coverage_geom_gix
  on public.mission_coverage_areas using gist(coverage_geom);
create index if not exists mission_plot_assignments_plot_idx
  on public.mission_plot_assignments(plot_id, mission_id);
create index if not exists flight_sessions_planned_start_idx
  on public.flight_sessions(mission_id, planned_start);
create index if not exists flight_sessions_planned_route_gix
  on public.flight_sessions using gist(planned_route);
create index if not exists flight_sessions_coverage_geom_gix
  on public.flight_sessions using gist(coverage_geom);

alter table public.mission_coverage_areas enable row level security;
alter table public.mission_plot_assignments enable row level security;
revoke all on public.mission_coverage_areas from anon;
revoke all on public.mission_plot_assignments from anon;
grant select, insert, update, delete on public.mission_coverage_areas to authenticated;
grant select, insert, update, delete on public.mission_plot_assignments to authenticated;

drop policy if exists boundaries_read on public.site_boundaries;
drop policy if exists boundaries_manage on public.site_boundaries;
create policy boundaries_read on public.site_boundaries for select to authenticated
using (
  exists (
    select 1 from public.survey_sites s
    where s.site_id = site_boundaries.site_id
      and s.organization_id = public.current_user_organization_id()
  )
  and (
    public.has_permission('site_boundaries.read')
    or public.has_permission('dashboard.analytics.read')
  )
);
create policy boundaries_manage on public.site_boundaries for all to authenticated
using (
  public.has_permission('site_boundaries.manage')
  and exists (
    select 1 from public.survey_sites s
    where s.site_id = site_boundaries.site_id
      and s.organization_id = public.current_user_organization_id()
  )
)
with check (
  public.has_permission('site_boundaries.manage')
  and exists (
    select 1 from public.survey_sites s
    where s.site_id = site_boundaries.site_id
      and s.organization_id = public.current_user_organization_id()
  )
);

drop policy if exists plots_read on public.monitoring_plots;
drop policy if exists plots_manage on public.monitoring_plots;
create policy plots_read on public.monitoring_plots for select to authenticated
using (
  exists (
    select 1 from public.survey_sites s
    where s.site_id = monitoring_plots.site_id
      and s.organization_id = public.current_user_organization_id()
  )
  and (
    public.has_permission('monitoring_plots.read')
    or public.has_permission('validation_sessions.read')
    or public.has_permission('dashboard.analytics.read')
  )
);
create policy plots_manage on public.monitoring_plots for all to authenticated
using (
  public.has_permission('monitoring_plots.manage')
  and exists (
    select 1 from public.survey_sites s
    where s.site_id = monitoring_plots.site_id
      and s.organization_id = public.current_user_organization_id()
  )
)
with check (
  public.has_permission('monitoring_plots.manage')
  and exists (
    select 1 from public.survey_sites s
    where s.site_id = monitoring_plots.site_id
      and s.organization_id = public.current_user_organization_id()
  )
);

drop policy if exists mission_team_manage on public.mission_team_members;
create policy mission_team_manage on public.mission_team_members for all to authenticated
using (
  public.has_permission('mission_team.manage')
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id = mission_team_members.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
)
with check (
  public.has_permission('mission_team.manage')
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id = mission_team_members.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
);

drop policy if exists mission_drones_manage on public.mission_drone_assignments;
create policy mission_drones_manage on public.mission_drone_assignments for all to authenticated
using (
  public.has_permission('mission_resources.manage')
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id = mission_drone_assignments.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
)
with check (
  public.has_permission('mission_resources.manage')
  and exists (
    select 1 from public.survey_missions m
    join public.drones d on d.drone_id = mission_drone_assignments.drone_id
    where m.mission_id = mission_drone_assignments.mission_id
      and m.organization_id = public.current_user_organization_id()
      and d.organization_id = m.organization_id
  )
);

drop policy if exists mission_sensors_manage on public.mission_sensor_assignments;
create policy mission_sensors_manage on public.mission_sensor_assignments for all to authenticated
using (
  public.has_permission('mission_resources.manage')
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id = mission_sensor_assignments.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
)
with check (
  public.has_permission('mission_resources.manage')
  and exists (
    select 1 from public.survey_missions m
    join public.drone_sensors s on s.sensor_id = mission_sensor_assignments.sensor_id
    where m.mission_id = mission_sensor_assignments.mission_id
      and m.organization_id = public.current_user_organization_id()
      and s.organization_id = m.organization_id
  )
);

drop policy if exists mission_batteries_manage on public.mission_battery_assignments;
create policy mission_batteries_manage on public.mission_battery_assignments for all to authenticated
using (
  public.has_permission('mission_resources.manage')
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id = mission_battery_assignments.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
)
with check (
  public.has_permission('mission_resources.manage')
  and exists (
    select 1 from public.survey_missions m
    join public.battery_packs b on b.battery_id = mission_battery_assignments.battery_id
    where m.mission_id = mission_battery_assignments.mission_id
      and m.organization_id = public.current_user_organization_id()
      and b.organization_id = m.organization_id
  )
);

drop policy if exists flights_manage on public.flight_sessions;
create policy flights_manage on public.flight_sessions for all to authenticated
using (
  public.has_permission('flight_sessions.manage')
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id = flight_sessions.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
)
with check (
  public.has_permission('flight_sessions.manage')
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id = flight_sessions.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
);

drop policy if exists waypoints_manage on public.flight_waypoints;
create policy waypoints_manage on public.flight_waypoints for all to authenticated
using (
  public.has_permission('flight_waypoints.manage')
  and exists (
    select 1
    from public.flight_sessions f
    join public.survey_missions m using (mission_id)
    where f.flight_session_id = flight_waypoints.flight_session_id
      and m.organization_id = public.current_user_organization_id()
  )
)
with check (
  public.has_permission('flight_waypoints.manage')
  and exists (
    select 1
    from public.flight_sessions f
    join public.survey_missions m using (mission_id)
    where f.flight_session_id = flight_waypoints.flight_session_id
      and m.organization_id = public.current_user_organization_id()
  )
);

create policy mission_coverage_read on public.mission_coverage_areas for select to authenticated
using (
  exists (
    select 1 from public.survey_missions m
    where m.mission_id = mission_coverage_areas.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
  and (
    public.has_permission('missions.read')
    or public.has_permission('dashboard.analytics.read')
    or public.has_permission('validation_sessions.read')
  )
);
create policy mission_coverage_manage on public.mission_coverage_areas for all to authenticated
using (
  public.has_permission('missions.plan')
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id = mission_coverage_areas.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
)
with check (
  public.has_permission('missions.plan')
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id = mission_coverage_areas.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
);

create policy mission_plots_read on public.mission_plot_assignments for select to authenticated
using (
  exists (
    select 1 from public.survey_missions m
    where m.mission_id = mission_plot_assignments.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
  and (
    public.has_permission('missions.read')
    or public.has_permission('validation_sessions.read')
  )
);
create policy mission_plots_manage on public.mission_plot_assignments for all to authenticated
using (
  public.has_permission('missions.plan')
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id = mission_plot_assignments.mission_id
      and m.organization_id = public.current_user_organization_id()
  )
)
with check (
  public.has_permission('missions.plan')
  and exists (
    select 1
    from public.survey_missions m
    join public.monitoring_plots p on p.plot_id = mission_plot_assignments.plot_id
    join public.survey_sites s on s.site_id = p.site_id
    where m.mission_id = mission_plot_assignments.mission_id
      and m.organization_id = public.current_user_organization_id()
      and s.organization_id = m.organization_id
      and p.site_id = m.site_id
  )
);

drop trigger if exists mission_coverage_areas_audit on public.mission_coverage_areas;
create trigger mission_coverage_areas_audit
after insert or update or delete on public.mission_coverage_areas
for each row execute function public.audit_row_change('mission_coverage_id');

drop trigger if exists mission_plot_assignments_audit on public.mission_plot_assignments;
create trigger mission_plot_assignments_audit
after insert or update or delete on public.mission_plot_assignments
for each row execute function public.audit_row_change('mission_id');

create or replace function public.assert_researcher_workflow_permission(p_permission text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if public.current_user_organization_id() is null then
    raise exception 'organization membership required' using errcode = '42501';
  end if;
  if not public.has_permission(p_permission) then
    raise exception 'missing % permission', p_permission using errcode = '42501';
  end if;
end
$$;

create or replace function public.researcher_polygon(p_geojson jsonb)
returns geometry
language plpgsql
immutable
set search_path = public, extensions
as $$
declare
  v_geom geometry;
begin
  if p_geojson is null then
    raise exception 'polygon geometry is required';
  end if;
  v_geom := st_setsrid(st_geomfromgeojson(p_geojson::text), 4326);
  if geometrytype(v_geom) <> 'POLYGON' or not st_isvalid(v_geom) then
    raise exception 'a valid GeoJSON Polygon in SRID 4326 is required';
  end if;
  return v_geom;
end
$$;

create or replace function public.create_researcher_survey_site(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_site public.survey_sites;
  v_org uuid;
  v_center geometry;
begin
  perform public.assert_researcher_workflow_permission('survey_sites.manage');
  v_org := public.current_user_organization_id();
  if nullif(trim(p_payload->>'site_code'), '') is null
     or nullif(trim(p_payload->>'name'), '') is null then
    raise exception 'site code and name are required';
  end if;
  v_center := st_setsrid(
    st_makepoint(
      (p_payload->>'longitude')::numeric,
      (p_payload->>'latitude')::numeric
    ),
    4326
  );
  insert into public.survey_sites(
    organization_id, site_code, name, description, center_point, country,
    province, city_municipality, barangay, area_hectares, environment_type,
    access_notes, geometry_source, status, created_by
  )
  values (
    v_org, trim(p_payload->>'site_code'), trim(p_payload->>'name'),
    coalesce(p_payload->>'description', ''), v_center,
    coalesce(nullif(trim(p_payload->>'country'), ''), 'Philippines'),
    nullif(trim(p_payload->>'province'), ''),
    nullif(trim(p_payload->>'city_municipality'), ''),
    nullif(trim(p_payload->>'barangay'), ''),
    nullif(p_payload->>'area_hectares', '')::numeric,
    nullif(trim(p_payload->>'environment_type'), ''),
    coalesce(p_payload->>'access_notes', ''), 'researcher_map',
    coalesce(nullif(p_payload->>'status', ''), 'active'), auth.uid()
  )
  returning * into v_site;
  return jsonb_build_object(
    'site_id', v_site.site_id,
    'site_code', v_site.site_code,
    'name', v_site.name
  );
end
$$;

create or replace function public.create_researcher_site_boundary(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_boundary public.site_boundaries;
  v_geom geometry;
begin
  perform public.assert_researcher_workflow_permission('site_boundaries.manage');
  if not exists (
    select 1 from public.survey_sites s
    where s.site_id = (p_payload->>'site_id')::uuid
      and s.organization_id = public.current_user_organization_id()
  ) then
    raise exception 'survey site unavailable' using errcode = '42501';
  end if;
  v_geom := public.researcher_polygon(p_payload->'geometry');
  insert into public.site_boundaries(
    site_id, boundary_type, name, boundary_geom, source, notes, created_by
  )
  values (
    (p_payload->>'site_id')::uuid,
    coalesce(nullif(p_payload->>'boundary_type', ''), 'main'),
    coalesce(nullif(trim(p_payload->>'name'), ''), 'Main survey boundary'),
    v_geom, coalesce(nullif(p_payload->>'source', ''), 'researcher_map'),
    p_payload->>'notes', auth.uid()
  )
  returning * into v_boundary;
  if v_boundary.boundary_type = 'main' then
    update public.survey_sites
    set area_hectares = round((st_area(v_geom::geography) / 10000.0)::numeric, 4),
        updated_at = now()
    where site_id = v_boundary.site_id;
  end if;
  return jsonb_build_object(
    'boundary_id', v_boundary.boundary_id,
    'site_id', v_boundary.site_id,
    'area_hectares', round((st_area(v_geom::geography) / 10000.0)::numeric, 4)
  );
end
$$;

create or replace function public.create_researcher_monitoring_plot(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_plot public.monitoring_plots;
  v_geom geometry;
begin
  perform public.assert_researcher_workflow_permission('monitoring_plots.manage');
  if not exists (
    select 1 from public.survey_sites s
    where s.site_id = (p_payload->>'site_id')::uuid
      and s.organization_id = public.current_user_organization_id()
  ) then
    raise exception 'survey site unavailable' using errcode = '42501';
  end if;
  v_geom := public.researcher_polygon(p_payload->'geometry');
  insert into public.monitoring_plots(
    site_id, plot_code, name, plot_geom, area_square_meters, description, created_by
  )
  values (
    (p_payload->>'site_id')::uuid,
    trim(p_payload->>'plot_code'),
    coalesce(nullif(trim(p_payload->>'name'), ''), trim(p_payload->>'plot_code')),
    v_geom, round(st_area(v_geom::geography)::numeric, 2),
    coalesce(p_payload->>'description', ''), auth.uid()
  )
  returning * into v_plot;
  return jsonb_build_object(
    'plot_id', v_plot.plot_id,
    'site_id', v_plot.site_id,
    'area_square_meters', v_plot.area_square_meters
  );
end
$$;

create or replace function public.get_researcher_mission_planning_options(p_site_id uuid default null)
returns jsonb
language plpgsql
security definer
volatile
set search_path = public, extensions
as $$
declare
  v_org uuid;
begin
  perform public.assert_researcher_workflow_permission('missions.plan');
  v_org := public.current_user_organization_id();
  if p_site_id is not null and not exists (
    select 1 from public.survey_sites
    where site_id = p_site_id and organization_id = v_org
  ) then
    raise exception 'survey site unavailable' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'sites', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'site_id', s.site_id, 'site_code', s.site_code, 'name', s.name,
        'area_hectares', s.area_hectares, 'location',
          concat_ws(', ', s.barangay, s.city_municipality, s.province),
        'access_notes', s.access_notes,
        'center', st_asgeojson(s.center_point)::jsonb,
        'boundaries', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'boundary_id', b.boundary_id, 'name', b.name, 'boundary_type', b.boundary_type,
            'geometry', st_asgeojson(b.boundary_geom)::jsonb
          ) order by b.created_at), '[]'::jsonb)
          from public.site_boundaries b where b.site_id = s.site_id
        ),
        'plots', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'plot_id', p.plot_id, 'plot_code', p.plot_code, 'name', p.name,
            'area_square_meters', p.area_square_meters,
            'geometry', st_asgeojson(p.plot_geom)::jsonb
          ) order by p.plot_code), '[]'::jsonb)
          from public.monitoring_plots p where p.site_id = s.site_id
        ),
        'latest_mission', (
          select jsonb_build_object(
            'mission_id', m.mission_id, 'mission_code', m.mission_code,
            'title', m.title, 'planned_start', m.planned_start, 'status', m.status
          )
          from public.survey_missions m
          where m.site_id = s.site_id
          order by m.planned_start desc limit 1
        )
      ) order by s.name), '[]'::jsonb)
      from public.survey_sites s
      where s.organization_id = v_org and s.deleted_at is null and s.status = 'active'
        and (p_site_id is null or s.site_id = p_site_id)
    ),
    'people', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', u.user_id, 'name', u.display_name, 'email', u.email,
        'role_code', r.code, 'role_name', r.display_name
      ) order by u.display_name), '[]'::jsonb)
      from public.users u
      join public.user_roles ur using (user_id)
      join public.roles r using (role_id)
      where u.organization_id = v_org and u.deleted_at is null and u.status = 'active'
    ),
    'drones', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'drone_id', d.drone_id, 'asset_code', d.asset_code, 'name', d.name,
        'manufacturer', d.manufacturer, 'model', d.model, 'status', d.status
      ) order by d.name), '[]'::jsonb)
      from public.drones d
      where d.organization_id = v_org and d.status <> 'retired'
    ),
    'sensors', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'sensor_id', s.sensor_id, 'drone_id', s.drone_id, 'asset_code', s.asset_code,
        'name', s.name, 'sensor_type', s.sensor_type, 'model', s.model, 'status', s.status,
        'calibration', (
          select jsonb_build_object(
            'calibrated_at', c.calibrated_at, 'valid_until', c.valid_until,
            'is_valid', c.is_valid, 'method', c.method
          )
          from public.sensor_calibrations c
          where c.sensor_id = s.sensor_id
          order by c.calibrated_at desc limit 1
        )
      ) order by s.name), '[]'::jsonb)
      from public.drone_sensors s
      where s.organization_id = v_org and s.status = 'active'
    ),
    'batteries', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'battery_id', b.battery_id, 'asset_code', b.asset_code,
        'serial_number', b.serial_number, 'health_percent', b.health_percent,
        'cycle_count', b.cycle_count, 'status', b.status
      ) order by b.asset_code), '[]'::jsonb)
      from public.battery_packs b
      where b.organization_id = v_org and b.status <> 'retired'
    )
  );
end
$$;

create or replace function public.create_researcher_mission_journey(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_org uuid;
  v_actor uuid := auth.uid();
  v_site_id uuid := (p_payload->>'site_id')::uuid;
  v_mission public.survey_missions;
  v_item jsonb;
  v_flight public.flight_sessions;
  v_route geometry;
  v_coverage geometry;
  v_mission_coverage geometry;
  v_first jsonb;
  v_last jsonb;
  v_team_count integer;
  v_drone_count integer;
  v_sensor_count integer;
  v_battery_count integer;
  v_sortie_count integer;
  v_operator_count integer;
begin
  perform public.assert_researcher_workflow_permission('missions.plan');
  perform public.assert_researcher_workflow_permission('mission_team.manage');
  perform public.assert_researcher_workflow_permission('mission_resources.manage');
  perform public.assert_researcher_workflow_permission('flight_sessions.manage');
  perform public.assert_researcher_workflow_permission('flight_waypoints.manage');
  v_org := public.current_user_organization_id();

  if not exists (
    select 1 from public.survey_sites s
    where s.site_id = v_site_id and s.organization_id = v_org and s.deleted_at is null
  ) then
    raise exception 'survey site unavailable' using errcode = '42501';
  end if;
  if nullif(trim(p_payload->>'mission_code'), '') is null
     or nullif(trim(p_payload->>'title'), '') is null
     or nullif(trim(p_payload->>'objective'), '') is null then
    raise exception 'mission code, title, and objective are required';
  end if;
  if (p_payload->>'planned_end')::timestamptz <= (p_payload->>'planned_start')::timestamptz then
    raise exception 'planned end must be after planned start';
  end if;

  v_team_count := jsonb_array_length(coalesce(p_payload->'team', '[]'::jsonb));
  v_drone_count := jsonb_array_length(coalesce(p_payload->'drone_ids', '[]'::jsonb));
  v_sensor_count := jsonb_array_length(coalesce(p_payload->'sensor_ids', '[]'::jsonb));
  v_battery_count := jsonb_array_length(coalesce(p_payload->'battery_ids', '[]'::jsonb));
  v_sortie_count := jsonb_array_length(coalesce(p_payload->'sorties', '[]'::jsonb));
  select count(*) into v_operator_count
  from jsonb_array_elements(coalesce(p_payload->'team', '[]'::jsonb)) item
  where item->>'team_role' = 'drone_operator';
  if v_team_count < 2 or v_operator_count < 1 then
    raise exception 'a Researcher and Drone Operator are required';
  end if;
  if v_drone_count < 1 or v_sensor_count < 1 or v_battery_count < 1 then
    raise exception 'at least one drone, sensor, and battery are required';
  end if;
  if v_sortie_count < 1 then
    raise exception 'at least one planned sortie is required';
  end if;
  if p_payload->'coverage'->'geometry' is null then
    raise exception 'planned mission coverage is required';
  end if;

  insert into public.survey_missions(
    organization_id, site_id, mission_code, title, objective,
    planned_start, planned_end, coverage_target_ha, status,
    priority, notes, created_by
  )
  values (
    v_org, v_site_id, trim(p_payload->>'mission_code'), trim(p_payload->>'title'),
    trim(p_payload->>'objective'), (p_payload->>'planned_start')::timestamptz,
    (p_payload->>'planned_end')::timestamptz,
    nullif(p_payload->>'coverage_target_ha', '')::numeric,
    'ready_for_flight', coalesce(nullif(p_payload->>'priority', ''), 'medium'),
    coalesce(p_payload->>'notes', ''), v_actor
  )
  returning * into v_mission;

  if not exists (
    select 1 from jsonb_array_elements(p_payload->'team') item
    where (item->>'user_id')::uuid = v_actor
  ) then
    insert into public.mission_team_members(mission_id, user_id, team_role, assigned_by)
    values (v_mission.mission_id, v_actor, 'researcher', v_actor);
  end if;
  for v_item in select value from jsonb_array_elements(p_payload->'team')
  loop
    if not exists (
      select 1 from public.users u
      where u.user_id = (v_item->>'user_id')::uuid
        and u.organization_id = v_org and u.status = 'active' and u.deleted_at is null
    ) then
      raise exception 'team member is unavailable' using errcode = '42501';
    end if;
    insert into public.mission_team_members(mission_id, user_id, team_role, assigned_by)
    values (
      v_mission.mission_id, (v_item->>'user_id')::uuid,
      coalesce(nullif(v_item->>'team_role', ''), 'member'), v_actor
    )
    on conflict (mission_id, user_id)
    do update set team_role = excluded.team_role, assigned_by = excluded.assigned_by, assigned_at = now();
  end loop;

  for v_item in select value from jsonb_array_elements(p_payload->'drone_ids')
  loop
    if not exists (
      select 1 from public.drones
      where drone_id = (v_item #>> '{}')::uuid
        and organization_id = v_org and status = 'available'
    ) then
      raise exception 'selected drone is unavailable' using errcode = '42501';
    end if;
    insert into public.mission_drone_assignments(mission_id, drone_id, assigned_by)
    values (v_mission.mission_id, (v_item #>> '{}')::uuid, v_actor);
  end loop;

  for v_item in select value from jsonb_array_elements(p_payload->'sensor_ids')
  loop
    if not exists (
      select 1 from public.drone_sensors s
      where s.sensor_id = (v_item #>> '{}')::uuid
        and s.organization_id = v_org and s.status = 'active'
        and (
          s.drone_id is null
          or s.drone_id in (
            select (d #>> '{}')::uuid
            from jsonb_array_elements(p_payload->'drone_ids') d
          )
        )
    ) then
      raise exception 'selected sensor is unavailable or incompatible' using errcode = '42501';
    end if;
    insert into public.mission_sensor_assignments(mission_id, sensor_id, assigned_by)
    values (v_mission.mission_id, (v_item #>> '{}')::uuid, v_actor);
  end loop;

  for v_item in select value from jsonb_array_elements(p_payload->'battery_ids')
  loop
    if not exists (
      select 1 from public.battery_packs
      where battery_id = (v_item #>> '{}')::uuid
        and organization_id = v_org and status = 'available'
    ) then
      raise exception 'selected battery is unavailable' using errcode = '42501';
    end if;
    insert into public.mission_battery_assignments(mission_id, battery_id, assigned_by)
    values (v_mission.mission_id, (v_item #>> '{}')::uuid, v_actor);
  end loop;

  for v_item in
    select value from jsonb_array_elements(coalesce(p_payload->'plot_ids', '[]'::jsonb))
  loop
    if not exists (
      select 1 from public.monitoring_plots p
      where p.plot_id = (v_item #>> '{}')::uuid and p.site_id = v_site_id
    ) then
      raise exception 'selected monitoring plot is outside the survey site';
    end if;
    insert into public.mission_plot_assignments(mission_id, plot_id, assigned_by)
    values (v_mission.mission_id, (v_item #>> '{}')::uuid, v_actor);
  end loop;

  v_mission_coverage := public.researcher_polygon(p_payload->'coverage'->'geometry');
  insert into public.mission_coverage_areas(
    mission_id, coverage_type, coverage_geom, source, created_by
  )
  values (
    v_mission.mission_id, 'planned', v_mission_coverage,
    coalesce(nullif(p_payload->'coverage'->>'source', ''), 'researcher_map'), v_actor
  );

  for v_item in
    select value from jsonb_array_elements(coalesce(p_payload->'excluded_areas', '[]'::jsonb))
  loop
    insert into public.mission_coverage_areas(
      mission_id, coverage_type, coverage_geom, source, created_by
    )
    values (
      v_mission.mission_id, 'excluded',
      public.researcher_polygon(v_item->'geometry'), 'researcher_map', v_actor
    );
  end loop;

  for v_item in select value from jsonb_array_elements(p_payload->'sorties')
  loop
    if not exists (
      select 1 from public.mission_team_members mt
      where mt.mission_id = v_mission.mission_id
        and mt.user_id = (v_item->>'operator_user_id')::uuid
        and mt.team_role = 'drone_operator'
    ) then
      raise exception 'sortie operator must be an assigned Drone Operator';
    end if;
    if not exists (
      select 1 from public.mission_drone_assignments ma
      where ma.mission_id = v_mission.mission_id
        and ma.drone_id = (v_item->>'drone_id')::uuid
        and ma.unassigned_at is null
    ) then
      raise exception 'sortie drone must be assigned to the mission';
    end if;
    if jsonb_array_length(coalesce(v_item->'route', '[]'::jsonb)) < 2 then
      raise exception 'each sortie route needs at least two waypoints';
    end if;

    select st_setsrid(st_makeline(
      array_agg(st_makepoint(
        (point->>0)::numeric, (point->>1)::numeric
      ) order by ordinal)
    ), 4326)
    into v_route
    from jsonb_array_elements(v_item->'route') with ordinality r(point, ordinal);
    select value into v_first from jsonb_array_elements(v_item->'route') with ordinality r(value, ordinal)
      order by ordinal limit 1;
    select value into v_last from jsonb_array_elements(v_item->'route') with ordinality r(value, ordinal)
      order by ordinal desc limit 1;
    v_coverage := case
      when v_item->'coverage_geometry' is null then null
      else public.researcher_polygon(v_item->'coverage_geometry')
    end;

    insert into public.flight_sessions(
      mission_id, drone_id, pilot_user_id, sortie_code, planned_start,
      planned_altitude_m, takeoff_location, landing_location, planned_route,
      coverage_geom, status, review_status, quality_status, created_by
    )
    values (
      v_mission.mission_id, (v_item->>'drone_id')::uuid,
      (v_item->>'operator_user_id')::uuid, trim(v_item->>'sortie_code'),
      (v_item->>'planned_start')::timestamptz,
      nullif(v_item->>'altitude_m', '')::numeric,
      st_setsrid(st_makepoint((v_first->>0)::numeric, (v_first->>1)::numeric), 4326),
      st_setsrid(st_makepoint((v_last->>0)::numeric, (v_last->>1)::numeric), 4326),
      v_route, v_coverage, 'planned', 'not_submitted', 'pending', v_actor
    )
    returning * into v_flight;

    insert into public.flight_waypoints(
      flight_session_id, sequence_no, waypoint_location, altitude_m
    )
    select
      v_flight.flight_session_id, ordinal - 1,
      st_setsrid(st_makepoint((point->>0)::numeric, (point->>1)::numeric), 4326),
      nullif(v_item->>'altitude_m', '')::numeric
    from jsonb_array_elements(v_item->'route') with ordinality r(point, ordinal);

    if v_coverage is not null then
      insert into public.mission_coverage_areas(
        mission_id, flight_session_id, coverage_type, coverage_geom, source, created_by
      )
      values (
        v_mission.mission_id, v_flight.flight_session_id, 'planned',
        v_coverage, 'sortie_plan', v_actor
      );
    end if;
  end loop;

  update public.survey_missions
  set coverage_target_ha = coalesce(
    coverage_target_ha,
    round((st_area(v_mission_coverage::geography) / 10000.0)::numeric, 3)
  )
  where mission_id = v_mission.mission_id;

  return jsonb_build_object(
    'mission_id', v_mission.mission_id,
    'mission_code', v_mission.mission_code,
    'status', 'ready_for_flight',
    'team_count', (select count(*) from public.mission_team_members where mission_id = v_mission.mission_id),
    'drone_count', v_drone_count,
    'sensor_count', v_sensor_count,
    'battery_count', v_battery_count,
    'sortie_count', v_sortie_count,
    'coverage_count', (
      select count(*) from public.mission_coverage_areas
      where mission_id = v_mission.mission_id
    )
  );
end
$$;

create or replace function public.get_mission_coverage_geojson(p_mission_id uuid)
returns jsonb
language plpgsql
security definer
stable
set search_path = public, extensions
as $$
begin
  if not public.can_view_mission(p_mission_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'type', 'FeatureCollection',
    'features', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'type', 'Feature',
        'geometry', st_asgeojson(c.coverage_geom)::jsonb,
        'properties', jsonb_build_object(
          'mission_coverage_id', c.mission_coverage_id,
          'mission_id', c.mission_id,
          'flight_session_id', c.flight_session_id,
          'coverage_type', c.coverage_type,
          'area_hectares', c.area_hectares,
          'source', c.source
        )
      ) order by c.created_at), '[]'::jsonb)
      from public.mission_coverage_areas c
      where c.mission_id = p_mission_id
    )
  );
end
$$;

create or replace function public.get_mission_workspace(p_mission uuid)
returns jsonb
language plpgsql
security definer
stable
set search_path = public, extensions
as $$
declare
  v jsonb;
begin
  if not public.can_view_mission(p_mission) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'mission', to_jsonb(m),
    'site', to_jsonb(s),
    'team', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', u.user_id, 'name', u.display_name, 'role', mt.team_role
      ) order by mt.team_role, u.display_name), '[]'::jsonb)
      from public.mission_team_members mt
      join public.users u using (user_id)
      where mt.mission_id = m.mission_id
    ),
    'resources', jsonb_build_object(
      'drones', (
        select coalesce(jsonb_agg(to_jsonb(d) order by d.name), '[]'::jsonb)
        from public.mission_drone_assignments a
        join public.drones d using (drone_id)
        where a.mission_id = m.mission_id and a.unassigned_at is null
      ),
      'sensors', (
        select coalesce(jsonb_agg(to_jsonb(ds) order by ds.name), '[]'::jsonb)
        from public.mission_sensor_assignments a
        join public.drone_sensors ds using (sensor_id)
        where a.mission_id = m.mission_id and a.unassigned_at is null
      ),
      'batteries', (
        select coalesce(jsonb_agg(to_jsonb(b) order by b.asset_code), '[]'::jsonb)
        from public.mission_battery_assignments a
        join public.battery_packs b using (battery_id)
        where a.mission_id = m.mission_id and a.unassigned_at is null
      )
    ),
    'plots', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'plot_id', p.plot_id, 'plot_code', p.plot_code, 'name', p.name,
        'geometry', st_asgeojson(p.plot_geom)::jsonb
      ) order by p.plot_code), '[]'::jsonb)
      from public.mission_plot_assignments a
      join public.monitoring_plots p using (plot_id)
      where a.mission_id = m.mission_id
    ),
    'coverage', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'mission_coverage_id', c.mission_coverage_id,
        'flight_session_id', c.flight_session_id,
        'coverage_type', c.coverage_type,
        'area_hectares', c.area_hectares,
        'geometry', st_asgeojson(c.coverage_geom)::jsonb
      ) order by c.created_at), '[]'::jsonb)
      from public.mission_coverage_areas c
      where c.mission_id = m.mission_id
    ),
    'flights', (
      select coalesce(jsonb_agg(to_jsonb(f) order by coalesce(f.planned_start, f.started_at, f.created_at)), '[]'::jsonb)
      from public.flight_sessions f where f.mission_id = m.mission_id
    ),
    'processing_jobs', (
      select coalesce(jsonb_agg(to_jsonb(j) order by j.created_at desc), '[]'::jsonb)
      from public.processing_jobs j where j.mission_id = m.mission_id
    ),
    'result_counts', jsonb_build_object(
      'trees', (select count(*) from public.tree_observations where mission_id = m.mission_id),
      'validated', (select count(*) from public.tree_observations where mission_id = m.mission_id and validation_status in ('validated', 'corrected')),
      'species', (select count(*) from public.species_classification_results r join public.tree_observations t using (tree_observation_id) where t.mission_id = m.mission_id),
      'heights', (select count(*) from public.canopy_height_estimations r join public.tree_observations t using (tree_observation_id) where t.mission_id = m.mission_id),
      'ages', (select count(*) from public.age_estimations r join public.tree_observations t using (tree_observation_id) where t.mission_id = m.mission_id)
    )
  )
  into v
  from public.survey_missions m
  join public.survey_sites s using (site_id)
  where m.mission_id = p_mission;
  return v;
end
$$;

revoke all on function public.assert_researcher_workflow_permission(text) from public, anon;
revoke all on function public.researcher_polygon(jsonb) from public, anon;
revoke all on function public.create_researcher_survey_site(jsonb) from public, anon;
revoke all on function public.create_researcher_site_boundary(jsonb) from public, anon;
revoke all on function public.create_researcher_monitoring_plot(jsonb) from public, anon;
revoke all on function public.get_researcher_mission_planning_options(uuid) from public, anon;
revoke all on function public.create_researcher_mission_journey(jsonb) from public, anon;
revoke all on function public.get_mission_coverage_geojson(uuid) from public, anon;

grant execute on function public.create_researcher_survey_site(jsonb) to authenticated;
grant execute on function public.create_researcher_site_boundary(jsonb) to authenticated;
grant execute on function public.create_researcher_monitoring_plot(jsonb) to authenticated;
grant execute on function public.get_researcher_mission_planning_options(uuid) to authenticated;
grant execute on function public.create_researcher_mission_journey(jsonb) to authenticated;
grant execute on function public.get_mission_coverage_geojson(uuid) to authenticated;
