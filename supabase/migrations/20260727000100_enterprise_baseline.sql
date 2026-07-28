-- MangroScan clean enterprise baseline for a new Supabase project.
-- Rollback: destructive; export authorized data, then drop public objects in reverse dependency order.
create extension if not exists pgcrypto;
create extension if not exists postgis;

create table public.organizations (
  organization_id uuid primary key default gen_random_uuid(), name text not null unique, slug text not null unique,
  status text not null default 'active' check(status in('active','inactive')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.roles (
  role_id uuid primary key default gen_random_uuid(), code text not null unique
    check(code in('system_administrator','researcher','environmental_specialist')),
  display_name text not null unique, is_system boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.permissions (
  permission_id uuid primary key default gen_random_uuid(), code text not null unique, description text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations, email text not null, display_name text not null,
  status text not null default 'active' check(status in('active','suspended','disabled','deleted')),
  last_login_at timestamptz, deleted_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index users_active_email_key on public.users(lower(email)) where deleted_at is null;
create table public.user_roles (
  user_id uuid primary key references public.users on delete cascade, role_id uuid not null references public.roles,
  assigned_by uuid references public.users, assigned_at timestamptz not null default now()
);
create table public.role_permissions (
  role_id uuid references public.roles on delete cascade, permission_id uuid references public.permissions on delete cascade,
  granted_at timestamptz not null default now(), primary key(role_id,permission_id)
);

create table public.drones (
  drone_id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
  asset_code text not null, name text not null, manufacturer text, model text, serial_number text,
  status text not null default 'available' check(status in('available','assigned','maintenance','retired')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id,asset_code)
);
create table public.drone_sensors (
  sensor_id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
  drone_id uuid references public.drones on delete set null, asset_code text not null, name text not null, sensor_type text not null,
  manufacturer text, model text, serial_number text, status text not null default 'active',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id,asset_code)
);
create table public.sensor_calibrations (
  calibration_id uuid primary key default gen_random_uuid(), sensor_id uuid not null references public.drone_sensors on delete cascade,
  calibrated_at timestamptz not null, calibrated_by text not null, method text not null, valid_until timestamptz,
  is_valid boolean not null default true, file_path text, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.battery_packs (
  battery_id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
  asset_code text not null, serial_number text, health_percent numeric(5,2) check(health_percent between 0 and 100),
  cycle_count integer not null default 0 check(cycle_count>=0), status text not null default 'available',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id,asset_code)
);
create table public.mangrove_species (
  species_id uuid primary key default gen_random_uuid(), scientific_name text not null unique, common_name text, local_name text,
  description text not null default '', typical_growth_rate numeric(8,3), is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.species_growth_models (
  growth_model_id uuid primary key default gen_random_uuid(), species_id uuid not null references public.mangrove_species on delete cascade,
  model_name text not null, formula_type text not null check(formula_type in('linear','logarithmic','lookup')),
  coefficients jsonb not null default '{}', min_height_m numeric, max_height_m numeric, source_reference text, confidence_notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(species_id,model_name)
);
create table public.survey_sites (
  site_id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
  site_code text not null, name text not null, description text not null default '', center_point geometry(Point,4326) not null,
  status text not null default 'active', created_by uuid references public.users,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,site_code), check(st_isvalid(center_point))
);
create table public.site_boundaries (
  boundary_id uuid primary key default gen_random_uuid(), site_id uuid not null references public.survey_sites on delete cascade,
  boundary_type text not null default 'main' check(boundary_type in('main','restoration','exclusion')),
  name text not null, boundary_geom geometry(Polygon,4326) not null, created_by uuid references public.users,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check(st_isvalid(boundary_geom))
);
create table public.monitoring_plots (
  plot_id uuid primary key default gen_random_uuid(), site_id uuid not null references public.survey_sites on delete cascade,
  plot_code text not null, name text not null, plot_geom geometry(Polygon,4326) not null, created_by uuid references public.users,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(site_id,plot_code), check(st_isvalid(plot_geom))
);
create table public.survey_missions (
  mission_id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
  site_id uuid not null references public.survey_sites, mission_code text not null, title text not null, objective text not null default '',
  planned_start timestamptz not null, planned_end timestamptz not null, coverage_target_ha numeric(12,3),
  status text not null default 'planned', created_by uuid not null references public.users,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,mission_code), check(planned_end>planned_start)
);
create table public.mission_team_members (
  mission_id uuid references public.survey_missions on delete cascade, user_id uuid references public.users,
  team_role text not null default 'member', assigned_by uuid references public.users, assigned_at timestamptz not null default now(),
  primary key(mission_id,user_id)
);
create table public.mission_drone_assignments (
  assignment_id uuid primary key default gen_random_uuid(), mission_id uuid not null references public.survey_missions on delete cascade,
  drone_id uuid not null references public.drones, assigned_by uuid not null references public.users,
  assigned_at timestamptz not null default now(), unassigned_at timestamptz, notes text, unique(mission_id,drone_id)
);
create table public.mission_sensor_assignments (
  assignment_id uuid primary key default gen_random_uuid(), mission_id uuid not null references public.survey_missions on delete cascade,
  sensor_id uuid not null references public.drone_sensors, assigned_by uuid not null references public.users,
  assigned_at timestamptz not null default now(), unassigned_at timestamptz, notes text, unique(mission_id,sensor_id)
);
create table public.mission_battery_assignments (
  assignment_id uuid primary key default gen_random_uuid(), mission_id uuid not null references public.survey_missions on delete cascade,
  battery_id uuid not null references public.battery_packs, assigned_by uuid not null references public.users,
  assigned_at timestamptz not null default now(), unassigned_at timestamptz, notes text, unique(mission_id,battery_id)
);
create table public.flight_sessions (
  flight_session_id uuid primary key default gen_random_uuid(), mission_id uuid not null references public.survey_missions on delete cascade,
  drone_id uuid references public.drones, sortie_code text not null, planned_altitude_m numeric(8,2),
  takeoff_location geometry(Point,4326), landing_location geometry(Point,4326), started_at timestamptz, ended_at timestamptz,
  status text not null default 'planned', created_by uuid not null references public.users,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(mission_id,sortie_code)
);
create table public.flight_waypoints (
  waypoint_id uuid primary key default gen_random_uuid(), flight_session_id uuid not null references public.flight_sessions on delete cascade,
  sequence_no integer not null check(sequence_no>=0), waypoint_location geometry(Point,4326) not null, altitude_m numeric(8,2),
  created_at timestamptz not null default now(), unique(flight_session_id,sequence_no)
);
create table public.ai_models (
  model_id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
  name text not null, task_type text not null, description text not null default '', status text not null default 'active',
  created_by uuid references public.users, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,name)
);
create table public.ai_model_versions (
  version_id uuid primary key default gen_random_uuid(), model_id uuid not null references public.ai_models on delete cascade,
  version text not null, artifact_path text, metrics jsonb not null default '{}', status text not null default 'draft',
  deployed_at timestamptz, created_by uuid references public.users, created_at timestamptz not null default now(), unique(model_id,version)
);
create unique index ai_model_one_deployed_version on public.ai_model_versions(model_id) where status='deployed';
create table public.tree_observations (
  tree_observation_id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
  site_id uuid not null references public.survey_sites, mission_id uuid references public.survey_missions,
  flight_session_id uuid references public.flight_sessions, model_version_id uuid references public.ai_model_versions,
  tree_code text not null, tree_location geometry(Point,4326) not null, crown_polygon geometry(Polygon,4326),
  detection_confidence numeric(6,5) check(detection_confidence between 0 and 1),
  predicted_species_id uuid references public.mangrove_species, accepted_species_id uuid references public.mangrove_species,
  validation_status text not null default 'unvalidated', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,tree_code)
);
create table public.confidence_review_flags (
  flag_id uuid primary key default gen_random_uuid(), tree_observation_id uuid not null references public.tree_observations on delete cascade,
  result_type text not null check(result_type in('detection','species','height','age','count')), source_result_id uuid,
  confidence_score numeric(6,5), threshold_used numeric(6,5), reason text,
  status text not null default 'open' check(status in('open','in_review','resolved','dismissed')),
  flagged_by uuid not null references public.users, flagged_at timestamptz not null default now(),
  resolved_by uuid references public.users, resolved_at timestamptz, resolution_notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index confidence_active_flag_key on public.confidence_review_flags
  (tree_observation_id,result_type,coalesce(source_result_id,'00000000-0000-0000-0000-000000000000')) where status in('open','in_review');
create table public.validation_sessions (
  validation_session_id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
  site_id uuid not null references public.survey_sites, mission_id uuid references public.survey_missions,
  plot_id uuid references public.monitoring_plots, status text not null default 'planned',
  created_by uuid not null references public.users, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.ground_truth_tree_records (
  ground_truth_id uuid primary key default gen_random_uuid(), validation_session_id uuid not null references public.validation_sessions on delete cascade,
  field_code text not null, species_id uuid references public.mangrove_species, ground_location geometry(Point,4326) not null,
  height_m numeric(8,3), crown_diameter_m numeric(8,3), notes text, recorded_by uuid not null references public.users,
  recorded_at timestamptz not null default now(), unique(validation_session_id,field_code)
);
create table public.validation_matches (
  validation_match_id uuid primary key default gen_random_uuid(), ground_truth_id uuid not null references public.ground_truth_tree_records on delete cascade,
  tree_observation_id uuid references public.tree_observations,
  decision text not null check(decision in('matched','false_positive','false_negative','corrected')),
  distance_error_m numeric, height_error_m numeric, species_correct boolean, notes text,
  matched_by uuid not null references public.users, matched_at timestamptz not null default now(), unique(ground_truth_id,tree_observation_id)
);
create table public.accuracy_metrics (
  metric_id uuid primary key default gen_random_uuid(), validation_session_id uuid not null references public.validation_sessions on delete cascade,
  metric_code text not null, metric_value numeric not null, sample_size integer not null check(sample_size>=0),
  computed_by uuid not null references public.users, computed_at timestamptz not null default now(), unique(validation_session_id,metric_code)
);
create table public.reports (
  report_id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
  site_id uuid references public.survey_sites, mission_id uuid references public.survey_missions,
  title text not null, report_type text not null, status text not null default 'draft',
  generated_by uuid not null references public.users, generated_at timestamptz not null default now(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.exported_files (
  export_id uuid primary key default gen_random_uuid(), report_id uuid references public.reports on delete set null,
  mission_id uuid references public.survey_missions, export_type text not null check(export_type in('PDF','CSV','GeoJSON','KML','XLSX')),
  file_name text not null, storage_path text not null, file_size_bytes bigint check(file_size_bytes>=0),
  exported_by uuid not null references public.users, exported_at timestamptz not null default now()
);
create table public.public_map_shares (
  share_id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
  site_id uuid references public.survey_sites, mission_id uuid references public.survey_missions, report_id uuid references public.reports,
  created_by uuid not null references public.users, token_hash text not null unique, share_scope jsonb not null default '{}',
  expires_at timestamptz not null, revoked_at timestamptz, last_accessed_at timestamptz, access_count bigint not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check(num_nonnulls(site_id,mission_id,report_id)>=1), check(expires_at>created_at)
);

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path=public as
$$ begin new.updated_at=now(); return new; end $$;
do $$ declare t text; begin foreach t in array array[
 'organizations','roles','permissions','users','drones','drone_sensors','sensor_calibrations','battery_packs',
 'mangrove_species','species_growth_models','survey_sites','site_boundaries','monitoring_plots','survey_missions',
 'flight_sessions','ai_models','tree_observations','confidence_review_flags','validation_sessions','reports','public_map_shares'
] loop execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()',t,t); end loop; end $$;
