-- Persist mobile capture coordinates and make them available to AI-derived
-- observations used by the environmental validation workspace.

create or replace function public.register_mobile_media_asset(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public,storage,extensions
as $$
declare
  v_client_id uuid:=(p_payload->>'client_generated_id')::uuid;
  v_flight uuid:=(p_payload->>'flight_session_id')::uuid;
  v_path text:=p_payload->>'storage_path';
  v_longitude double precision:=nullif(p_payload->>'longitude','')::double precision;
  v_latitude double precision:=nullif(p_payload->>'latitude','')::double precision;
  v_capture_location geometry(Point,4326);
  v_saved public.media_assets;
  v_readiness jsonb;
begin
  if not public.has_permission('captured_data.upload_own')
    or not public.owns_flight(v_flight)
    or not public.mobile_media_path_is_authorized(v_path) then
    raise exception 'unauthorized_transition: media upload is outside an active approved flight' using errcode='42501';
  end if;
  if not exists(
    select 1 from storage.objects where bucket_id='media-assets' and name=v_path
  ) then
    raise exception 'storage_object_missing: uploaded storage object was not found' using errcode='P0001';
  end if;
  if (v_longitude is null) <> (v_latitude is null) then
    raise exception 'invalid_capture_location: latitude and longitude must be provided together' using errcode='22023';
  end if;
  if v_longitude is not null then
    if v_longitude not between -180 and 180 or v_latitude not between -90 and 90 then
      raise exception 'invalid_capture_location: coordinates are outside valid WGS84 bounds' using errcode='22023';
    end if;
    v_capture_location:=st_setsrid(st_makepoint(v_longitude,v_latitude),4326);
  end if;

  insert into public.media_assets(
    client_generated_id,flight_session_id,sensor_id,file_name,storage_path,
    file_type,mime_type,captured_at,capture_location,altitude_m,quality_status,metadata,
    uploaded_by,file_size_bytes,checksum_sha256,upload_status,processing_status
  ) values(
    v_client_id,v_flight,nullif(p_payload->>'sensor_id','')::uuid,
    p_payload->>'file_name',v_path,p_payload->>'file_type',p_payload->>'mime_type',
    coalesce(nullif(p_payload->>'captured_at','')::timestamptz,now()),
    v_capture_location,
    nullif(p_payload->>'altitude_m','')::numeric,
    coalesce(nullif(p_payload->>'quality_status',''),'pending'),
    coalesce(p_payload->'metadata','{}'::jsonb),public.current_app_user_id(),
    nullif(p_payload->>'file_size_bytes','')::bigint,
    nullif(lower(p_payload->>'checksum_sha256'),''),
    'uploaded','not_ready'
  )
  on conflict(client_generated_id) where client_generated_id is not null
  do update set
    storage_path=excluded.storage_path,
    file_name=excluded.file_name,
    file_type=excluded.file_type,
    mime_type=excluded.mime_type,
    captured_at=excluded.captured_at,
    capture_location=coalesce(excluded.capture_location,media_assets.capture_location),
    altitude_m=coalesce(excluded.altitude_m,media_assets.altitude_m),
    file_size_bytes=excluded.file_size_bytes,
    checksum_sha256=excluded.checksum_sha256,
    metadata=media_assets.metadata || excluded.metadata,
    upload_status='uploaded'
  returning * into v_saved;

  v_readiness:=public.refresh_media_processing_readiness(v_saved.media_id,true);
  perform public.write_workflow_audit(
    'media.upload','media_assets',v_saved.media_id,null,
    jsonb_build_object(
      'flight_session_id',v_flight,
      'storage_path',v_path,
      'has_capture_location',v_capture_location is not null
    ),
    public.current_app_user_id()
  );
  select * into v_saved from public.media_assets where media_id=v_saved.media_id;
  return jsonb_build_object(
    'status','synced','record',to_jsonb(v_saved),
    'readiness',v_readiness
  );
end
$$;

revoke all on function public.register_mobile_media_asset(jsonb) from public,anon;
grant execute on function public.register_mobile_media_asset(jsonb) to authenticated;

-- Repair observations for assets that already carry a capture location.
update public.tree_observations observation
set tree_location=asset.capture_location
from public.media_assets asset
where observation.source_media_id=asset.media_id
  and observation.tree_location is null
  and asset.capture_location is not null;
