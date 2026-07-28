-- LEGACY ONLY. Superseded by the enterprise clean baseline.
-- Reliable AI classifier workflow for MangroScan annotation projects.
-- Run after 20260707000100_annotation_workflow.sql or after schema-v2.sql + seed-v2.sql.

begin;

create or replace function public.can_manage_annotations()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader', 'Field Validator', 'Environmental Specialist', 'Annotator', 'Reviewer') $$;

create or replace function public.can_train_models()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator', 'Researcher / Project Leader') $$;

create or replace function public.can_deploy_models()
returns boolean language sql security definer set search_path = public stable
as $$ select public.has_role('System Administrator') $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

alter table public.species_references
  add column if not exists label_class text not null default '',
  add column if not exists class_index integer,
  add column if not exists identifying_marks text[] not null default '{}',
  add column if not exists target_count integer not null default 400;

alter table public.annotation_projects
  add column if not exists updated_at timestamptz not null default now();

alter table public.annotation_items
  add column if not exists upload_source text not null default 'manual',
  add column if not exists gps_latitude numeric,
  add column if not exists gps_longitude numeric,
  add column if not exists updated_at timestamptz not null default now();

alter table public.annotation_objects
  add column if not exists bbox_format text not null default 'normalized',
  add column if not exists updated_at timestamptz not null default now();

alter table public.ground_truth_records
  add column if not exists evidence_image_url text;

alter table public.annotation_items drop constraint if exists annotation_items_status_check;
alter table public.annotation_items
  add constraint annotation_items_status_check
  check (status in ('queued', 'uploaded', 'in_progress', 'pending_review', 'review', 'approved', 'rejected'));

alter table public.annotation_items drop constraint if exists annotation_items_upload_source_check;
alter table public.annotation_items
  add constraint annotation_items_upload_source_check
  check (upload_source in ('manual', 'drone', 'orthomosaic_tile'));

alter table public.annotation_objects drop constraint if exists annotation_objects_bbox_format_check;
alter table public.annotation_objects
  add constraint annotation_objects_bbox_format_check
  check (bbox_format in ('normalized', 'pixel'));

alter table public.annotation_objects drop constraint if exists annotation_objects_review_status_check;
alter table public.annotation_objects
  add constraint annotation_objects_review_status_check
  check (review_status in ('seed', 'draft', 'pending_review', 'review', 'approved', 'rejected', 'corrected', 'ground_truth'));

alter table public.annotation_reviews drop constraint if exists annotation_reviews_decision_check;
alter table public.annotation_reviews
  add constraint annotation_reviews_decision_check
  check (decision in ('approved', 'rejected', 'corrected', 'needs_more_work', 'needs_correction'));

update public.annotation_objects object
set
  bbox = jsonb_build_object(
    'x', coalesce((object.bbox->>'x')::numeric, 0) / nullif(item.image_width, 0),
    'y', coalesce((object.bbox->>'y')::numeric, 0) / nullif(item.image_height, 0),
    'width', coalesce((object.bbox->>'width')::numeric, 0) / nullif(item.image_width, 0),
    'height', coalesce((object.bbox->>'height')::numeric, 0) / nullif(item.image_height, 0)
  ),
  bbox_format = 'normalized'
from public.annotation_items item
where object.item_id = item.id
  and object.bbox_format = 'normalized'
  and object.bbox ? 'width'
  and coalesce((object.bbox->>'width')::numeric, 0) > 1
  and item.image_width > 0
  and item.image_height > 0;

drop trigger if exists annotation_projects_set_updated_at on public.annotation_projects;
create trigger annotation_projects_set_updated_at before update on public.annotation_projects
  for each row execute function public.set_updated_at();

drop trigger if exists annotation_items_set_updated_at on public.annotation_items;
create trigger annotation_items_set_updated_at before update on public.annotation_items
  for each row execute function public.set_updated_at();

drop trigger if exists annotation_objects_set_updated_at on public.annotation_objects;
create trigger annotation_objects_set_updated_at before update on public.annotation_objects
  for each row execute function public.set_updated_at();

insert into public.species_references
  (scientific_name, common_name, local_name, label_class, class_index, identifying_marks, target_count, description, active)
