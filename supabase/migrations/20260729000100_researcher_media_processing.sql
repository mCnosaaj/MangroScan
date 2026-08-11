-- Researcher workspace for processing mobile-captured media through the trusted
-- MangroScan AI Edge Function. Mobile uploads remain canonical in media_assets
-- and the private media-assets bucket.

insert into public.permissions(code, description) values
  ('media_assets.read', 'View captured media for accessible missions'),
  ('media_assets.process', 'Submit captured media for AI processing and retry failed jobs')
on conflict(code) do update set description=excluded.description;

with grants(role_code, permission_code) as (values
  ('researcher', 'media_assets.read'),
  ('researcher', 'media_assets.process'),
  ('environmental_specialist', 'media_assets.read'),
  ('system_administrator', 'media_assets.read')
)
insert into public.role_permissions(role_id, permission_id)
select r.role_id, p.permission_id
from grants g
join public.roles r on r.code=g.role_code
join public.permissions p on p.code=g.permission_code
on conflict do nothing;

update public.media_assets
set processing_status=case processing_status
  when 'processed' then 'completed'
  when 'processing_failed' then 'failed'
  else processing_status
end
where processing_status in ('processed', 'processing_failed');

alter table public.media_assets
  drop constraint if exists media_assets_processing_status_check;
alter table public.media_assets
  add constraint media_assets_processing_status_check
  check(processing_status in(
    'ready_for_processing', 'queued', 'processing', 'completed',
    'failed', 'needs_review', 'validated'
  ));

alter table public.processing_jobs
  add column if not exists attempt_number integer not null default 1,
  add column if not exists retry_of_job_id uuid references public.processing_jobs(processing_job_id) on delete set null,
  add column if not exists result_persistence_status text not null default 'pending',
  add column if not exists persistence_error text;

alter table public.processing_jobs
  drop constraint if exists processing_jobs_attempt_number_check;
alter table public.processing_jobs
  add constraint processing_jobs_attempt_number_check check(attempt_number > 0);
alter table public.processing_jobs
  drop constraint if exists processing_jobs_result_persistence_status_check;
alter table public.processing_jobs
  add constraint processing_jobs_result_persistence_status_check
  check(result_persistence_status in('pending', 'completed', 'failed'));

create index if not exists processing_jobs_source_history_idx
  on public.processing_jobs(source_media_id, created_at desc)
  where source_media_id is not null;
create unique index if not exists processing_jobs_one_active_per_media
  on public.processing_jobs(source_media_id)
  where source_media_id is not null and job_status in('queued', 'uploading', 'running');

alter table public.tree_observations alter column tree_location drop not null;
alter table public.tree_observations
  add column if not exists frame_number integer,
  add column if not exists detection_index integer,
  add column if not exists request_id text;
create unique index if not exists tree_observations_run_frame_detection_key
  on public.tree_observations(model_run_id, coalesce(frame_number, -1), coalesce(detection_index, -1))
  where model_run_id is not null and request_id is not null;

alter table public.species_classification_results
  add column if not exists predicted_species_name text;
alter table public.species_classification_results
  alter column predicted_species_id drop not null;
alter table public.species_classification_results
  drop constraint if exists species_classification_prediction_present;
alter table public.species_classification_results
  add constraint species_classification_prediction_present
  check(predicted_species_id is not null or nullif(btrim(predicted_species_name), '') is not null);

alter table public.ai_inference_results
  add column if not exists tree_observation_id uuid references public.tree_observations on delete set null,
  add column if not exists classification_result_id uuid references public.species_classification_results on delete set null;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values(
  'ai-results',
  'ai-results',
  false,
  5368709120,
  array[
    'image/jpeg', 'image/png', 'image/tiff', 'image/webp',
    'video/mp4', 'video/quicktime', 'video/webm'
  ]
)
on conflict(id) do update set
  public=false,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.can_access_media_asset(p_media uuid)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select exists(
    select 1
    from public.media_assets a
    join public.flight_sessions f on f.flight_session_id=a.flight_session_id
    join public.survey_missions m on m.mission_id=f.mission_id
    where a.media_id=p_media
      and m.organization_id=public.current_user_organization_id()
      and (
        (
          public.has_permission('media_assets.read')
          and public.can_view_mission(m.mission_id)
        )
        or a.uploaded_by=public.current_app_user_id()
        or public.owns_flight(f.flight_session_id)
      )
  )
