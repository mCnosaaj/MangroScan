-- Additive administration dashboard schema and secure aggregate RPC.
-- Safe for the clean enterprise baseline. Rollback requires exporting and dropping
-- training_dataset_items, training_datasets, then the dashboard function.
create table if not exists public.training_datasets (
  training_dataset_id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(organization_id),
  dataset_name text not null,
  dataset_type text not null check (dataset_type in ('detection','classification','height','age')),
  version_label text not null,
  source text not null default 'application',
  status text not null default 'draft' check (status in ('draft','review','ready','blocked','archived')),
  required_approved_items integer not null default 1 check (required_approved_items > 0),
  created_by uuid references public.users(user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, dataset_name, version_label)
);

create table if not exists public.training_dataset_items (
  training_dataset_item_id uuid primary key default gen_random_uuid(),
  training_dataset_id uuid not null references public.training_datasets(training_dataset_id) on delete cascade,
  species_id uuid references public.mangrove_species(species_id),
  storage_path text not null,
  content_hash text,
  review_status text not null default 'pending' check (review_status in ('pending','reviewed','approved','rejected')),
  dataset_split text not null default 'unassigned' check (dataset_split in ('train','validation','test','unassigned')),
  review_notes text,
  reviewed_by uuid references public.users(user_id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (training_dataset_id, storage_path)
);

alter table public.ai_models add column if not exists framework text;
alter table public.ai_model_versions add column if not exists training_dataset_id uuid references public.training_datasets(training_dataset_id);
alter table public.ai_model_versions add column if not exists accuracy numeric(6,5) check (accuracy between 0 and 1);
alter table public.ai_model_versions add column if not exists precision_score numeric(6,5) check (precision_score between 0 and 1);
alter table public.ai_model_versions add column if not exists recall_score numeric(6,5) check (recall_score between 0 and 1);
alter table public.ai_model_versions add column if not exists f1_score numeric(6,5) check (f1_score between 0 and 1);
alter table public.ai_model_versions add column if not exists rmse numeric check (rmse >= 0);

create index if not exists training_dataset_items_dataset_idx on public.training_dataset_items(training_dataset_id);
create index if not exists training_dataset_items_split_idx on public.training_dataset_items(training_dataset_id,dataset_split);
create index if not exists training_dataset_items_review_idx on public.training_dataset_items(training_dataset_id,review_status);
create unique index if not exists training_dataset_items_hash_idx
  on public.training_dataset_items(training_dataset_id,content_hash) where content_hash is not null;

drop trigger if exists training_datasets_updated_at on public.training_datasets;
create trigger training_datasets_updated_at before update on public.training_datasets
for each row execute function public.set_updated_at();
drop trigger if exists training_dataset_items_updated_at on public.training_dataset_items;
create trigger training_dataset_items_updated_at before update on public.training_dataset_items
for each row execute function public.set_updated_at();
drop trigger if exists training_datasets_audit on public.training_datasets;
create trigger training_datasets_audit after insert or update or delete on public.training_datasets
for each row execute function public.audit_row_change('training_dataset_id');
drop trigger if exists training_dataset_items_audit on public.training_dataset_items;
create trigger training_dataset_items_audit after insert or update or delete on public.training_dataset_items
for each row execute function public.audit_row_change('training_dataset_item_id');

alter table public.training_datasets enable row level security;
alter table public.training_dataset_items enable row level security;
revoke all on public.training_datasets, public.training_dataset_items from anon;
create policy training_datasets_admin_read on public.training_datasets for select to authenticated
using (organization_id=public.current_user_organization_id() and public.has_permission('ai_models.read'));
create policy training_datasets_admin_manage on public.training_datasets for all to authenticated
using (organization_id=public.current_user_organization_id() and public.has_permission('ai_models.manage'))
with check (organization_id=public.current_user_organization_id() and public.has_permission('ai_models.manage'));
create policy training_items_admin_read on public.training_dataset_items for select to authenticated
using (public.has_permission('ai_models.read') and exists (
  select 1 from public.training_datasets d where d.training_dataset_id=training_dataset_items.training_dataset_id
  and d.organization_id=public.current_user_organization_id()
));
create policy training_items_admin_manage on public.training_dataset_items for all to authenticated
using (public.has_permission('ai_models.manage') and exists (
  select 1 from public.training_datasets d where d.training_dataset_id=training_dataset_items.training_dataset_id
  and d.organization_id=public.current_user_organization_id()
))
with check (public.has_permission('ai_models.manage') and exists (
  select 1 from public.training_datasets d where d.training_dataset_id=training_dataset_items.training_dataset_id
  and d.organization_id=public.current_user_organization_id()
));

create or replace function public.get_admin_dashboard_snapshot() returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  if not public.has_role('system_administrator') or not public.has_permission('ai_models.read') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  with dataset_stats as (
    select d.training_dataset_id,d.dataset_name,d.dataset_type,d.version_label,d.status,d.updated_at,
      count(i.*)::int total,
      count(*) filter(where i.review_status='approved')::int approved,
      count(*) filter(where i.review_status='pending')::int pending,
      count(*) filter(where i.review_status='rejected')::int rejected,
      count(*) filter(where i.dataset_split='train')::int train,
      count(*) filter(where i.dataset_split='validation')::int validation,
      count(*) filter(where i.dataset_split='test')::int test,
      count(*) filter(where i.dataset_split='unassigned')::int unassigned
    from public.training_datasets d left join public.training_dataset_items i using(training_dataset_id)
    where d.organization_id=public.current_user_organization_id()
    group by d.training_dataset_id
  ), model_stats as (
    select m.model_id,m.name,m.task_type,v.version_id,v.version,v.status,v.accuracy,
      v.precision_score,v.recall_score,v.f1_score,v.rmse,v.created_at
    from public.ai_models m left join public.ai_model_versions v using(model_id)
    where m.organization_id=public.current_user_organization_id()
  )
  select jsonb_build_object(
    'models',jsonb_build_object(
      'active',(select count(*) from public.ai_models where organization_id=public.current_user_organization_id() and status='active'),
      'deployed',(select count(*) from model_stats where status='deployed'),
      'undeployed',(select count(*) from public.ai_models m where m.organization_id=public.current_user_organization_id() and not exists(select 1 from public.ai_model_versions v where v.model_id=m.model_id and v.status='deployed')),
      'latestVersion',(select version from model_stats where status='deployed' order by created_at desc limit 1),
      'bestAccuracy',(select max(accuracy) from model_stats where status='deployed'),
      'averageF1',(select avg(f1_score) from model_stats where status='deployed'),
      'missingMetrics',(select count(*) from model_stats where version_id is not null and accuracy is null and f1_score is null and rmse is null)
    ),
    'datasets',jsonb_build_object(
      'ready',(select count(*) from dataset_stats where status='ready'),
      'review',(select count(*) from dataset_stats where status in('draft','review')),
      'blocked',(select count(*) from dataset_stats where status='blocked' or rejected>0),
      'approvedItems',(select coalesce(sum(approved),0) from dataset_stats)
    ),
    'datasetRows',coalesce((select jsonb_agg(jsonb_build_object(
      'id',training_dataset_id,'name',dataset_name,'type',dataset_type,'version',version_label,
      'total',total,'approved',approved,'pending',pending,'rejected',rejected,'train',train,
      'validation',validation,'test',test,'unassigned',unassigned,'status',
      case when rejected>0 or approved=0 then 'blocked' when pending>0 or unassigned>0 then 'needs_review' else status end
    ) order by updated_at desc) from dataset_stats),'[]'::jsonb),
    'modelRows',coalesce((select jsonb_agg(jsonb_build_object(
      'id',version_id,'model',name,'type',task_type,'version',version,'deployed',status='deployed',
      'accuracy',accuracy,'precision',precision_score,'recall',recall_score,'f1',f1_score,'rmse',rmse,'createdAt',created_at
    ) order by created_at desc) from model_stats where version_id is not null),'[]'::jsonb),
    'activity',coalesce((select jsonb_agg(jsonb_build_object(
      'id',audit_id::text,'at',occurred_at,'actor',coalesce(left(actor_user_id::text,8),'System'),
      'action',action,'module',table_name,'record',coalesce(record_id,'')
    ) order by occurred_at desc) from (select * from public.audit_logs order by occurred_at desc limit 8) a),'[]'::jsonb)
  ) into result;
  return result;
end $$;
grant execute on function public.get_admin_dashboard_snapshot() to authenticated;