values
  ('Avicennia marina','Grey mangrove','Bungalon / Api-api / Miapi','Avicennia marina',0,array['Pencil-like pneumatophores / breathing roots around the trunk, not stilt roots','Opposite, thick leaves: glossy green above and pale, silvery, or greyish underneath','Smooth light-grey to whitish bark that may flake in thin brittle pieces','Small white, cream, or golden-yellow flowers in small clusters','Open grey-green crown; often a pioneer on muddy intertidal flats','Best evidence: root field plus close-up of the pale leaf underside'],400,'Salt-tolerant pioneer species common on seaward margins.',true),
  ('Bruguiera gymnorhiza','Large-leafed orange mangrove','Pototan / Busain','Bruguiera gymnorhiza',1,array['Knee-like or looped breathing roots; short prop roots rather than tall stilt roots','Large glossy elliptic to obovate leaves, often 5-15 cm long','Solitary hanging flowers with pinkish-green to reddish-brown calyx and pale petals that brown with age','Turbinate fruit and straight spindle or cigar-shaped hypocotyl/propagule','Reddish-brown, light-brown, or grey-brown bark','Usually middle or inner mangrove zones, often on less exposed intertidal mud-flats or estuaries'],400,'Back-mangrove species found in less frequently inundated plots.',true),
  ('Rhizophora apiculata','Tall-stilt mangrove','Bakhaw lalaki','Rhizophora apiculata',2,array['Prominent stilt roots and aerial prop roots descending from trunk or branches','Opposite leathery leaves; close-ups should capture the leaf tip and leaf base','Long, pointed, cylindrical propagules / hypocotyls','Dark grey to brown bark on mature trunks','Common on wet muddy or silty tidal mangrove zones and channel edges','Can be confused with other Rhizophora; roots plus propagules are the strongest evidence'],400,'Dominant stilt-root species in protected tidal channels.',true),
  ('Sonneratia alba','Mangrove apple','Pagatpat','Sonneratia alba',3,array['Thick blunt or finger-like pneumatophores, usually stouter than Avicennia pencil roots','Rounded to obovate leaves on a seaward or creek-side crown','White flowers with many stamens, often with pinkish color at the base','Round, flattened, dark-green fruit that may reach about 5 cm long','Cracked to fissured brownish bark that can turn grey below the tidal mark','Common on sheltered sandy seashores, tidal creeks, and seaward mangrove edges'],400,'Fast-growing seaward species with pneumatophores.',true),
  ('Non-mangrove','Non-mangrove / background / unknown','Negative sample','Non-mangrove',4,array['Negative sample','Background vegetation','Incorrect object','Unknown object'],400,'Negative class for training background and non-target objects.',true)
on conflict (scientific_name) do update set
  common_name = excluded.common_name,
  local_name = excluded.local_name,
  label_class = excluded.label_class,
  class_index = excluded.class_index,
  identifying_marks = excluded.identifying_marks,
  target_count = excluded.target_count,
  description = excluded.description,
  active = excluded.active;

create table if not exists public.model_versions (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  version text not null,
  dataset_version text not null default '',
  model_type text not null default 'object_detection' check (model_type in ('object_detection', 'image_classification')),
  model_file_url text,
  status text not null default 'not_trained' check (status in ('not_trained', 'training', 'trained', 'validated', 'tested', 'production_ready', 'deployed', 'failed', 'not_reliable')),
  map50 numeric,
  precision numeric,
  recall numeric,
  f1_score numeric,
  confusion_matrix_url text,
  trained_at timestamptz,
  deployed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(model_name, version)
);

