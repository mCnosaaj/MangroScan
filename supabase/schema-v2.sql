-- MangroScan schema, part 2: everything that was still fake-button/in-memory
-- only. schema.sql already ran against the live project, so its `create
-- policy` statements can't be re-run (Postgres has no "or replace" / "if not
-- exists" for policies) -- this is a fresh file, safe to run once after
-- schema.sql. Reuses schema.sql's role and actor helper functions.

create or replace function public.can_manage_flights_uploads()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Drone Operator') $$;

create or replace function public.can_manage_validation()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Field Validator') $$;

create or replace function public.can_manage_references()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Environmental Specialist') $$;

create or replace function public.can_manage_reports()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader') $$;

create or replace function public.can_manage_ai_results()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader', 'Field Validator', 'Environmental Specialist') $$;

create or replace function public.can_manage_annotations()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader', 'Field Validator', 'Environmental Specialist') $$;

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
create policy "survey_sites_insert_authenticated" on public.survey_sites for insert to authenticated with check (public.can_manage_sites_missions());
create policy "survey_sites_update_admin_or_owner" on public.survey_sites for update to authenticated using (public.can_manage_sites_missions()) with check (public.can_manage_sites_missions());
create policy "survey_sites_delete_admin_or_owner" on public.survey_sites for delete to authenticated using (public.can_manage_sites_missions());

drop trigger if exists survey_sites_set_created_by on public.survey_sites;
create trigger survey_sites_set_created_by
  before insert or update on public.survey_sites
  for each row execute function public.set_created_by_from_auth();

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
create policy "drones_insert_authenticated" on public.drones for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "drones_update_authenticated" on public.drones for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());
create policy "drones_delete_admin_or_owner" on public.drones for delete to authenticated using (public.can_manage_flights_uploads());

drop trigger if exists drones_set_created_by on public.drones;
create trigger drones_set_created_by
  before insert or update on public.drones
  for each row execute function public.set_created_by_from_auth();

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
create policy "sensors_insert_authenticated" on public.sensors for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "sensors_update_authenticated" on public.sensors for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());
create policy "sensors_delete_admin_or_owner" on public.sensors for delete to authenticated using (public.can_manage_flights_uploads());

drop trigger if exists sensors_set_created_by on public.sensors;
create trigger sensors_set_created_by
  before insert or update on public.sensors
  for each row execute function public.set_created_by_from_auth();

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
create policy "battery_packs_insert_authenticated" on public.battery_packs for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "battery_packs_update_authenticated" on public.battery_packs for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());
create policy "battery_packs_delete_admin_or_owner" on public.battery_packs for delete to authenticated using (public.can_manage_flights_uploads());

drop trigger if exists battery_packs_set_created_by on public.battery_packs;
create trigger battery_packs_set_created_by
  before insert or update on public.battery_packs
  for each row execute function public.set_created_by_from_auth();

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
create policy "flight_sessions_insert_authenticated" on public.flight_sessions for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "flight_sessions_update_admin_or_owner" on public.flight_sessions for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());
create policy "flight_sessions_delete_admin_or_owner" on public.flight_sessions for delete to authenticated using (public.can_manage_flights_uploads());

drop trigger if exists flight_sessions_set_created_by on public.flight_sessions;
create trigger flight_sessions_set_created_by
  before insert or update on public.flight_sessions
  for each row execute function public.set_created_by_from_auth();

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
create policy "checklists_insert_authenticated" on public.checklists for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "checklists_update_authenticated" on public.checklists for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());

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
create policy "validation_sessions_insert_authenticated" on public.validation_sessions for insert to authenticated with check (public.can_manage_validation());
create policy "validation_sessions_update_admin_or_owner" on public.validation_sessions for update to authenticated using (public.can_manage_validation()) with check (public.can_manage_validation());
create policy "validation_sessions_delete_admin_or_owner" on public.validation_sessions for delete to authenticated using (public.can_manage_validation());

