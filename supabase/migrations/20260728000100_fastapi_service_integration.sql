-- Register and operate the external MangroScan FastAPI inference service.
-- Credentials are encrypted by the Edge Function before storage and are never
-- exposed through an authenticated table policy or browser-facing RPC.

create table if not exists public.ai_services (
  service_id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  service_name text not null,
  base_url text not null,
  authentication_type text not null default 'X-API-Key'
    check (authentication_type = 'X-API-Key'),
  environment text not null default 'development'
    check (environment in ('development','staging','production')),
  enabled boolean not null default true,
  credential_ciphertext text not null,
  health_status text not null default 'unknown'
    check (health_status in ('unknown','online','degraded','offline')),
  service_version text,
  uptime_seconds numeric,
  models_loaded jsonb not null default '{}'::jsonb,
  last_health_check_at timestamptz,
  last_health_success_at timestamptz,
  last_health_failure_at timestamptz,
  last_health_error text,
  last_model_sync_at timestamptz,
  created_by uuid not null references public.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, service_name),
  unique (organization_id, base_url)
);

create table if not exists public.ai_service_capabilities (
  capability_id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.ai_services on delete cascade,
  capability_code text not null check (capability_code in (
    'detection.image','detection.video',
    'classification.image','classification.video',
    'analysis.image','analysis.video'
  )),
  endpoint_path text not null,
  enabled boolean not null default true,
  discovered_at timestamptz not null default now(),
  unique (service_id, capability_code)
);

alter table public.ai_models
  add column if not exists service_id uuid references public.ai_services on delete set null,
  add column if not exists external_name text,
  add column if not exists runtime text,
  add column if not exists input_size jsonb,
  add column if not exists supported_classes jsonb not null default '[]'::jsonb,
  add column if not exists deployment_metadata jsonb not null default '{}'::jsonb,
  add column if not exists last_synchronized_at timestamptz;

alter table public.ai_model_versions
  add column if not exists external_version text,
  add column if not exists runtime text,
  add column if not exists input_size jsonb,
  add column if not exists supported_classes jsonb not null default '[]'::jsonb,
  add column if not exists external_metadata jsonb not null default '{}'::jsonb,
  add column if not exists last_synchronized_at timestamptz;

alter table public.processing_jobs
  drop constraint if exists processing_jobs_job_status_check;
alter table public.processing_jobs
  add constraint processing_jobs_job_status_check
  check (job_status in ('queued','uploading','running','completed','failed','cancelled'));
alter table public.processing_jobs
  add column if not exists service_id uuid references public.ai_services,
  add column if not exists request_id text,
  add column if not exists capability text,
  add column if not exists endpoint_path text,
  add column if not exists media_type text check (media_type in ('image','video')),
  add column if not exists source_media_id uuid references public.media_assets,
  add column if not exists processing_time_ms numeric,
  add column if not exists annotated_output_path text,
  add column if not exists annotated_output_url text,
  add column if not exists response_metadata jsonb not null default '{}'::jsonb,
  add column if not exists error_code text;

create unique index if not exists processing_jobs_request_id_key
  on public.processing_jobs(request_id) where request_id is not null;
create index if not exists processing_jobs_service_created_idx
  on public.processing_jobs(service_id, created_at desc);

alter table public.model_runs
  add column if not exists service_id uuid references public.ai_services,
  add column if not exists request_id text,
  add column if not exists endpoint_path text,
  add column if not exists processing_time_ms numeric,
  add column if not exists response_metadata jsonb not null default '{}'::jsonb;

