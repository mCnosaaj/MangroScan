-- The deployed PostGIS extension is in the extensions schema. Keep spatial
-- constructors available to the mobile media registration function at runtime.
alter function public.register_mobile_media_asset(jsonb)
  set search_path=public,storage,extensions;