$$;

create or replace function public.can_access_media_storage_path(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path=public,storage
as $$
declare
  v_parts text[];
  v_mission uuid;
begin
  if auth.uid() is null or public.current_app_user_id() is null then
    return false;
  end if;
  v_parts:=storage.foldername(p_name);
  if coalesce(array_length(v_parts, 1), 0)<4 then
    return false;
  end if;
  if v_parts[4]=auth.uid()::text then
    return true;
  end if;
  if v_parts[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    return false;
  end if;
  v_mission:=v_parts[2]::uuid;
  return public.has_permission('media_assets.read')
    and exists(
      select 1 from public.survey_missions m
      where m.mission_id=v_mission
        and m.organization_id=public.current_user_organization_id()
        and public.can_view_mission(m.mission_id)
    );
exception when others then
  return false;
end
$$;

revoke all on function public.can_access_media_asset(uuid) from public,anon;
revoke all on function public.can_access_media_storage_path(text) from public,anon;
grant execute on function public.can_access_media_asset(uuid) to authenticated;
grant execute on function public.can_access_media_storage_path(text) to authenticated;

drop policy if exists media_read on public.media_assets;
drop policy if exists mobile_media_read on public.media_assets;
drop policy if exists researcher_media_read on public.media_assets;
create policy researcher_media_read
on public.media_assets for select to authenticated
using(public.can_access_media_asset(media_id));

drop policy if exists storage_mobile_media_read on storage.objects;
drop policy if exists researcher_media_storage_read on storage.objects;
create policy researcher_media_storage_read
on storage.objects for select to authenticated
using(
  bucket_id='media-assets'
  and public.can_access_media_storage_path(name)
);

drop policy if exists researcher_ai_result_storage_read on storage.objects;
create policy researcher_ai_result_storage_read
on storage.objects for select to authenticated
using(
  bucket_id='ai-results'
  and public.can_access_media_storage_path(name)
);

drop policy if exists ai_pipeline_read on public.processing_jobs;
create policy ai_pipeline_read on public.processing_jobs for select to authenticated
using(
  (
    public.has_permission('processing_jobs.read')
    or public.has_permission('media_assets.read')
    or public.has_permission('ai_models.read')
  )
  and exists(
    select 1
    from public.survey_missions m
    where m.mission_id=processing_jobs.mission_id
      and m.organization_id=public.current_user_organization_id()
      and (
        public.has_role('system_administrator')
        or public.can_view_mission(m.mission_id)
      )
  )
);

drop policy if exists model_runs_read on public.model_runs;
create policy model_runs_read on public.model_runs for select to authenticated
using(
  exists(
    select 1
    from public.processing_jobs j
    where j.processing_job_id=model_runs.processing_job_id
      and (
        public.has_permission('processing_jobs.read')
        or public.has_permission('media_assets.read')
        or public.has_permission('ai_models.read')
      )
      and exists(
        select 1 from public.survey_missions m
        where m.mission_id=j.mission_id
          and m.organization_id=public.current_user_organization_id()
          and (
            public.has_role('system_administrator')
            or public.can_view_mission(m.mission_id)
          )
      )
  )
);

drop policy if exists ai_inference_results_read on public.ai_inference_results;
create policy ai_inference_results_read on public.ai_inference_results
for select to authenticated using(
  organization_id=public.current_user_organization_id()
  and (
    public.has_permission('processing_jobs.read')
    or public.has_permission('media_assets.read')
  )
  and (
    public.has_role('system_administrator')
    or public.can_view_mission(mission_id)
  )
);
