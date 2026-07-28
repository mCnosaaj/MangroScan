-- LEGACY ONLY. Superseded by the enterprise clean baseline.
-- Annotation workflow for existing MangroScan Supabase projects.
-- Run after schema-v2.sql, security-hardening.sql, and ai-results-persistence.sql.

begin;

create or replace function public.can_manage_annotations()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader', 'Field Validator', 'Environmental Specialist') $$;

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

create table if not exists public.annotation_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.annotation_projects(id) on delete cascade,
  asset_id uuid references public.captured_assets(id) on delete set null,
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

create table if not exists public.ground_truth_records (
  id uuid primary key default gen_random_uuid(),
  validation_session_id text references public.validation_sessions(id) on delete set null,
  tree_observation_id text references public.tree_observations(id) on delete set null,
  annotation_object_id uuid references public.annotation_objects(id) on delete set null,
  asset_id uuid references public.captured_assets(id) on delete set null,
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

alter table public.annotation_projects enable row level security;
alter table public.annotation_items enable row level security;
alter table public.annotation_objects enable row level security;
alter table public.annotation_reviews enable row level security;
alter table public.ground_truth_records enable row level security;
alter table public.annotation_exports enable row level security;

drop policy if exists "annotation_projects_select_authenticated" on public.annotation_projects;
drop policy if exists "annotation_projects_insert_role_managed" on public.annotation_projects;
drop policy if exists "annotation_projects_update_role_managed" on public.annotation_projects;
drop policy if exists "annotation_projects_delete_role_managed" on public.annotation_projects;
create policy "annotation_projects_select_authenticated" on public.annotation_projects for select to authenticated using (true);
create policy "annotation_projects_insert_role_managed" on public.annotation_projects for insert to authenticated with check (public.can_manage_annotations());
create policy "annotation_projects_update_role_managed" on public.annotation_projects for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "annotation_projects_delete_role_managed" on public.annotation_projects for delete to authenticated using (public.can_manage_annotations());

drop policy if exists "annotation_items_select_authenticated" on public.annotation_items;
drop policy if exists "annotation_items_insert_role_managed" on public.annotation_items;
drop policy if exists "annotation_items_update_role_managed" on public.annotation_items;
drop policy if exists "annotation_items_delete_role_managed" on public.annotation_items;
create policy "annotation_items_select_authenticated" on public.annotation_items for select to authenticated using (true);
create policy "annotation_items_insert_role_managed" on public.annotation_items for insert to authenticated with check (public.can_manage_annotations());
create policy "annotation_items_update_role_managed" on public.annotation_items for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "annotation_items_delete_role_managed" on public.annotation_items for delete to authenticated using (public.can_manage_annotations());

drop policy if exists "annotation_objects_select_authenticated" on public.annotation_objects;
drop policy if exists "annotation_objects_insert_role_managed" on public.annotation_objects;
drop policy if exists "annotation_objects_update_role_managed" on public.annotation_objects;
drop policy if exists "annotation_objects_delete_role_managed" on public.annotation_objects;
create policy "annotation_objects_select_authenticated" on public.annotation_objects for select to authenticated using (true);
create policy "annotation_objects_insert_role_managed" on public.annotation_objects for insert to authenticated with check (public.can_manage_annotations());
create policy "annotation_objects_update_role_managed" on public.annotation_objects for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "annotation_objects_delete_role_managed" on public.annotation_objects for delete to authenticated using (public.can_manage_annotations());

drop policy if exists "annotation_reviews_select_authenticated" on public.annotation_reviews;
drop policy if exists "annotation_reviews_insert_role_managed" on public.annotation_reviews;
drop policy if exists "annotation_reviews_update_role_managed" on public.annotation_reviews;
drop policy if exists "annotation_reviews_delete_role_managed" on public.annotation_reviews;
create policy "annotation_reviews_select_authenticated" on public.annotation_reviews for select to authenticated using (true);
create policy "annotation_reviews_insert_role_managed" on public.annotation_reviews for insert to authenticated with check (public.can_manage_annotations());
create policy "annotation_reviews_update_role_managed" on public.annotation_reviews for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "annotation_reviews_delete_role_managed" on public.annotation_reviews for delete to authenticated using (public.can_manage_annotations());

drop policy if exists "ground_truth_records_select_authenticated" on public.ground_truth_records;
drop policy if exists "ground_truth_records_insert_role_managed" on public.ground_truth_records;
drop policy if exists "ground_truth_records_update_role_managed" on public.ground_truth_records;
drop policy if exists "ground_truth_records_delete_role_managed" on public.ground_truth_records;
create policy "ground_truth_records_select_authenticated" on public.ground_truth_records for select to authenticated using (true);
create policy "ground_truth_records_insert_role_managed" on public.ground_truth_records for insert to authenticated with check (public.can_manage_annotations());
create policy "ground_truth_records_update_role_managed" on public.ground_truth_records for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "ground_truth_records_delete_role_managed" on public.ground_truth_records for delete to authenticated using (public.can_manage_annotations());

drop policy if exists "annotation_exports_select_authenticated" on public.annotation_exports;
drop policy if exists "annotation_exports_insert_role_managed" on public.annotation_exports;
drop policy if exists "annotation_exports_update_role_managed" on public.annotation_exports;
drop policy if exists "annotation_exports_delete_role_managed" on public.annotation_exports;
create policy "annotation_exports_select_authenticated" on public.annotation_exports for select to authenticated using (true);
create policy "annotation_exports_insert_role_managed" on public.annotation_exports for insert to authenticated with check (public.can_manage_annotations());
create policy "annotation_exports_update_role_managed" on public.annotation_exports for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());
create policy "annotation_exports_delete_role_managed" on public.annotation_exports for delete to authenticated using (public.can_manage_annotations());

drop trigger if exists annotation_projects_set_created_by on public.annotation_projects;
create trigger annotation_projects_set_created_by before insert or update on public.annotation_projects
  for each row execute function public.set_created_by_from_auth();
drop trigger if exists annotation_items_set_created_by on public.annotation_items;
create trigger annotation_items_set_created_by before insert or update on public.annotation_items
  for each row execute function public.set_created_by_from_auth();
drop trigger if exists annotation_objects_set_created_by on public.annotation_objects;
create trigger annotation_objects_set_created_by before insert or update on public.annotation_objects
  for each row execute function public.set_created_by_from_auth();
drop trigger if exists annotation_reviews_set_created_by on public.annotation_reviews;
create trigger annotation_reviews_set_created_by before insert or update on public.annotation_reviews
  for each row execute function public.set_created_by_from_auth();
drop trigger if exists ground_truth_records_set_created_by on public.ground_truth_records;
create trigger ground_truth_records_set_created_by before insert or update on public.ground_truth_records
  for each row execute function public.set_created_by_from_auth();
drop trigger if exists annotation_exports_set_created_by on public.annotation_exports;
create trigger annotation_exports_set_created_by before insert or update on public.annotation_exports
  for each row execute function public.set_created_by_from_auth();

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

commit;
