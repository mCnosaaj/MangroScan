-- Complete four-family AI pipeline and administrator survey management.
-- Additive and safe for the clean 20260727 baseline.
alter table public.survey_sites
  add column if not exists country text,
  add column if not exists province text,
  add column if not exists city_municipality text,
  add column if not exists barangay text,
  add column if not exists area_hectares numeric(12,4),
  add column if not exists environment_type text,
  add column if not exists access_notes text,
  add column if not exists geometry_source text,
  add column if not exists deleted_at timestamptz;
alter table public.site_boundaries
  add column if not exists source text not null default 'manual',
  add column if not exists notes text;
alter table public.monitoring_plots
  add column if not exists area_square_meters numeric(12,2),
  add column if not exists description text;
alter table public.training_datasets add column if not exists description text;
alter table public.training_datasets drop constraint if exists training_datasets_dataset_type_check;
alter table public.training_datasets add constraint training_datasets_dataset_type_check
  check(dataset_type in('detection','classification','species','height','age'));

create table if not exists public.site_access_permissions (
  access_permission_id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.survey_sites on delete cascade,
  permit_title text not null, issuing_agency text not null, permit_number text,
  valid_from date, valid_until date, document_path text,
  status text not null default 'pending' check(status in('pending','approved','expired')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.media_assets (
  media_id uuid primary key default gen_random_uuid(),
  flight_session_id uuid not null references public.flight_sessions on delete cascade,
  sensor_id uuid references public.drone_sensors, file_name text not null, storage_path text not null,
  file_type text not null default 'image', mime_type text, captured_at timestamptz,
  capture_location geometry(Point,4326), altitude_m numeric(8,2), quality_score numeric(6,5),
  quality_status text not null default 'pending', metadata jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.sensor_datasets (
  sensor_dataset_id uuid primary key default gen_random_uuid(),
  flight_session_id uuid not null references public.flight_sessions on delete cascade,
  sensor_id uuid not null references public.drone_sensors, dataset_type text not null,
  file_name text not null, storage_path text not null, file_format text,
  spatial_reference text not null default 'EPSG:4326', quality_status text not null default 'pending',
  metadata jsonb not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.processing_jobs (
  processing_job_id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.survey_missions on delete cascade,
  flight_session_id uuid references public.flight_sessions,
  job_type text not null check(job_type in('image_quality','tree_detection','tree_counting','species_classification','height_estimation','age_approximation','photogrammetry','full_pipeline')),
  job_status text not null default 'queued' check(job_status in('queued','running','completed','failed')),
  input_summary jsonb not null default '{}', output_summary jsonb not null default '{}',
  started_at timestamptz, completed_at timestamptz, error_message text,
  created_by uuid not null references public.users, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.model_runs (
  model_run_id uuid primary key default gen_random_uuid(),
  processing_job_id uuid not null references public.processing_jobs on delete cascade,
  model_version_id uuid not null references public.ai_model_versions,
  run_type text not null check(run_type in('tree_detection','tree_counting','species_classification','height_estimation','age_approximation')),
  input_media_id uuid references public.media_assets, input_dataset_id uuid references public.sensor_datasets,
  parameters jsonb not null default '{}', run_status text not null default 'queued',
  started_at timestamptz, completed_at timestamptz, error_message text, output_summary jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists public.photogrammetry_products (
  product_id uuid primary key default gen_random_uuid(), mission_id uuid not null references public.survey_missions,
  processing_job_id uuid references public.processing_jobs, product_type text not null,
  file_name text not null, storage_path text not null, file_format text, resolution_cm_per_pixel numeric,
  spatial_reference text, bounding_geom geometry(Polygon,4326),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.mangrove_tree_entities (
  tree_entity_id uuid primary key default gen_random_uuid(), site_id uuid not null references public.survey_sites,
  persistent_tree_code text not null unique, first_detected_mission_id uuid references public.survey_missions,
  initial_location geometry(Point,4326) not null, current_status text not null default 'alive',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.tree_observations
  add column if not exists tree_entity_id uuid references public.mangrove_tree_entities,
  add column if not exists model_run_id uuid references public.model_runs,
  add column if not exists source_media_id uuid references public.media_assets,
  add column if not exists bounding_box jsonb,
  add column if not exists final_height_m numeric(8,2),
  add column if not exists final_estimated_age_years numeric(8,2);

create table if not exists public.species_classification_results (
  classification_result_id uuid primary key default gen_random_uuid(),
  tree_observation_id uuid not null references public.tree_observations on delete cascade,
  model_run_id uuid not null references public.model_runs,
  predicted_species_id uuid not null references public.mangrove_species,
  confidence_score numeric(6,5) not null check(confidence_score between 0 and 1),
  rank_no integer not null check(rank_no > 0), classification_basis jsonb not null default '{}',
  is_final boolean not null default false, validation_status text not null default 'unvalidated',
  corrected_species_id uuid references public.mangrove_species, created_at timestamptz not null default now(),
  unique(tree_observation_id,model_run_id,rank_no)
);
create table if not exists public.canopy_height_estimations (
  height_estimation_id uuid primary key default gen_random_uuid(),
  tree_observation_id uuid not null references public.tree_observations on delete cascade,
  model_run_id uuid references public.model_runs,
  method text not null check(method in('lidar','stereo_depth','photogrammetry','manual')),
  height_m numeric(8,2) not null check(height_m >= 0), confidence_score numeric(6,5),
  source_dataset_id uuid references public.sensor_datasets,
  source_product_id uuid references public.photogrammetry_products,
  is_final boolean not null default false, ground_truth_height_m numeric(8,2),
  error_m numeric(8,3), notes text, created_at timestamptz not null default now()
);
create table if not exists public.age_estimations (
  age_estimation_id uuid primary key default gen_random_uuid(),
  tree_observation_id uuid not null references public.tree_observations on delete cascade,
  model_run_id uuid references public.model_runs,
  growth_model_id uuid not null references public.species_growth_models,
  height_estimation_id uuid not null references public.canopy_height_estimations,
  estimated_age_years numeric(8,2) not null, min_age_years numeric(8,2), max_age_years numeric(8,2),
  confidence_score numeric(6,5), assumptions text not null, is_final boolean not null default false,
  ground_truth_age_years numeric(8,2), error_years numeric(8,3), created_at timestamptz not null default now()
);
create table if not exists public.tree_count_summaries (
  tree_count_summary_id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.survey_missions, site_id uuid not null references public.survey_sites,
  species_id uuid references public.mangrove_species, model_run_id uuid references public.model_runs,
  total_detected_trees integer not null, validated_tree_count integer not null default 0,
  estimated_density_per_hectare numeric(12,4), count_confidence_score numeric(6,5),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(mission_id,species_id)
);

alter table public.validation_matches add column if not exists age_error_years numeric;
alter table public.ai_models add constraint ai_models_four_family_check
  check(task_type in('tree_detector','species_classifier','height_estimator','age_estimator'));

insert into public.permissions(code,description) values
('site_access_permissions.read','View survey-site access records'),
('site_access_permissions.manage','Manage survey-site access records')
on conflict(code) do update set description=excluded.description;
with wanted(code) as (values
 ('survey_sites.read'),('survey_sites.manage'),('site_boundaries.read'),('site_boundaries.manage'),
 ('monitoring_plots.read'),('monitoring_plots.manage'),('site_access_permissions.read'),('site_access_permissions.manage'),
 ('dashboard.analytics.read'),('confidence_results.read'),('validation_sessions.read'),('accuracy_metrics.read'),('reports.read')
)
insert into public.role_permissions(role_id,permission_id)
select r.role_id,p.permission_id from public.roles r cross join wanted w join public.permissions p on p.code=w.code
where r.code='system_administrator' on conflict do nothing;

do $$ declare t text; begin foreach t in array array[
 'site_access_permissions','media_assets','sensor_datasets','processing_jobs','model_runs','photogrammetry_products',
 'mangrove_tree_entities','species_classification_results','canopy_height_estimations','age_estimations','tree_count_summaries'
] loop execute format('alter table public.%I enable row level security',t); end loop; end $$;
create policy ai_pipeline_read on public.processing_jobs for select to authenticated
  using(public.has_permission('dashboard.analytics.read') or public.has_permission('ai_models.read'));
create policy model_runs_read on public.model_runs for select to authenticated
  using(public.has_permission('dashboard.analytics.read') or public.has_permission('ai_models.read'));
create policy species_results_read on public.species_classification_results for select to authenticated using(public.has_permission('dashboard.analytics.read'));
create policy height_results_read on public.canopy_height_estimations for select to authenticated using(public.has_permission('dashboard.analytics.read'));
create policy age_results_read on public.age_estimations for select to authenticated using(public.has_permission('dashboard.analytics.read'));
create policy count_results_read on public.tree_count_summaries for select to authenticated using(public.has_permission('dashboard.analytics.read'));
create policy media_read on public.media_assets for select to authenticated using(public.has_permission('dashboard.analytics.read'));
create policy sensor_data_read on public.sensor_datasets for select to authenticated using(public.has_permission('dashboard.analytics.read'));
create policy products_read on public.photogrammetry_products for select to authenticated using(public.has_permission('dashboard.analytics.read'));
create policy tree_entities_read on public.mangrove_tree_entities for select to authenticated using(public.has_permission('dashboard.analytics.read'));
create policy site_access_read on public.site_access_permissions for select to authenticated using(public.has_permission('site_access_permissions.read'));
create policy site_access_manage on public.site_access_permissions for all to authenticated
  using(public.has_permission('site_access_permissions.manage')) with check(public.has_permission('site_access_permissions.manage'));

create index if not exists media_capture_gix on public.media_assets using gist(capture_location);
create index if not exists products_bounds_gix on public.photogrammetry_products using gist(bounding_geom);
create index if not exists tree_entities_location_gix on public.mangrove_tree_entities using gist(initial_location);
create index if not exists tree_observations_location_gix on public.tree_observations using gist(tree_location);
create index if not exists tree_observations_crown_gix on public.tree_observations using gist(crown_polygon);
