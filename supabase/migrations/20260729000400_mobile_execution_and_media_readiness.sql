-- Approved-only mobile packages, idempotent preflight/start/completion, and
-- lifecycle-derived media processing readiness.

alter table public.media_assets
  add column if not exists readiness_block_code text,
  add column if not exists readiness_block_message text,
  add column if not exists readiness_details jsonb not null default '{}'::jsonb,
  add column if not exists readiness_evaluated_at timestamptz;

alter table public.media_assets drop constraint if exists media_assets_processing_status_check;
alter table public.media_assets add constraint media_assets_processing_status_check
  check(processing_status in(
    'not_ready','blocked','ready_for_processing','queued','processing',
    'completed','failed','needs_review','validated'
  ));
create index if not exists media_assets_readiness_idx
  on public.media_assets(processing_status,readiness_block_code,created_at desc);

-- Preserve the original package function for rollback/debugging, but put a
-- strict lifecycle filter in front of the public package revision wrapper.
alter function public.get_mobile_assigned_mission_packages_base(uuid)
  rename to get_mobile_assigned_mission_packages_unfiltered;
revoke all on function public.get_mobile_assigned_mission_packages_unfiltered(uuid)
  from public,anon,authenticated;

create or replace function public.get_mobile_assigned_mission_packages_base(
  p_mission_id uuid default null
)
returns jsonb
language sql
stable
security definer
set search_path=public
as $$
  with raw_packages as (
    select value as item
    from jsonb_array_elements(
      public.get_mobile_assigned_mission_packages_unfiltered(p_mission_id)
    )
  ),
  authorized as (
    select
      p.item,
      m.*,
      (
        select coalesce(jsonb_agg(
          flight_json || jsonb_build_object(
            'objective',f.objective,
            'revision',f.revision,
            'approved_revision',f.approved_revision,
            'download_revision',f.download_revision,
            'downloaded_at',f.downloaded_at,
            'completed_by',f.completed_by,
            'review_notes',f.review_notes,
            'rejection_reason',f.rejection_reason,
            'requested_changes',f.requested_changes
          )
          order by coalesce(f.planned_start,f.created_at),f.sortie_code
        ),'[]'::jsonb)
        from jsonb_array_elements(p.item->'flights') flight_json
        join public.flight_sessions f
          on f.flight_session_id=(flight_json->>'flight_session_id')::uuid
        where f.pilot_user_id=public.current_app_user_id()
          and f.review_status='approved'
          and f.approved_revision=f.revision
          and f.status in('available_for_download','downloaded','in_progress','completed')
      ) as approved_flights
    from raw_packages p
    join public.survey_missions m
      on m.mission_id=(p.item->'mission'->>'mission_id')::uuid
    where m.organization_id=public.current_user_organization_id()
      and m.status in('approved','in_progress','completed')
      and m.approved_revision=m.revision
  )
  select coalesce(jsonb_agg(
    item
    || jsonb_build_object(
      'mission',(item->'mission') || jsonb_build_object(
        'revision',revision,
        'approved_revision',approved_revision,
        'submitted_at',submitted_at,
        'reviewed_at',reviewed_at,
        'review_notes',review_notes
      ),
      'flights',approved_flights
    )
    order by planned_start desc
  ),'[]'::jsonb)
  from authorized
  where jsonb_array_length(approved_flights)>0
$$;

revoke all on function public.get_mobile_assigned_mission_packages_base(uuid)
  from public,anon,authenticated;

