-- LEGACY ONLY. Superseded by the enterprise clean baseline.
-- Single-label mangrove image-classification dataset. Apply after schema-v2.sql.
begin;
create table if not exists public.mangrove_dataset_images (
 id uuid primary key default gen_random_uuid(),
 species_label text not null check (species_label in ('rhizophora_apiculata','avicennia_marina','sonneratia_caseolaris')),
 image_url text, storage_path text unique,
 source_type text not null check (source_type in ('source_candidate','self_collected','licensed_source')),
 source_page_url text not null default '', original_image_url text not null default '', photographer text not null default '',
 attribution text not null default '', license_type text not null default '', license_status text not null default '',
 visible_feature text not null check (visible_feature in ('leaf','root','bark','flower','fruit_propagule','whole_tree','other')),
 verification_status text not null default 'pending' check (verification_status in ('pending','verified','rejected','uncertain')),
 notes text not null default '', image_hash text unique, uploaded_through_app boolean not null default false,
 created_by uuid references public.profiles(id) on delete set null, reviewed_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint app_upload_has_storage check (not uploaded_through_app or storage_path is not null)
);
create index if not exists mangrove_dataset_species_status_idx on public.mangrove_dataset_images(species_label,verification_status);
alter table public.mangrove_dataset_images enable row level security;
drop policy if exists "mangrove_dataset_read" on public.mangrove_dataset_images;
drop policy if exists "mangrove_dataset_admin_insert" on public.mangrove_dataset_images;
drop policy if exists "mangrove_dataset_admin_update" on public.mangrove_dataset_images;
drop policy if exists "mangrove_dataset_admin_delete" on public.mangrove_dataset_images;
create policy "mangrove_dataset_read" on public.mangrove_dataset_images for select to authenticated using (true);
create policy "mangrove_dataset_admin_insert" on public.mangrove_dataset_images for insert to authenticated with check (public.has_role('System Administrator'));
create policy "mangrove_dataset_admin_update" on public.mangrove_dataset_images for update to authenticated using (public.has_role('System Administrator')) with check (public.has_role('System Administrator'));
create policy "mangrove_dataset_admin_delete" on public.mangrove_dataset_images for delete to authenticated using (public.has_role('System Administrator') and uploaded_through_app);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('mangrove-dataset','mangrove-dataset',false,15728640,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "mangrove_dataset_storage_read" on storage.objects; drop policy if exists "mangrove_dataset_storage_insert" on storage.objects; drop policy if exists "mangrove_dataset_storage_delete" on storage.objects;
create policy "mangrove_dataset_storage_read" on storage.objects for select to authenticated using (bucket_id='mangrove-dataset');
create policy "mangrove_dataset_storage_insert" on storage.objects for insert to authenticated with check (bucket_id='mangrove-dataset' and public.has_role('System Administrator') and (storage.foldername(name))[1]=auth.uid()::text);
create policy "mangrove_dataset_storage_delete" on storage.objects for delete to authenticated using (bucket_id='mangrove-dataset' and public.has_role('System Administrator'));
insert into public.mangrove_dataset_images(species_label,source_type,source_page_url,attribution,license_type,license_status,visible_feature,verification_status,notes) values
('rhizophora_apiculata','source_candidate','https://www.shutterstock.com/search/rhizophora-apiculata','Discovery reference only; no image downloaded','Unknown','Candidate only; license required before use','whole_tree','pending','Metadata-only source candidate; excluded from training.'),
('avicennia_marina','source_candidate','https://stock.adobe.com/ph/search?k=%22avicennia+marina%22','Discovery reference only; no image downloaded','Unknown','Candidate only; license required before use','leaf','pending','Metadata-only source candidate; excluded from training.'),
('sonneratia_caseolaris','source_candidate','https://www.shutterstock.com/search/sonneratia-mangrove','Discovery reference only; no image downloaded','Unknown','Candidate only; license required before use','fruit_propagule','pending','Metadata-only source candidate; excluded from training.');
commit;
