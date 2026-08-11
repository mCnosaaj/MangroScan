-- Direct job provenance makes dashboard/result counts independent of model-run
-- shape while preserving the existing model_run relationship.
alter table public.tree_observations
  add column if not exists processing_job_id uuid references public.processing_jobs on delete set null;

update public.tree_observations t
set processing_job_id=mr.processing_job_id
from public.model_runs mr
where mr.model_run_id=t.model_run_id
  and t.processing_job_id is null;

create index if not exists tree_observations_processing_job_idx
  on public.tree_observations(processing_job_id,created_at)
  where processing_job_id is not null;