create table if not exists public.ai_inference_results (
  inference_result_id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  processing_job_id uuid not null references public.processing_jobs on delete cascade,
  model_run_id uuid references public.model_runs on delete set null,
  mission_id uuid not null references public.survey_missions on delete cascade,
  flight_session_id uuid not null references public.flight_sessions on delete cascade,
  source_media_id uuid references public.media_assets on delete set null,
  request_id text not null,
  capability text not null,
  media_type text not null check (media_type in ('image','video')),
  frame_number integer,
  detection_index integer,
  bounding_box jsonb,
  detection_confidence numeric(6,5) check (detection_confidence between 0 and 1),
  predicted_species_name text,
  species_confidence numeric(6,5) check (species_confidence between 0 and 1),
  validation_status text not null default 'unvalidated',
  result_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists ai_inference_results_job_idx
  on public.ai_inference_results(processing_job_id);
create index if not exists ai_inference_results_mission_idx
  on public.ai_inference_results(mission_id, created_at desc);
create index if not exists ai_inference_results_request_idx
  on public.ai_inference_results(request_id);

alter table public.tree_count_summaries
  add column if not exists processing_job_id uuid references public.processing_jobs on delete cascade;
alter table public.tree_count_summaries
  drop constraint if exists tree_count_summaries_mission_id_species_id_key;
create unique index if not exists tree_count_summaries_job_species_key
  on public.tree_count_summaries(processing_job_id, species_id)
  where processing_job_id is not null;

insert into public.permissions(code, description) values
  ('ai_services.read','View registered AI inference services and health'),
  ('ai_services.manage','Register services, rotate credentials, synchronize models, and change availability')
on conflict(code) do update set description=excluded.description;

with grants(role_code, permission_code) as (values
  ('system_administrator','ai_services.read'),
  ('system_administrator','ai_services.manage'),
  ('system_administrator','processing_jobs.create'),
  ('researcher','ai_services.read'),
  ('researcher','processing_jobs.create'),
  ('environmental_specialist','ai_services.read'),
  ('environmental_specialist','processing_jobs.create')
)
insert into public.role_permissions(role_id, permission_id)
select r.role_id, p.permission_id
from grants g
join public.roles r on r.code=g.role_code
join public.permissions p on p.code=g.permission_code
on conflict do nothing;

alter table public.ai_services enable row level security;
alter table public.ai_service_capabilities enable row level security;
alter table public.ai_inference_results enable row level security;

-- No direct authenticated policy is intentionally created for ai_services:
-- the credential column must only be read by the service-role Edge Function.
create policy ai_service_capabilities_read on public.ai_service_capabilities
for select to authenticated using (
  public.has_permission('ai_services.read')
  and exists (
    select 1 from public.ai_services s
    where s.service_id=ai_service_capabilities.service_id
      and s.organization_id=public.current_user_organization_id()
  )
);

create policy ai_inference_results_read on public.ai_inference_results
for select to authenticated using (
  organization_id=public.current_user_organization_id()
  and (
    public.has_permission('dashboard.analytics.read')
    or public.has_permission('processing_jobs.read')
  )
);

create trigger ai_services_updated_at before update on public.ai_services
for each row execute function public.set_updated_at();

create trigger ai_service_capabilities_audit after insert or update or delete on public.ai_service_capabilities
for each row execute function public.audit_row_change('capability_id');
create trigger processing_jobs_fastapi_audit after insert or update or delete on public.processing_jobs
for each row execute function public.audit_row_change('processing_job_id');
create trigger model_runs_fastapi_audit after insert or update or delete on public.model_runs
for each row execute function public.audit_row_change('model_run_id');
create trigger ai_inference_results_audit after insert or update or delete on public.ai_inference_results
for each row execute function public.audit_row_change('inference_result_id');

drop policy if exists ai_pipeline_read on public.processing_jobs;
create policy ai_pipeline_read on public.processing_jobs for select to authenticated
using (
  (public.has_permission('dashboard.analytics.read') or public.has_permission('ai_models.read') or public.has_permission('processing_jobs.read'))
  and exists (
    select 1 from public.survey_missions m
    where m.mission_id=processing_jobs.mission_id
      and m.organization_id=public.current_user_organization_id()
  )
);

drop policy if exists model_runs_read on public.model_runs;
create policy model_runs_read on public.model_runs for select to authenticated
using (
  (public.has_permission('dashboard.analytics.read') or public.has_permission('ai_models.read') or public.has_permission('processing_jobs.read'))
  and exists (
    select 1 from public.processing_jobs j
    join public.survey_missions m on m.mission_id=j.mission_id
    where j.processing_job_id=model_runs.processing_job_id
      and m.organization_id=public.current_user_organization_id()
  )
);
