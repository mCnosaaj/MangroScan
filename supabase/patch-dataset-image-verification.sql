-- Prevent metadata-only source candidates from being counted as verified images.
begin;

update public.mangrove_dataset_images
set verification_status = 'pending'
where verification_status = 'verified'
  and storage_path is null
  and nullif(image_url, '') is null;

alter table public.mangrove_dataset_images
  drop constraint if exists verified_record_has_image;

alter table public.mangrove_dataset_images
  add constraint verified_record_has_image check (
    verification_status <> 'verified'
    or storage_path is not null
    or nullif(image_url, '') is not null
  );

commit;