drop trigger if exists validation_sessions_set_created_by on public.validation_sessions;
create trigger validation_sessions_set_created_by
  before insert or update on public.validation_sessions
  for each row execute function public.set_created_by_from_auth();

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
create policy "reports_insert_authenticated" on public.reports for insert to authenticated with check (public.can_manage_reports());
create policy "reports_update_admin_or_owner" on public.reports for update to authenticated using (public.can_manage_reports()) with check (public.can_manage_reports());
create policy "reports_delete_admin_or_owner" on public.reports for delete to authenticated using (public.can_manage_reports());

drop trigger if exists reports_set_created_by on public.reports;
create trigger reports_set_created_by
  before insert or update on public.reports
  for each row execute function public.set_created_by_from_auth();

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
create policy "species_references_insert_authenticated" on public.species_references for insert to authenticated with check (public.can_manage_references());
create policy "species_references_update_admin_or_owner" on public.species_references for update to authenticated using (public.can_manage_references()) with check (public.can_manage_references());
create policy "species_references_delete_admin_or_owner" on public.species_references for delete to authenticated using (public.can_manage_references());

drop trigger if exists species_references_set_created_by on public.species_references;
create trigger species_references_set_created_by
  before insert or update on public.species_references
  for each row execute function public.set_created_by_from_auth();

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
create policy "species_growth_models_insert_authenticated" on public.species_growth_models for insert to authenticated with check (public.can_manage_references());

