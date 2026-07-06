-- Persist AI processing jobs and tree observations for existing projects.
-- Run after security-hardening.sql so role helpers, created_by guards, and
-- audit trigger helpers are available.

begin;

create or replace function public.can_manage_ai_results()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader', 'Field Validator', 'Environmental Specialist') $$;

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
drop policy if exists "processing_jobs_select_authenticated" on public.processing_jobs;
drop policy if exists "processing_jobs_insert_authenticated" on public.processing_jobs;
drop policy if exists "processing_jobs_update_authenticated" on public.processing_jobs;
drop policy if exists "processing_jobs_delete_authenticated" on public.processing_jobs;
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
drop policy if exists "tree_observations_select_authenticated" on public.tree_observations;
drop policy if exists "tree_observations_insert_authenticated" on public.tree_observations;
drop policy if exists "tree_observations_update_authenticated" on public.tree_observations;
drop policy if exists "tree_observations_delete_authenticated" on public.tree_observations;
create policy "tree_observations_select_authenticated" on public.tree_observations for select to authenticated using (true);
create policy "tree_observations_insert_authenticated" on public.tree_observations for insert to authenticated with check (public.can_manage_ai_results());
create policy "tree_observations_update_authenticated" on public.tree_observations for update to authenticated using (public.can_manage_ai_results()) with check (public.can_manage_ai_results());
create policy "tree_observations_delete_authenticated" on public.tree_observations for delete to authenticated using (public.can_manage_ai_results());

drop trigger if exists tree_observations_set_created_by on public.tree_observations;
create trigger tree_observations_set_created_by
  before insert or update on public.tree_observations
  for each row execute function public.set_created_by_from_auth();

drop trigger if exists processing_jobs_audit_row_change on public.processing_jobs;
create trigger processing_jobs_audit_row_change after insert or update or delete on public.processing_jobs
  for each row execute function public.audit_row_change();

drop trigger if exists tree_observations_audit_row_change on public.tree_observations;
create trigger tree_observations_audit_row_change after insert or update or delete on public.tree_observations
  for each row execute function public.audit_row_change();

commit;
