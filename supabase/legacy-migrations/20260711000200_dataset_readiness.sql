-- LEGACY ONLY. Superseded by the enterprise clean baseline.
-- Dataset curation, leakage-safe split assignment, and model evaluation records.
begin;
alter table public.mangrove_dataset_images
  add column if not exists observation_key text,
  add column if not exists dataset_split text check (dataset_split in ('train','valid','test')),
  add column if not exists quality_status text not null default 'unchecked' check (quality_status in ('unchecked','passed','warning','failed')),
  add column if not exists quality_notes text not null default '',
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewer_notes text not null default '';
create index if not exists mangrove_dataset_split_idx on public.mangrove_dataset_images(species_label,dataset_split,verification_status);
create table if not exists public.mangrove_dataset_snapshots (
 id uuid primary key default gen_random_uuid(), snapshot_name text not null unique, manifest jsonb not null default '[]'::jsonb,
 image_count integer not null default 0, training_ready_count integer not null default 0,
 created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now()
);
create table if not exists public.mangrove_model_evaluations (
 id uuid primary key default gen_random_uuid(), snapshot_id uuid references public.mangrove_dataset_snapshots(id) on delete set null,
 model_name text not null, model_version text not null, endpoint_url text, status text not null default 'not_configured' check (status in ('not_configured','training','evaluating','ready','failed')),
 top1_accuracy numeric, macro_f1 numeric, precision_macro numeric, recall_macro numeric, confusion_matrix jsonb not null default '{}'::jsonb,
 notes text not null default '', created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(), unique(model_name,model_version)
);
alter table public.mangrove_dataset_snapshots enable row level security;
alter table public.mangrove_model_evaluations enable row level security;
create policy "mangrove_snapshots_read" on public.mangrove_dataset_snapshots for select to authenticated using (true);
create policy "mangrove_snapshots_admin_write" on public.mangrove_dataset_snapshots for all to authenticated using (public.has_role('System Administrator')) with check (public.has_role('System Administrator'));
create policy "mangrove_evaluations_read" on public.mangrove_model_evaluations for select to authenticated using (true);
create policy "mangrove_evaluations_admin_write" on public.mangrove_model_evaluations for all to authenticated using (public.has_role('System Administrator')) with check (public.has_role('System Administrator'));
commit;