-- ---------------------------------------------------------------------------
-- 6. AI processing jobs and tree observations
-- ---------------------------------------------------------------------------
create table if not exists public.processing_jobs (
  id text primary key,
  mission_code text not null default '',
  job_type text not null default '',
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed')),
  run_type text not null default 'species_classification' check (run_type in ('tree_detection', 'species_classification', 'height_estimation', 'age_estimation', 'full_pipeline')),
  model_version text not null default '',
  progress integer not null default 0 check (progress between 0 and 100),
  input_summary text not null default '',
  output_summary text not null default '',
  started_at text not null default '',
  completed_at text,
  error_message text,
  parameters text not null default '',
  target_tree_code text,
  provider text,
  candidate_summary jsonb not null default '[]'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.processing_jobs enable row level security;
create policy "processing_jobs_select_authenticated" on public.processing_jobs for select to authenticated using (true);
create policy "processing_jobs_insert_authenticated" on public.processing_jobs for insert to authenticated with check (public.can_manage_ai_results());
create policy "processing_jobs_update_authenticated" on public.processing_jobs for update to authenticated using (public.can_manage_ai_results()) with check (public.can_manage_ai_results());
create policy "processing_jobs_delete_authenticated" on public.processing_jobs for delete to authenticated using (public.can_manage_ai_results());

drop trigger if exists processing_jobs_set_created_by on public.processing_jobs;
create trigger processing_jobs_set_created_by
  before insert or update on public.processing_jobs
  for each row execute function public.set_created_by_from_auth();

create table if not exists public.tree_observations (
  id text primary key,
  tree_code text not null unique,
  mission_code text not null default '',
  flight_code text not null default '',
  source_image text not null default '',
  location text not null default '',
  latitude numeric,
  longitude numeric,
  crown_polygon boolean not null default false,
  bounding_box text not null default '',
  detection_confidence numeric not null default 0,
  final_species text not null default '',
  common_name text not null default '',
  final_height numeric not null default 0,
  estimated_age integer not null default 0,
  age_range text not null default '',
  validation_status text not null default 'unvalidated',
  classification_confidence numeric not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.tree_observations enable row level security;
create policy "tree_observations_select_authenticated" on public.tree_observations for select to authenticated using (true);
create policy "tree_observations_insert_authenticated" on public.tree_observations for insert to authenticated with check (public.can_manage_ai_results());
create policy "tree_observations_update_authenticated" on public.tree_observations for update to authenticated using (public.can_manage_ai_results()) with check (public.can_manage_ai_results());
create policy "tree_observations_delete_authenticated" on public.tree_observations for delete to authenticated using (public.can_manage_ai_results());

drop trigger if exists tree_observations_set_created_by on public.tree_observations;
create trigger tree_observations_set_created_by
  before insert or update on public.tree_observations
  for each row execute function public.set_created_by_from_auth();

-- ---------------------------------------------------------------------------
-- 7. Annotation workflow: project-level datasets, per-image items, per-object
--    labels, review decisions, field ground truth, and training exports.
-- ---------------------------------------------------------------------------
create table if not exists public.annotation_projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  mission_code text not null default '',
  target_labels text[] not null default '{}',
  annotation_type text not null default 'mixed' check (annotation_type in ('bounding_box', 'polygon', 'mixed')),
  status text not null default 'draft' check (status in ('draft', 'active', 'review', 'complete', 'archived')),
  train_split integer not null default 70 check (train_split between 0 and 100),
  valid_split integer not null default 20 check (valid_split between 0 and 100),
  test_split integer not null default 10 check (test_split between 0 and 100),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.annotation_projects enable row level security;
create policy "annotation_projects_select_authenticated" on public.annotation_projects for select to authenticated using (true);
create policy "annotation_projects_insert_role_managed" on public.annotation_projects for insert to authenticated with check (public.can_manage_annotations());
create policy "annotation_projects_update_role_managed" on public.annotation_projects for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "annotation_projects_delete_role_managed" on public.annotation_projects for delete to authenticated using (public.can_manage_annotations());

drop trigger if exists annotation_projects_set_created_by on public.annotation_projects;
create trigger annotation_projects_set_created_by
  before insert or update on public.annotation_projects
  for each row execute function public.set_created_by_from_auth();

create table if not exists public.annotation_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.annotation_projects(id) on delete cascade,
  asset_id uuid,
  source_image text not null default '',
  image_width integer not null default 0,
  image_height integer not null default 0,
  split text not null default 'train' check (split in ('train', 'valid', 'test', 'holdout')),
  status text not null default 'queued' check (status in ('queued', 'in_progress', 'review', 'approved', 'rejected')),
  priority integer not null default 3 check (priority between 1 and 5),
  notes text not null default '',
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(project_id, asset_id)
);

alter table public.annotation_items enable row level security;
create policy "annotation_items_select_authenticated" on public.annotation_items for select to authenticated using (true);
create policy "annotation_items_insert_role_managed" on public.annotation_items for insert to authenticated with check (public.can_manage_annotations());
create policy "annotation_items_update_role_managed" on public.annotation_items for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "annotation_items_delete_role_managed" on public.annotation_items for delete to authenticated using (public.can_manage_annotations());

drop trigger if exists annotation_items_set_created_by on public.annotation_items;
create trigger annotation_items_set_created_by
  before insert or update on public.annotation_items
  for each row execute function public.set_created_by_from_auth();

create table if not exists public.annotation_objects (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.annotation_items(id) on delete cascade,
  tree_observation_id text references public.tree_observations(id) on delete set null,
  label text not null default 'Mangrove',
  common_name text not null default '',
  annotation_kind text not null default 'bbox' check (annotation_kind in ('bbox', 'polygon', 'point')),
  bbox jsonb not null default '{}'::jsonb,
  polygon jsonb not null default '[]'::jsonb,
  confidence numeric not null default 100 check (confidence between 0 and 100),
  source text not null default 'human' check (source in ('human', 'model', 'import', 'field')),
  model_provider text,
  model_version text,
  annotator_id uuid references public.profiles(id) on delete set null,
  reviewer_id uuid references public.profiles(id) on delete set null,
  review_status text not null default 'draft' check (review_status in ('draft', 'review', 'approved', 'rejected', 'corrected')),
  is_occluded boolean not null default false,
  is_truncated boolean not null default false,
  quality_flags text[] not null default '{}',
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.annotation_objects enable row level security;
create policy "annotation_objects_select_authenticated" on public.annotation_objects for select to authenticated using (true);
create policy "annotation_objects_insert_role_managed" on public.annotation_objects for insert to authenticated with check (public.can_manage_annotations());
create policy "annotation_objects_update_role_managed" on public.annotation_objects for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "annotation_objects_delete_role_managed" on public.annotation_objects for delete to authenticated using (public.can_manage_annotations());

drop trigger if exists annotation_objects_set_created_by on public.annotation_objects;
create trigger annotation_objects_set_created_by
  before insert or update on public.annotation_objects
  for each row execute function public.set_created_by_from_auth();

create table if not exists public.annotation_reviews (
  id uuid primary key default gen_random_uuid(),
  object_id uuid not null references public.annotation_objects(id) on delete cascade,
  decision text not null check (decision in ('approved', 'rejected', 'corrected', 'needs_more_work')),
  corrected_label text,
  corrected_bbox jsonb,
  corrected_polygon jsonb,
  reviewer_id uuid references public.profiles(id) on delete set null,
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.annotation_reviews enable row level security;
create policy "annotation_reviews_select_authenticated" on public.annotation_reviews for select to authenticated using (true);
create policy "annotation_reviews_insert_role_managed" on public.annotation_reviews for insert to authenticated with check (public.can_manage_annotations());
create policy "annotation_reviews_update_role_managed" on public.annotation_reviews for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "annotation_reviews_delete_role_managed" on public.annotation_reviews for delete to authenticated using (public.can_manage_annotations());

drop trigger if exists annotation_reviews_set_created_by on public.annotation_reviews;
create trigger annotation_reviews_set_created_by
  before insert or update on public.annotation_reviews
  for each row execute function public.set_created_by_from_auth();

create table if not exists public.ground_truth_records (
  id uuid primary key default gen_random_uuid(),
  validation_session_id text references public.validation_sessions(id) on delete set null,
  tree_observation_id text references public.tree_observations(id) on delete set null,
  annotation_object_id uuid references public.annotation_objects(id) on delete set null,
  asset_id uuid,
  field_code text not null default '',
  species text not null default '',
  common_name text not null default '',
  latitude numeric,
  longitude numeric,
  height_m numeric,
  crown_diameter_m numeric,
  decision text not null default 'matched' check (decision in ('matched', 'false_positive', 'false_negative', 'corrected')),
  validator_id uuid references public.profiles(id) on delete set null,
  validator_name text not null default '',
  evidence_notes text not null default '',
  captured_at text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.ground_truth_records enable row level security;
create policy "ground_truth_records_select_authenticated" on public.ground_truth_records for select to authenticated using (true);
create policy "ground_truth_records_insert_role_managed" on public.ground_truth_records for insert to authenticated with check (public.can_manage_annotations());
create policy "ground_truth_records_update_role_managed" on public.ground_truth_records for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "ground_truth_records_delete_role_managed" on public.ground_truth_records for delete to authenticated using (public.can_manage_annotations());

drop trigger if exists ground_truth_records_set_created_by on public.ground_truth_records;
create trigger ground_truth_records_set_created_by
  before insert or update on public.ground_truth_records
  for each row execute function public.set_created_by_from_auth();

create table if not exists public.annotation_exports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.annotation_projects(id) on delete cascade,
  format text not null check (format in ('coco', 'yolo', 'pascal_voc', 'geojson', 'csv')),
  status text not null default 'generated' check (status in ('queued', 'generated', 'failed')),
  item_count integer not null default 0,
  object_count integer not null default 0,
  storage_path text,
  manifest jsonb not null default '{}'::jsonb,
  generated_by uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  generated_at timestamptz not null default now()
);

alter table public.annotation_exports enable row level security;
create policy "annotation_exports_select_authenticated" on public.annotation_exports for select to authenticated using (true);
create policy "annotation_exports_insert_role_managed" on public.annotation_exports for insert to authenticated with check (public.can_manage_annotations());
create policy "annotation_exports_update_role_managed" on public.annotation_exports for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "annotation_exports_delete_role_managed" on public.annotation_exports for delete to authenticated using (public.can_manage_annotations());

drop trigger if exists annotation_exports_set_created_by on public.annotation_exports;
create trigger annotation_exports_set_created_by
  before insert or update on public.annotation_exports
  for each row execute function public.set_created_by_from_auth();

-- ---------------------------------------------------------------------------
-- 8. Captured assets (metadata rows for files in the "captured-assets"
--    Storage bucket -- see section 8)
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
  latitude numeric,
  longitude numeric,
  altitude numeric,
  resolution text,
  quality_status text not null default 'pending',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.captured_assets enable row level security;
create policy "captured_assets_select_authenticated" on public.captured_assets for select to authenticated using (true);
create policy "captured_assets_insert_authenticated" on public.captured_assets for insert to authenticated with check (public.can_manage_flights_uploads());
create policy "captured_assets_update_admin_or_owner" on public.captured_assets for update to authenticated using (public.can_manage_flights_uploads()) with check (public.can_manage_flights_uploads());
create policy "captured_assets_delete_admin_or_owner" on public.captured_assets for delete to authenticated using (public.can_manage_flights_uploads());

drop trigger if exists captured_assets_set_created_by on public.captured_assets;
create trigger captured_assets_set_created_by
  before insert or update on public.captured_assets
  for each row execute function public.set_created_by_from_auth();

alter table public.annotation_items
  add constraint annotation_items_asset_id_fkey
  foreign key (asset_id) references public.captured_assets(id) on delete set null;

alter table public.ground_truth_records
  add constraint ground_truth_records_asset_id_fkey
  foreign key (asset_id) references public.captured_assets(id) on delete set null;

-- ---------------------------------------------------------------------------
-- 8. Storage bucket for actual uploaded files (private -- drone survey data
--    includes precise coordinates of ecologically sensitive sites, no reason
--    for public/anonymous access)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('captured-assets', 'captured-assets', false)
on conflict (id) do nothing;

create policy "captured_assets_storage_select" on storage.objects for select to authenticated using (bucket_id = 'captured-assets');
create policy "captured_assets_storage_insert" on storage.objects for insert to authenticated with check (bucket_id = 'captured-assets' and public.can_manage_flights_uploads());
create policy "captured_assets_storage_update" on storage.objects for update to authenticated using (bucket_id = 'captured-assets' and public.can_manage_flights_uploads()) with check (bucket_id = 'captured-assets' and public.can_manage_flights_uploads());
create policy "captured_assets_storage_delete" on storage.objects for delete to authenticated using (bucket_id = 'captured-assets' and public.can_manage_flights_uploads());

-- ---------------------------------------------------------------------------
-- 9. Audit logs (immutable activity trail, written by every mutating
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
create policy "audit_logs_select_authenticated" on public.audit_logs for select to authenticated using (public.can_manage_accounts());
grant select on public.audit_logs to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  payload jsonb;
  record_label text;
begin
  if tg_op = 'DELETE' then
    payload := to_jsonb(old);
  else
    payload := to_jsonb(new);
  end if;

  record_label := coalesce(
    payload->>'code',
    payload->>'tree_code',
    payload->>'file_name',
    payload->>'name',
    payload->>'title',
    payload->>'user_id',
    payload->>'drone_id',
    payload->>'id',
    ''
  );

  insert into public.audit_logs (entity, action, record, changed_by, change)
  values (
    tg_table_name,
    lower(tg_op),
    record_label,
    public.current_profile_label(),
    initcap(lower(tg_op)) || ' ' || tg_table_name || ' record'
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_audit_row_change on public.profiles;
create trigger profiles_audit_row_change after insert or update or delete on public.profiles
  for each row execute function public.audit_row_change();

drop trigger if exists missions_audit_row_change on public.missions;
create trigger missions_audit_row_change after insert or update or delete on public.missions
  for each row execute function public.audit_row_change();

drop trigger if exists mission_history_audit_row_change on public.mission_history;
create trigger mission_history_audit_row_change after insert or update or delete on public.mission_history
  for each row execute function public.audit_row_change();

drop trigger if exists user_settings_audit_row_change on public.user_settings;
create trigger user_settings_audit_row_change after insert or update or delete on public.user_settings
  for each row execute function public.audit_row_change();

drop trigger if exists survey_sites_audit_row_change on public.survey_sites;
create trigger survey_sites_audit_row_change after insert or update or delete on public.survey_sites
  for each row execute function public.audit_row_change();

drop trigger if exists drones_audit_row_change on public.drones;
create trigger drones_audit_row_change after insert or update or delete on public.drones
  for each row execute function public.audit_row_change();

drop trigger if exists sensors_audit_row_change on public.sensors;
create trigger sensors_audit_row_change after insert or update or delete on public.sensors
  for each row execute function public.audit_row_change();

drop trigger if exists battery_packs_audit_row_change on public.battery_packs;
create trigger battery_packs_audit_row_change after insert or update or delete on public.battery_packs
  for each row execute function public.audit_row_change();

drop trigger if exists flight_sessions_audit_row_change on public.flight_sessions;
create trigger flight_sessions_audit_row_change after insert or update or delete on public.flight_sessions
  for each row execute function public.audit_row_change();

drop trigger if exists checklists_audit_row_change on public.checklists;
create trigger checklists_audit_row_change after insert or update or delete on public.checklists
  for each row execute function public.audit_row_change();

drop trigger if exists validation_sessions_audit_row_change on public.validation_sessions;
create trigger validation_sessions_audit_row_change after insert or update or delete on public.validation_sessions
  for each row execute function public.audit_row_change();

drop trigger if exists reports_audit_row_change on public.reports;
create trigger reports_audit_row_change after insert or update or delete on public.reports
  for each row execute function public.audit_row_change();

drop trigger if exists species_references_audit_row_change on public.species_references;
create trigger species_references_audit_row_change after insert or update or delete on public.species_references
  for each row execute function public.audit_row_change();

drop trigger if exists species_growth_models_audit_row_change on public.species_growth_models;
create trigger species_growth_models_audit_row_change after insert or update or delete on public.species_growth_models
  for each row execute function public.audit_row_change();

drop trigger if exists processing_jobs_audit_row_change on public.processing_jobs;
create trigger processing_jobs_audit_row_change after insert or update or delete on public.processing_jobs
  for each row execute function public.audit_row_change();

drop trigger if exists tree_observations_audit_row_change on public.tree_observations;
create trigger tree_observations_audit_row_change after insert or update or delete on public.tree_observations
  for each row execute function public.audit_row_change();

drop trigger if exists annotation_projects_audit_row_change on public.annotation_projects;
create trigger annotation_projects_audit_row_change after insert or update or delete on public.annotation_projects
  for each row execute function public.audit_row_change();

drop trigger if exists annotation_items_audit_row_change on public.annotation_items;
create trigger annotation_items_audit_row_change after insert or update or delete on public.annotation_items
  for each row execute function public.audit_row_change();

drop trigger if exists annotation_objects_audit_row_change on public.annotation_objects;
create trigger annotation_objects_audit_row_change after insert or update or delete on public.annotation_objects
  for each row execute function public.audit_row_change();

drop trigger if exists annotation_reviews_audit_row_change on public.annotation_reviews;
create trigger annotation_reviews_audit_row_change after insert or update or delete on public.annotation_reviews
  for each row execute function public.audit_row_change();

drop trigger if exists ground_truth_records_audit_row_change on public.ground_truth_records;
create trigger ground_truth_records_audit_row_change after insert or update or delete on public.ground_truth_records
  for each row execute function public.audit_row_change();

drop trigger if exists annotation_exports_audit_row_change on public.annotation_exports;
create trigger annotation_exports_audit_row_change after insert or update or delete on public.annotation_exports
  for each row execute function public.audit_row_change();

drop trigger if exists captured_assets_audit_row_change on public.captured_assets;
create trigger captured_assets_audit_row_change after insert or update or delete on public.captured_assets
  for each row execute function public.audit_row_change();