create table if not exists public.dataset_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.annotation_projects(id) on delete cascade,
  snapshot_name text not null,
  total_images integer not null default 0,
  total_annotations integer not null default 0,
  species_distribution_json jsonb not null default '{}'::jsonb,
  approved_count integer not null default 0,
  ground_truth_count integer not null default 0,
  export_yolo_url text,
  export_coco_url text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.training_runs (
  id uuid primary key default gen_random_uuid(),
  model_version_id uuid references public.model_versions(id) on delete set null,
  started_by uuid references public.profiles(id) on delete set null,
  dataset_snapshot_id uuid references public.dataset_snapshots(id) on delete set null,
  training_status text not null default 'queued' check (training_status in ('queued', 'running', 'blocked', 'completed', 'failed')),
  train_image_count integer not null default 0,
  valid_image_count integer not null default 0,
  test_image_count integer not null default 0,
  metrics_json jsonb not null default '{}'::jsonb,
  logs_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.prediction_results (
  id uuid primary key default gen_random_uuid(),
  image_id uuid references public.annotation_items(id) on delete set null,
  annotation_id uuid references public.annotation_objects(id) on delete set null,
  model_version_id uuid references public.model_versions(id) on delete set null,
  predicted_species_id uuid references public.species_references(id) on delete set null,
  confidence numeric not null default 0 check (confidence between 0 and 100),
  top3_predictions_json jsonb not null default '[]'::jsonb,
  detected_clues_json jsonb not null default '[]'::jsonb,
  needs_review boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.model_versions enable row level security;
alter table public.dataset_snapshots enable row level security;
alter table public.training_runs enable row level security;
alter table public.prediction_results enable row level security;

drop policy if exists "model_versions_select_authenticated" on public.model_versions;
drop policy if exists "model_versions_insert_trainers" on public.model_versions;
drop policy if exists "model_versions_update_deployers" on public.model_versions;
create policy "model_versions_select_authenticated" on public.model_versions for select to authenticated using (true);
create policy "model_versions_insert_trainers" on public.model_versions for insert to authenticated with check (public.can_train_models());
create policy "model_versions_update_deployers" on public.model_versions for update to authenticated using (public.can_train_models() or public.can_deploy_models()) with check (public.can_train_models() or public.can_deploy_models());

drop policy if exists "dataset_snapshots_select_authenticated" on public.dataset_snapshots;
drop policy if exists "dataset_snapshots_insert_trainers" on public.dataset_snapshots;
create policy "dataset_snapshots_select_authenticated" on public.dataset_snapshots for select to authenticated using (true);
create policy "dataset_snapshots_insert_trainers" on public.dataset_snapshots for insert to authenticated with check (public.can_train_models());

drop policy if exists "training_runs_select_authenticated" on public.training_runs;
drop policy if exists "training_runs_insert_trainers" on public.training_runs;
drop policy if exists "training_runs_update_trainers" on public.training_runs;
create policy "training_runs_select_authenticated" on public.training_runs for select to authenticated using (true);
create policy "training_runs_insert_trainers" on public.training_runs for insert to authenticated with check (public.can_train_models());
create policy "training_runs_update_trainers" on public.training_runs for update to authenticated using (public.can_train_models()) with check (public.can_train_models());

drop policy if exists "prediction_results_select_authenticated" on public.prediction_results;
drop policy if exists "prediction_results_insert_annotation_roles" on public.prediction_results;
create policy "prediction_results_select_authenticated" on public.prediction_results for select to authenticated using (true);
create policy "prediction_results_insert_annotation_roles" on public.prediction_results for insert to authenticated with check (public.can_manage_annotations());

drop policy if exists "captured_assets_insert_annotation_roles" on public.captured_assets;
drop policy if exists "captured_assets_update_annotation_roles" on public.captured_assets;
create policy "captured_assets_insert_annotation_roles" on public.captured_assets for insert to authenticated with check (public.can_manage_annotations());
create policy "captured_assets_update_annotation_roles" on public.captured_assets for update to authenticated using (public.can_manage_annotations()) with check (public.can_manage_annotations());

drop policy if exists "captured_assets_storage_insert_annotation_roles" on storage.objects;
drop policy if exists "captured_assets_storage_update_annotation_roles" on storage.objects;
create policy "captured_assets_storage_insert_annotation_roles" on storage.objects for insert to authenticated with check (bucket_id = 'captured-assets' and public.can_manage_annotations());
create policy "captured_assets_storage_update_annotation_roles" on storage.objects for update to authenticated using (bucket_id = 'captured-assets' and public.can_manage_annotations()) with check (bucket_id = 'captured-assets' and public.can_manage_annotations());

drop trigger if exists model_versions_audit_row_change on public.model_versions;
create trigger model_versions_audit_row_change after insert or update or delete on public.model_versions
  for each row execute function public.audit_row_change();
drop trigger if exists dataset_snapshots_audit_row_change on public.dataset_snapshots;
create trigger dataset_snapshots_audit_row_change after insert or update or delete on public.dataset_snapshots
  for each row execute function public.audit_row_change();
drop trigger if exists training_runs_audit_row_change on public.training_runs;
create trigger training_runs_audit_row_change after insert or update or delete on public.training_runs
  for each row execute function public.audit_row_change();
drop trigger if exists prediction_results_audit_row_change on public.prediction_results;
create trigger prediction_results_audit_row_change after insert or update or delete on public.prediction_results
  for each row execute function public.audit_row_change();

commit;