create or replace function public.record_mobile_mission_download(
  p_mission uuid,p_client_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_actor uuid:=public.current_app_user_id();
  v_mission public.survey_missions;
  v_flight public.flight_sessions;
  v_count integer:=0;
  v_first_download boolean;
begin
  if not public.has_role('drone_operator') then
    raise exception 'unauthorized_transition: only assigned mobile operators may record downloads' using errcode='42501';
  end if;
  select * into v_mission from public.survey_missions where mission_id=p_mission for update;
  if not found or v_mission.status not in('approved','in_progress','completed')
    or v_mission.approved_revision is distinct from v_mission.revision then
    raise exception 'mission_not_approved: mission is not available for download' using errcode='P0001';
  end if;
  for v_flight in
    select * from public.flight_sessions
    where mission_id=p_mission
      and pilot_user_id=v_actor
      and review_status='approved'
      and approved_revision=revision
      and status in('available_for_download','downloaded','in_progress','completed')
    for update
  loop
    v_first_download:=v_flight.status='available_for_download';
    insert into public.mobile_download_events(
      organization_id,mission_id,flight_session_id,user_id,
      mission_revision,flight_revision,last_synchronized_at,client_metadata,event_key
    ) values(
      v_mission.organization_id,p_mission,v_flight.flight_session_id,v_actor,
      v_mission.revision,v_flight.revision,now(),coalesce(p_client_metadata,'{}'::jsonb),
      format('download:%s:%s:%s',v_actor,v_flight.flight_session_id,v_flight.revision)
    )
    on conflict(flight_session_id,user_id,flight_revision) do update set
      last_synchronized_at=now(),
      client_metadata=excluded.client_metadata;
    perform set_config('mangroscan.lifecycle_rpc','on',true);
    update public.flight_sessions set
      status=case when status='available_for_download' then 'downloaded' else status end,
      downloaded_by=coalesce(downloaded_by,v_actor),
      downloaded_at=coalesce(downloaded_at,now()),
      download_revision=revision
    where flight_session_id=v_flight.flight_session_id;
    v_count:=v_count+1;
    if v_first_download then
      perform public.write_workflow_audit(
        'mission.download','flight_sessions',v_flight.flight_session_id,
        jsonb_build_object('status',v_flight.status),
        jsonb_build_object('status','downloaded','revision',v_flight.revision),v_actor
      );
    end if;
  end loop;
  if v_count=0 then
    raise exception 'flight_not_approved: no approved assigned flights are downloadable' using errcode='P0001';
  end if;
  return jsonb_build_object(
    'status','downloaded','mission_id',p_mission,'downloaded_flights',v_count,
    'mission_revision',v_mission.revision
  );
end
$$;

create or replace function public.upsert_mobile_flight_checklist(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_client_id uuid:=(p_payload->>'client_generated_id')::uuid;
  v_flight_id uuid:=(p_payload->>'flight_session_id')::uuid;
  v_type text:=p_payload->>'checklist_type';
  v_base timestamptz:=nullif(p_payload->>'base_server_updated_at','')::timestamptz;
  v_existing public.flight_checklists;
  v_saved public.flight_checklists;
  v_flight public.flight_sessions;
  v_mission public.survey_missions;
  v_template public.flight_checklist_templates;
  v_required_pass boolean;
  v_started boolean:=false;
begin
  if not public.has_permission('flight_checklists.manage_own')
    or not public.owns_flight(v_flight_id) then
    raise exception 'unauthorized_transition: checklist access denied' using errcode='42501';
  end if;
  if v_type not in('pre_flight','post_flight') then
    raise exception 'invalid_checklist_type: expected pre_flight or post_flight' using errcode='P0001';
  end if;
  select * into v_flight from public.flight_sessions where flight_session_id=v_flight_id for update;
  select * into v_mission from public.survey_missions where mission_id=v_flight.mission_id for update;
  if v_mission.status not in('approved','in_progress','completed')
    or v_mission.approved_revision is distinct from v_mission.revision then
    raise exception 'mission_not_approved: approved parent mission required' using errcode='P0001';
  end if;
  if v_flight.review_status<>'approved'
    or v_flight.approved_revision is distinct from v_flight.revision then
    raise exception 'flight_not_approved: approved flight revision required' using errcode='P0001';
  end if;
  if v_flight.status not in('downloaded','in_progress','completed') then
    raise exception 'flight_not_downloaded: record the approved download before checklists' using errcode='P0001';
  end if;
  select * into v_template from public.flight_checklist_templates
  where template_id=nullif(p_payload->>'template_id','')::uuid
    and checklist_type=v_type and is_active;
  if not found then
    raise exception 'checklist_template_unavailable: active server template required' using errcode='P0001';
  end if;
  select not exists(
    select 1
    from jsonb_array_elements(v_template.items) required_item
    where coalesce((required_item->>'required')::boolean,true)
      and not exists(
        select 1 from jsonb_array_elements(coalesce(p_payload->'responses','[]'::jsonb)) response
        where response->>'key'=required_item->>'key'
          and response->>'value'='pass'
      )
  ) into v_required_pass;
  if p_payload->>'overall_status'='passed' and not v_required_pass then
    raise exception 'preflight_incomplete: every required checklist item must pass' using errcode='P0001';
  end if;

  select * into v_existing
  from public.flight_checklists
  where client_generated_id=v_client_id
    or (flight_session_id=v_flight_id and checklist_type=v_type)
  order by (client_generated_id=v_client_id) desc
  limit 1 for update;

  if found and v_base is not null and v_existing.updated_at>v_base
    and v_existing.client_generated_id is distinct from v_client_id then
    return jsonb_build_object(
      'status','conflict',
      'code','revision_conflict',
      'message','The server checklist changed after this offline draft was downloaded.',
      'server_record',to_jsonb(v_existing)
    );
  end if;

  if found then
    update public.flight_checklists set
      client_generated_id=coalesce(client_generated_id,v_client_id),
      template_id=v_template.template_id,
      battery_ok=coalesce((p_payload->>'battery_ok')::boolean,false),
      weather_ok=coalesce((p_payload->>'weather_ok')::boolean,false),
      gps_ok=coalesce((p_payload->>'gps_ok')::boolean,false),
      camera_ok=coalesce((p_payload->>'camera_ok')::boolean,false),
      depth_sensor_ok=coalesce((p_payload->>'depth_sensor_ok')::boolean,false),
      storage_ok=coalesce((p_payload->>'storage_ok')::boolean,false),
      overall_status=case when v_required_pass then 'passed' else p_payload->>'overall_status' end,
      remarks=p_payload->>'remarks',
      responses=coalesce(p_payload->'responses','[]'::jsonb),
      revision=revision+1,
      checked_by=public.current_app_user_id()
    where checklist_id=v_existing.checklist_id
    returning * into v_saved;
  else
    insert into public.flight_checklists(
      client_generated_id,flight_session_id,template_id,checklist_type,
      battery_ok,weather_ok,gps_ok,camera_ok,depth_sensor_ok,storage_ok,
      overall_status,remarks,responses,checked_by
    ) values(
      v_client_id,v_flight_id,v_template.template_id,v_type,
      coalesce((p_payload->>'battery_ok')::boolean,false),
      coalesce((p_payload->>'weather_ok')::boolean,false),
      coalesce((p_payload->>'gps_ok')::boolean,false),
      coalesce((p_payload->>'camera_ok')::boolean,false),
      coalesce((p_payload->>'depth_sensor_ok')::boolean,false),
      coalesce((p_payload->>'storage_ok')::boolean,false),
      case when v_required_pass then 'passed' else p_payload->>'overall_status' end,
      p_payload->>'remarks',coalesce(p_payload->'responses','[]'::jsonb),
      public.current_app_user_id()
    ) returning * into v_saved;
  end if;

  if v_type='pre_flight' and v_required_pass then
    perform set_config('mangroscan.lifecycle_rpc','on',true);
    update public.flight_sessions set status='in_progress',started_at=coalesce(started_at,now())
    where flight_session_id=v_flight_id and status='downloaded';
    if found then
      v_started:=true;
      update public.survey_missions set
        status='in_progress',actual_start=coalesce(actual_start,now())
      where mission_id=v_flight.mission_id and status='approved';
      perform public.write_workflow_audit(
        'preflight.complete','flight_checklists',v_saved.checklist_id,
        null,jsonb_build_object('flight_session_id',v_flight_id,'status','passed'),
        public.current_app_user_id()
      );
      perform public.write_workflow_audit(
        'flight.auto_start','flight_sessions',v_flight_id,
        jsonb_build_object('status','downloaded'),
        jsonb_build_object('status','in_progress','started_at',coalesce(v_flight.started_at,now())),
        public.current_app_user_id()
      );
    end if;
  end if;
  return jsonb_build_object(
    'status','synced','record',to_jsonb(v_saved),
    'flight_status',case when v_started or v_flight.status='in_progress' then 'in_progress' else v_flight.status end,
    'auto_started',v_started
  );
end
$$;

create or replace function public.transition_mobile_flight(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_flight_id uuid:=(p_payload->>'flight_session_id')::uuid;
  v_next text:=p_payload->>'next_status';
  v_expected integer:=nullif(p_payload->>'expected_revision','')::integer;
  v_flight public.flight_sessions;
  v_mission public.survey_missions;
  v_actor uuid:=public.current_app_user_id();
begin
  if not public.has_permission('flight_sessions.update_own') or not public.owns_flight(v_flight_id) then
    raise exception 'unauthorized_transition: flight transition denied' using errcode='42501';
  end if;
  if v_next not in('in_progress','completed','cancelled','failed') then
    raise exception 'invalid_transition: unsupported mobile flight state' using errcode='P0001';
  end if;
  select * into v_flight from public.flight_sessions where flight_session_id=v_flight_id for update;
  select * into v_mission from public.survey_missions where mission_id=v_flight.mission_id for update;
  if v_flight.status=v_next or (v_next='in_progress' and v_flight.status in('in_progress','completed')) then
    return jsonb_build_object('status','synced','record',to_jsonb(v_flight),'idempotent',true);
  end if;
  if v_expected is not null and v_expected<>v_flight.revision then
    return jsonb_build_object(
      'status','conflict','code','revision_conflict',
      'message','The approved flight revision changed. Download the updated mission.',
      'server_record',to_jsonb(v_flight)
    );
  end if;
  if v_mission.status not in('approved','in_progress')
    or v_mission.approved_revision is distinct from v_mission.revision then
    raise exception 'mission_not_approved: active approved mission required' using errcode='P0001';
  end if;
  if v_flight.review_status<>'approved'
    or v_flight.approved_revision is distinct from v_flight.revision then
    raise exception 'flight_not_approved: active approved flight revision required' using errcode='P0001';
  end if;
  if not exists(
    select 1 from public.flight_checklists
    where flight_session_id=v_flight_id and checklist_type='pre_flight' and overall_status='passed'
  ) then
    raise exception 'preflight_incomplete: passed required preflight checklist required' using errcode='P0001';
  end if;
  if v_next='in_progress' and v_flight.status<>'downloaded' then
    raise exception 'invalid_transition: only a downloaded flight may start' using errcode='P0001';
  end if;
  if v_next='completed' and v_flight.status<>'in_progress' then
    raise exception 'flight_not_in_progress: only an active flight may complete' using errcode='P0001';
  end if;
  if v_next in('cancelled','failed') and v_flight.status not in('downloaded','in_progress') then
    raise exception 'invalid_transition: flight cannot be cancelled or failed from its current state' using errcode='P0001';
  end if;

  perform set_config('mangroscan.lifecycle_rpc','on',true);
  update public.flight_sessions set
    status=v_next,
    started_at=case when v_next='in_progress' then coalesce(started_at,now()) else started_at end,
    ended_at=case when v_next in('completed','cancelled','failed') then coalesce(ended_at,now()) else ended_at end,
    completed_by=case when v_next='completed' then v_actor else completed_by end,
    duration_minutes=case
      when v_next in('completed','cancelled','failed') and started_at is not null
        then round((extract(epoch from (coalesce(ended_at,now())-started_at))/60.0)::numeric,2)
      else duration_minutes
    end,
    notes=coalesce(nullif(p_payload->>'notes',''),notes)
  where flight_session_id=v_flight_id returning * into v_flight;
  if v_next='in_progress' then
    update public.survey_missions set status='in_progress',actual_start=coalesce(actual_start,now())
    where mission_id=v_mission.mission_id and status='approved';
  end if;
  perform public.write_workflow_audit(
    'flight.'||v_next,'flight_sessions',v_flight_id,
    jsonb_build_object('status',case when v_next='in_progress' then 'downloaded' else 'in_progress' end),
    jsonb_build_object('status',v_next,'completed_by',v_flight.completed_by),v_actor
  );
  return jsonb_build_object('status','synced','record',to_jsonb(v_flight),'idempotent',false);
end
$$;

create or replace function public.get_media_processing_readiness(p_media uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,storage
as $$
declare
  v_asset public.media_assets;
  v_flight public.flight_sessions;
  v_mission public.survey_missions;
  v_code text;
  v_message text;
begin
  select * into v_asset from public.media_assets where media_id=p_media;
  if not found then
    return jsonb_build_object('ready',false,'code','asset_record_missing','message','The media asset record does not exist.');
  end if;
  if auth.uid() is not null and auth.role()<>'service_role'
    and not public.can_access_media_asset(p_media) then
    raise exception 'unauthorized_transition: media asset unavailable' using errcode='42501';
  end if;
  select * into v_flight from public.flight_sessions where flight_session_id=v_asset.flight_session_id;
  select * into v_mission from public.survey_missions where mission_id=v_flight.mission_id;
  if v_mission.status not in('approved','in_progress','completed')
    or v_mission.approved_revision is distinct from v_mission.revision then
    v_code:='mission_not_approved'; v_message:='The parent mission is not on an approved revision.';
  elsif v_flight.review_status<>'approved'
    or v_flight.approved_revision is distinct from v_flight.revision then
    v_code:='flight_not_approved'; v_message:='The associated flight is not on an approved revision.';
  elsif not exists(
    select 1 from public.flight_checklists
    where flight_session_id=v_flight.flight_session_id
      and checklist_type='pre_flight' and overall_status='passed'
  ) then
    v_code:='preflight_incomplete'; v_message:='The required preflight checklist is incomplete.';
  elsif v_flight.status<>'completed' or v_flight.completed_by is null or v_flight.ended_at is null then
    v_code:='flight_not_completed'; v_message:='The associated flight has not been validly completed.';
  elsif v_asset.upload_status<>'uploaded' then
    v_code:='media_upload_incomplete'; v_message:='The media upload is not complete.';
  elsif nullif(btrim(v_asset.file_name),'') is null
    or nullif(btrim(v_asset.storage_path),'') is null
    or nullif(btrim(v_asset.file_type),'') is null
    or nullif(btrim(v_asset.mime_type),'') is null then
    v_code:='asset_metadata_incomplete'; v_message:='Required media metadata is incomplete.';
  elsif not exists(
    select 1 from storage.objects
    where bucket_id='media-assets' and name=v_asset.storage_path
  ) then
    v_code:='storage_object_missing'; v_message:='The private storage object was not found.';
  end if;
  return jsonb_build_object(
    'ready',v_code is null,
    'code',coalesce(v_code,'ready'),
    'message',coalesce(v_message,'The uploaded asset is ready for Researcher processing.'),
    'mission_id',v_mission.mission_id,
    'flight_session_id',v_flight.flight_session_id,
    'media_id',v_asset.media_id,
    'mission_status',v_mission.status,
    'mission_revision',v_mission.revision,
    'flight_status',v_flight.status,
    'flight_review_status',v_flight.review_status,
    'flight_revision',v_flight.revision
  );
end
$$;

create or replace function public.refresh_media_processing_readiness(
  p_media uuid,p_notify boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_result jsonb;
  v_asset public.media_assets;
  v_flight public.flight_sessions;
  v_mission public.survey_missions;
  v_user uuid;
  v_status text;
  v_event text;
begin
  v_result:=public.get_media_processing_readiness(p_media);
  select * into v_asset from public.media_assets where media_id=p_media for update;
  if not found then return v_result; end if;
  v_status:=case when (v_result->>'ready')::boolean then 'ready_for_processing' else 'blocked' end;
  if v_asset.processing_status in('queued','processing','completed','needs_review','validated') then
    return v_result || jsonb_build_object('processing_status',v_asset.processing_status);
  end if;
  update public.media_assets set
    processing_status=v_status,
    readiness_block_code=case when v_status='blocked' then v_result->>'code' else null end,
    readiness_block_message=case when v_status='blocked' then v_result->>'message' else null end,
    readiness_details=v_result,
    readiness_evaluated_at=now()
  where media_id=p_media returning * into v_asset;
  if v_status='ready_for_processing' and p_notify then
    select f.* into v_flight from public.flight_sessions f where f.flight_session_id=v_asset.flight_session_id;
    select m.* into v_mission from public.survey_missions m where m.mission_id=v_flight.mission_id;
    v_event:=format('media:%s:ready:flight-revision:%s',p_media,v_flight.revision);
    for v_user in
      select distinct x.user_id from (
        select v_mission.created_by as user_id
        union
        select user_id from public.mission_team_members
        where mission_id=v_mission.mission_id and team_role='researcher'
      ) x where x.user_id is not null
    loop
      perform public.create_workflow_notification(
        v_user,'media_ready_for_processing','Captured media ready for processing',
        format('%s · %s · %s is uploaded and lifecycle-ready.',
          v_mission.mission_code,v_flight.sortie_code,v_asset.file_name),
        v_event,v_mission.mission_id,v_flight.flight_session_id,p_media,null,null,
        coalesce(v_asset.uploaded_by,public.current_app_user_id()),
        '/research/captured-assets/'||p_media::text,
        jsonb_build_object('processing_status',v_status)
      );
    end loop;
    perform public.write_workflow_audit(
      'media.ready','media_assets',p_media,
      jsonb_build_object('processing_status',v_asset.processing_status),
      jsonb_build_object('processing_status',v_status),v_asset.uploaded_by
    );
  end if;
  return v_result || jsonb_build_object('processing_status',v_status);
end
$$;

create or replace function public.mobile_media_path_is_authorized(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path=public,storage
as $$
declare
  v_parts text[];
  v_flight uuid;
begin
  if auth.uid() is null or public.current_app_user_id() is null then return false; end if;
  v_parts:=storage.foldername(p_name);
  if coalesce(array_length(v_parts,1),0)<5
    or v_parts[4]<>auth.uid()::text
    or v_parts[3] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    return false;
  end if;
  v_flight:=v_parts[3]::uuid;
  return public.has_permission('captured_data.upload_own')
    and public.owns_flight(v_flight)
    and exists(
      select 1 from public.flight_sessions f join public.survey_missions m using(mission_id)
      where f.flight_session_id=v_flight
        and f.review_status='approved'
        and f.approved_revision=f.revision
        and f.status in('in_progress','completed')
        and m.status in('approved','in_progress','completed')
        and m.approved_revision=m.revision
    );
exception when others then
  return false;
end
$$;

create or replace function public.register_mobile_media_asset(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public,storage
as $$
declare
  v_client_id uuid:=(p_payload->>'client_generated_id')::uuid;
  v_flight uuid:=(p_payload->>'flight_session_id')::uuid;
  v_path text:=p_payload->>'storage_path';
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
  insert into public.media_assets(
    client_generated_id,flight_session_id,sensor_id,file_name,storage_path,
    file_type,mime_type,captured_at,altitude_m,quality_status,metadata,
    uploaded_by,file_size_bytes,checksum_sha256,upload_status,processing_status
  ) values(
    v_client_id,v_flight,nullif(p_payload->>'sensor_id','')::uuid,
    p_payload->>'file_name',v_path,p_payload->>'file_type',p_payload->>'mime_type',
    coalesce(nullif(p_payload->>'captured_at','')::timestamptz,now()),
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
    file_size_bytes=excluded.file_size_bytes,
    checksum_sha256=excluded.checksum_sha256,
    metadata=excluded.metadata,
    upload_status='uploaded'
  returning * into v_saved;
  v_readiness:=public.refresh_media_processing_readiness(v_saved.media_id,true);
  perform public.write_workflow_audit(
    'media.upload','media_assets',v_saved.media_id,null,
    jsonb_build_object('flight_session_id',v_flight,'storage_path',v_path),public.current_app_user_id()
  );
  select * into v_saved from public.media_assets where media_id=v_saved.media_id;
  return jsonb_build_object(
    'status','synced','record',to_jsonb(v_saved),
    'readiness',v_readiness
  );
end
$$;

-- Direct mobile table mutations would bypass transition validation.
drop policy if exists mobile_media_insert on public.media_assets;

create or replace function public.create_processing_job_for_flight(
  p_flight uuid,p_job_type text,p_input jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare v_job uuid; v_mission uuid;
begin
  if not public.has_permission('processing_jobs.create') then
    raise exception 'unauthorized_transition: processing permission required' using errcode='42501';
  end if;
  select f.mission_id into v_mission
  from public.flight_sessions f
  join public.survey_missions m using(mission_id)
  where f.flight_session_id=p_flight
    and f.review_status='approved' and f.approved_revision=f.revision
    and f.status='completed'
    and m.status in('approved','in_progress','completed')
    and m.approved_revision=m.revision;
  if v_mission is null then
    raise exception 'flight_not_completed: approved completed flight required for processing' using errcode='P0001';
  end if;
  insert into public.processing_jobs(
    mission_id,flight_session_id,job_type,job_status,input_summary,created_by
  ) values(
    v_mission,p_flight,p_job_type,'queued',coalesce(p_input,'{}'::jsonb),public.current_app_user_id()
  ) returning processing_job_id into v_job;
  return v_job;
end
$$;

revoke all on function public.record_mobile_mission_download(uuid,jsonb) from public,anon;
revoke all on function public.transition_mobile_flight(jsonb) from public,anon;
revoke all on function public.get_media_processing_readiness(uuid) from public,anon;
revoke all on function public.refresh_media_processing_readiness(uuid,boolean) from public,anon,authenticated;
grant execute on function public.record_mobile_mission_download(uuid,jsonb) to authenticated;
grant execute on function public.transition_mobile_flight(jsonb) to authenticated;
grant execute on function public.get_media_processing_readiness(uuid) to authenticated;

do $$
declare v_media uuid;
begin
  for v_media in
    select media_id from public.media_assets
    where processing_status in('not_ready','blocked','ready_for_processing')
  loop
    perform public.refresh_media_processing_readiness(v_media,false);
  end loop;
end
$$;
