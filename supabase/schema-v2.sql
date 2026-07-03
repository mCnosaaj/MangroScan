-- MangroScan schema, part 2: everything that was still fake-button/in-memory
-- only. schema.sql already ran against the live project, so its `create
-- policy` statements can't be re-run (Postgres has no "or replace" / "if not
-- exists" for policies) -- this is a fresh file, safe to run once after
-- schema.sql. Reuses schema.sql's public.is_admin() helper.

-- ---------------------------------------------------------------------------
-- 1. Survey sites (id kept as the existing human codes -- "site-01" etc --
--    since missions.site_id already references these strings directly)
-- ---------------------------------------------------------------------------
create table if not exists public.survey_sites (
  id text primary key,
  code text not null unique,
  name text not null,
  barangay text not null default '',
  city text not null default '',
  province text not null default '',
  area_hectares numeric not null default 0,
  environment_type text not null default '',
  boundary_defined boolean not null default false,
  monitoring_plots integer not null default 0,
  access_notes text not null default '',
  access_permission text not null default '',
  status text not null default 'active',
  latitude numeric,
  longitude numeric,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.survey_sites enable row level security;
create policy "survey_sites_select_authenticated" on public.survey_sites for select to authenticated using (true);
create policy "survey_sites_insert_authenticated" on public.survey_sites for insert to authenticated with check (true);
create policy "survey_sites_update_admin_or_owner" on public.survey_sites for update to authenticated using (public.is_admin() or created_by = auth.uid());
create policy "survey_sites_delete_admin_or_owner" on public.survey_sites for delete to authenticated using (public.is_admin() or created_by = auth.uid());

-- ---------------------------------------------------------------------------
-- 2. Fleet: drones, sensors, battery packs (shared operational assets --
--    any authenticated user may update status/maintenance, not just admins)
-- ---------------------------------------------------------------------------
create table if not exists public.drones (
  id text primary key,
  name text not null,
  model text not null,
  serial_number text not null default '',
  status text not null default 'available',
  battery integer not null default 100,
  cycle_count integer not null default 0,
  availability text not null default '',
  calibration_status text not null default 'current',
  sensors text[] not null default '{}',
  flight_hours numeric not null default 0,
  last_sync text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.drones enable row level security;
create policy "drones_select_authenticated" on public.drones for select to authenticated using (true);
create policy "drones_insert_authenticated" on public.drones for insert to authenticated with check (true);
create policy "drones_update_authenticated" on public.drones for update to authenticated using (true);
create policy "drones_delete_admin_or_owner" on public.drones for delete to authenticated using (public.is_admin() or created_by = auth.uid());

create table if not exists public.sensors (
  id text primary key,
  name text not null,
  type text not null,
  model text not null default '',
  serial_number text not null default '',
  status text not null default 'active',
  calibration_status text not null default 'current',
  last_calibrated text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.sensors enable row level security;
create policy "sensors_select_authenticated" on public.sensors for select to authenticated using (true);
create policy "sensors_insert_authenticated" on public.sensors for insert to authenticated with check (true);
create policy "sensors_update_authenticated" on public.sensors for update to authenticated using (true);
create policy "sensors_delete_admin_or_owner" on public.sensors for delete to authenticated using (public.is_admin() or created_by = auth.uid());

create table if not exists public.battery_packs (
  id text primary key,
  serial_number text not null default '',
  percentage integer not null default 100,
  cycle_count integer not null default 0,
  health integer not null default 100,
  status text not null default 'available',
  last_used text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.battery_packs enable row level security;
create policy "battery_packs_select_authenticated" on public.battery_packs for select to authenticated using (true);
create policy "battery_packs_insert_authenticated" on public.battery_packs for insert to authenticated with check (true);
create policy "battery_packs_update_authenticated" on public.battery_packs for update to authenticated using (true);
create policy "battery_packs_delete_admin_or_owner" on public.battery_packs for delete to authenticated using (public.is_admin() or created_by = auth.uid());

-- ---------------------------------------------------------------------------
-- 3. Flight sessions + checklists (child table, mirrors mission_history)
-- ---------------------------------------------------------------------------
create table if not exists public.flight_sessions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  mission_code text not null default '',
  drone_id text not null default '',
  pilot text not null default '',
  takeoff text not null default '',
  landing text not null default '',
  planned_altitude numeric not null default 0,
  average_altitude numeric not null default 0,
  started_at text not null default '',
  ended_at text,
  duration_minutes integer not null default 0,
  status text not null default 'planned',
  quality_status text not null default 'pending',
  waypoints integer not null default 0,
  environment text not null default '',
  notes text not null default '',
  checklist_passed boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.flight_sessions enable row level security;
create policy "flight_sessions_select_authenticated" on public.flight_sessions for select to authenticated using (true);
create policy "flight_sessions_insert_authenticated" on public.flight_sessions for insert to authenticated with check (true);
create policy "flight_sessions_update_admin_or_owner" on public.flight_sessions for update to authenticated using (public.is_admin() or created_by = auth.uid());
create policy "flight_sessions_delete_admin_or_owner" on public.flight_sessions for delete to authenticated using (public.is_admin() or created_by = auth.uid());

create table if not exists public.checklists (
  id uuid primary key default gen_random_uuid(),
  flight_id uuid not null references public.flight_sessions(id) on delete cascade,
  flight_code text not null default '',
  type text not null default 'pre-flight',
  battery_ok boolean not null default false,
  weather_ok boolean not null default false,
  gps_ok boolean not null default false,
  camera_ok boolean not null default false,
  depth_sensor_ok boolean not null default false,
  storage_ok boolean not null default false,
  overall_status text not null default 'passed',
  remarks text not null default '',
  checked_by text not null default '',
  resolution_notes text,
  created_at timestamptz not null default now()
);

alter table public.checklists enable row level security;
create policy "checklists_select_authenticated" on public.checklists for select to authenticated using (true);
create policy "checklists_insert_authenticated" on public.checklists for insert to authenticated with check (true);
create policy "checklists_update_authenticated" on public.checklists for update to authenticated using (true);

-- ---------------------------------------------------------------------------
-- 4. Validation sessions, reports
-- ---------------------------------------------------------------------------
create table if not exists public.validation_sessions (
  id text primary key,
  site text not null default '',
  mission_code text not null default '',
  plot text not null default '',
  validated_by text not null default '',
  method text not null default '',
  date text not null default '',
  ground_truth_records integer not null default 0,
  matched integer not null default 0,
  false_positive integer not null default 0,
  false_negative integer not null default 0,
  corrected integer not null default 0,
  status text not null default 'in_review',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.validation_sessions enable row level security;
create policy "validation_sessions_select_authenticated" on public.validation_sessions for select to authenticated using (true);
create policy "validation_sessions_insert_authenticated" on public.validation_sessions for insert to authenticated with check (true);
create policy "validation_sessions_update_admin_or_owner" on public.validation_sessions for update to authenticated using (public.is_admin() or created_by = auth.uid());
create policy "validation_sessions_delete_admin_or_owner" on public.validation_sessions for delete to authenticated using (public.is_admin() or created_by = auth.uid());

create table if not exists public.reports (
  id text primary key,
  title text not null,
  type text not null default '',
  audience text not null default '',
  mission_code text not null default '',
  status text not null default 'draft',
  generated_at text not null default '',
  formats text[] not null default '{}',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.reports enable row level security;
create policy "reports_select_authenticated" on public.reports for select to authenticated using (true);
create policy "reports_insert_authenticated" on public.reports for insert to authenticated with check (true);
create policy "reports_update_admin_or_owner" on public.reports for update to authenticated using (public.is_admin() or created_by = auth.uid());
create policy "reports_delete_admin_or_owner" on public.reports for delete to authenticated using (public.is_admin() or created_by = auth.uid());

-- ---------------------------------------------------------------------------
-- 5. Species references + growth models (child table -- a species can have
--    more than one growth curve, so this stays separate rather than columns
--    on species_references)
-- ---------------------------------------------------------------------------
create table if not exists public.species_references (
  id uuid primary key default gen_random_uuid(),
  scientific_name text not null unique,
  common_name text not null default '',
  local_name text not null default '',
  growth_rate numeric not null default 0,
  description text not null default '',
  active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.species_references enable row level security;
create policy "species_references_select_authenticated" on public.species_references for select to authenticated using (true);
create policy "species_references_insert_authenticated" on public.species_references for insert to authenticated with check (true);
create policy "species_references_update_admin_or_owner" on public.species_references for update to authenticated using (public.is_admin() or created_by = auth.uid());
create policy "species_references_delete_admin_or_owner" on public.species_references for delete to authenticated using (public.is_admin() or created_by = auth.uid());

create table if not exists public.species_growth_models (
  id uuid primary key default gen_random_uuid(),
  species_id uuid not null references public.species_references(id) on delete cascade,
  name text not null,
  formula_type text not null default '',
  expression text not null default '',
  min_height numeric,
  max_height numeric,
  source text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

alter table public.species_growth_models enable row level security;
create policy "species_growth_models_select_authenticated" on public.species_growth_models for select to authenticated using (true);
create policy "species_growth_models_insert_authenticated" on public.species_growth_models for insert to authenticated with check (true);

-- ---------------------------------------------------------------------------
-- 6. Captured assets (metadata rows for files in the "captured-assets"
--    Storage bucket -- see section 7)
-- ---------------------------------------------------------------------------
create table if not exists public.captured_assets (
  id uuid primary key default gen_random_uuid(),
  flight_code text not null default '',
  entity text not null check (entity in ('media_assets', 'sensor_datasets', 'photogrammetry_products')),
  file_type text not null default '',
  file_name text not null default '',
  storage_path text unique,
  size_bytes bigint,
  upload_status text not null default 'uploading',
  location text not null default '',
  altitude numeric,
  resolution text,
  quality_status text not null default 'pending',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.captured_assets enable row level security;
create policy "captured_assets_select_authenticated" on public.captured_assets for select to authenticated using (true);
create policy "captured_assets_insert_authenticated" on public.captured_assets for insert to authenticated with check (true);
create policy "captured_assets_update_admin_or_owner" on public.captured_assets for update to authenticated using (public.is_admin() or created_by = auth.uid());
create policy "captured_assets_delete_admin_or_owner" on public.captured_assets for delete to authenticated using (public.is_admin() or created_by = auth.uid());

-- ---------------------------------------------------------------------------
-- 7. Storage bucket for actual uploaded files (private -- drone survey data
--    includes precise coordinates of ecologically sensitive sites, no reason
--    for public/anonymous access)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('captured-assets', 'captured-assets', false)
on conflict (id) do nothing;

create policy "captured_assets_storage_select" on storage.objects for select to authenticated using (bucket_id = 'captured-assets');
create policy "captured_assets_storage_insert" on storage.objects for insert to authenticated with check (bucket_id = 'captured-assets');
create policy "captured_assets_storage_update" on storage.objects for update to authenticated using (bucket_id = 'captured-assets' and (public.is_admin() or owner = auth.uid()));
create policy "captured_assets_storage_delete" on storage.objects for delete to authenticated using (bucket_id = 'captured-assets' and (public.is_admin() or owner = auth.uid()));

-- ---------------------------------------------------------------------------
-- 8. Audit logs (immutable activity trail, written by every mutating
--    service call across the app)
-- ---------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  entity text not null,
  action text not null,
  record text not null default '',
  changed_by text not null default '',
  change text not null default '',
  created_at timestamptz not null default now()
);

alter table public.audit_logs enable row level security;
create policy "audit_logs_select_authenticated" on public.audit_logs for select to authenticated using (true);
create policy "audit_logs_insert_authenticated" on public.audit_logs for insert to authenticated with check (true);
