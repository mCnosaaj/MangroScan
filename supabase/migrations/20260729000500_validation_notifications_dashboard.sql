-- Connect canonical AI results to specialist validation tasks and expose real
-- lifecycle dashboard/approval detail data.

alter table public.validation_sessions
  add column if not exists processing_job_id uuid references public.processing_jobs on delete set null,
  add column if not exists source_media_id uuid references public.media_assets on delete set null,
  add column if not exists validation_state text not null default 'not_requested',
  add column if not exists revision integer not null default 1,
  add column if not exists completion_notes text;

update public.validation_sessions set
  validation_state=case status
    when 'planned' then 'pending'
    when 'in_progress' then 'in_progress'
    when 'completed' then 'validated'
    when 'cancelled' then 'rejected'
    else 'not_requested'
  end;

alter table public.validation_sessions drop constraint if exists validation_sessions_validation_state_check;
alter table public.validation_sessions add constraint validation_sessions_validation_state_check
  check(validation_state in(
    'not_requested','pending','in_progress','validated',
    'correction_required','rejected'
  ));
alter table public.validation_sessions drop constraint if exists validation_sessions_revision_check;
alter table public.validation_sessions add constraint validation_sessions_revision_check check(revision>0);
create unique index if not exists validation_sessions_processing_job_key
  on public.validation_sessions(processing_job_id) where processing_job_id is not null;
create index if not exists validation_sessions_state_assignee_idx
  on public.validation_sessions(validation_state,assigned_to,created_at desc);

create or replace function public.sync_validation_lifecycle_state()
returns trigger
language plpgsql
set search_path=public
as $$
begin
  if new.status='in_progress' and old.status='planned'
    and old.validation_state in('not_requested','pending') then
    new.validation_state:='in_progress';
  elsif new.status='cancelled' then
    new.validation_state:='rejected';
  end if;
  return new;
end
$$;
drop trigger if exists validation_sessions_lifecycle_sync on public.validation_sessions;
create trigger validation_sessions_lifecycle_sync
before update on public.validation_sessions
for each row execute function public.sync_validation_lifecycle_state();

create or replace function public.finalize_processing_lifecycle(
  p_media uuid,p_processing_job uuid,p_succeeded boolean,p_error text default null
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_asset public.media_assets;
  v_flight public.flight_sessions;
  v_mission public.survey_missions;
  v_job public.processing_jobs;
  v_validator uuid;
  v_session public.validation_sessions;
  v_user uuid;
  v_event text;
begin
  if auth.role()<>'service_role' then
    raise exception 'unauthorized_transition: trusted processing service required' using errcode='42501';
  end if;
  select * into v_asset from public.media_assets where media_id=p_media;
  select * into v_flight from public.flight_sessions where flight_session_id=v_asset.flight_session_id;
  select * into v_mission from public.survey_missions where mission_id=v_flight.mission_id;
  select * into v_job from public.processing_jobs
  where processing_job_id=p_processing_job and source_media_id=p_media;
  if not found then
    raise exception 'processing_job_missing: processing provenance was not found' using errcode='P0001';
  end if;
  v_event:=format('processing:%s:%s',p_processing_job,case when p_succeeded then 'completed' else 'failed' end);

  if not p_succeeded then
    perform public.create_workflow_notification(
      v_job.created_by,'processing_failed','AI processing failed',
      format('%s · %s · %s failed: %s',v_mission.mission_code,v_flight.sortie_code,
        v_asset.file_name,coalesce(nullif(p_error,''),'Processing service error')),
      v_event,v_mission.mission_id,v_flight.flight_session_id,p_media,p_processing_job,null,
      null,'/research/captured-assets/'||p_media::text,
      jsonb_build_object('error',p_error)
    );
    perform public.write_workflow_audit(
      'processing.fail','processing_jobs',p_processing_job,null,
      jsonb_build_object('media_id',p_media,'error',p_error),v_job.created_by
    );
    return jsonb_build_object('status','failed','validation_session_id',null);
  end if;

  select mt.user_id into v_validator
  from public.mission_team_members mt
  join public.user_roles ur using(user_id)
  join public.roles r using(role_id)
  where mt.mission_id=v_mission.mission_id
    and r.code='environmental_specialist'
  order by (mt.team_role='environmental_specialist') desc,mt.assigned_at
  limit 1;
  if v_validator is null then
    select u.user_id into v_validator
    from public.users u
    join public.user_roles ur using(user_id)
    join public.roles r using(role_id)
    join public.role_permissions rp using(role_id)
    join public.permissions p using(permission_id)
    where u.organization_id=v_mission.organization_id and u.status='active'
      and r.code='environmental_specialist' and p.code='validation_tasks.manage'
    order by u.created_at limit 1;
  end if;

  insert into public.validation_sessions(
    organization_id,site_id,mission_id,flight_session_id,status,created_by,
    session_name,validation_method,validation_date,assigned_to,notes,
    processing_job_id,source_media_id,validation_state
  ) values(
    v_mission.organization_id,v_mission.site_id,v_mission.mission_id,
    v_flight.flight_session_id,'planned',v_job.created_by,
    format('AI validation · %s · %s',v_flight.sortie_code,v_asset.file_name),
    'processed_media_ground_truth_review',current_date,v_validator,
    'Review canonical detections, classifications, confidence, and annotated output.',
    p_processing_job,p_media,'pending'
  )
  on conflict(processing_job_id) where processing_job_id is not null
  do update set
    source_media_id=excluded.source_media_id,
    assigned_to=coalesce(validation_sessions.assigned_to,excluded.assigned_to)
  returning * into v_session;

  perform public.create_workflow_notification(
    v_job.created_by,'processing_completed','AI processing completed',
    format('%s · %s · %s results and insights are ready.',v_mission.mission_code,
      v_flight.sortie_code,v_asset.file_name),
    v_event,v_mission.mission_id,v_flight.flight_session_id,p_media,p_processing_job,
    v_session.validation_session_id,null,
    '/research/captured-assets/'||p_media::text,
    jsonb_build_object('validation_state',v_session.validation_state)
  );
  for v_user in
    select distinct u.user_id
    from public.users u
    join public.user_roles ur using(user_id)
    join public.roles r using(role_id)
    join public.role_permissions rp using(role_id)
    join public.permissions p using(permission_id)
    where u.organization_id=v_mission.organization_id and u.status='active'
      and r.code='environmental_specialist'
      and p.code='validation_tasks.manage'
  loop
    perform public.create_workflow_notification(
      v_user,'validation_available','Processed results ready for validation',
      format('%s · %s · %s has canonical AI results ready for ground-truth review.',
        v_mission.mission_code,v_flight.sortie_code,v_asset.file_name),
      v_event||':validation',v_mission.mission_id,v_flight.flight_session_id,p_media,
      p_processing_job,v_session.validation_session_id,null,
      '/environment/validation/'||v_session.validation_session_id::text,
      jsonb_build_object('assigned_to',v_session.assigned_to)
    );
  end loop;
  perform public.write_workflow_audit(
    'processing.complete','processing_jobs',p_processing_job,null,
    jsonb_build_object(
      'media_id',p_media,'validation_session_id',v_session.validation_session_id
    ),v_job.created_by
  );
  return jsonb_build_object(
    'status','completed',
    'validation_session_id',v_session.validation_session_id,
    'assigned_to',v_session.assigned_to
  );
end
$$;

create or replace function public.complete_validation_task(
  p_validation_session uuid,p_notes text,p_expected_revision integer
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_session public.validation_sessions;
  v_mission public.survey_missions;
  v_state text;
  v_actor uuid:=public.current_app_user_id();
  v_user uuid;
  v_event text;
begin
  if not public.has_permission('validation_tasks.manage')
    or not public.has_role('environmental_specialist') then
    raise exception 'unauthorized_transition: Environmental Specialist validation permission required' using errcode='42501';
  end if;
  select * into v_session from public.validation_sessions
  where validation_session_id=p_validation_session for update;
  if not found then raise exception 'validation_not_available: task not found' using errcode='P0001'; end if;
  select * into v_mission from public.survey_missions where mission_id=v_session.mission_id;
  if v_mission.organization_id<>public.current_user_organization_id()
    or (v_session.assigned_to is not null and v_session.assigned_to<>v_actor) then
    raise exception 'unauthorized_transition: validation task is assigned to another specialist' using errcode='42501';
  end if;
  if v_session.revision<>p_expected_revision then
    raise exception 'revision_conflict: validation task revision changed' using errcode='P0001';
  end if;
  if v_session.validation_state in('validated','correction_required') then return to_jsonb(v_session); end if;
  if v_session.validation_state not in('pending','in_progress') then
    raise exception 'validation_not_available: task cannot be completed from its current state' using errcode='P0001';
  end if;
  if not exists(select 1 from public.validation_matches where validation_session_id=p_validation_session)
    and not exists(select 1 from public.ground_truth_tree_records where validation_session_id=p_validation_session) then
    raise exception 'validation_evidence_missing: record a review decision or ground-truth observation first' using errcode='P0001';
  end if;
  v_state:=case when exists(
    select 1 from public.validation_matches
    where validation_session_id=p_validation_session
      and decision in('corrected','false_positive','false_negative')
  ) then 'correction_required' else 'validated' end;
  update public.validation_sessions set
    status='completed',validation_state=v_state,completed_at=now(),
    completion_notes=nullif(btrim(p_notes),''),revision=revision+1
  where validation_session_id=p_validation_session returning * into v_session;
  update public.tree_observations t set
    validation_status=case
      when exists(
        select 1 from public.validation_matches vm
        where vm.validation_session_id=p_validation_session
          and vm.tree_observation_id=t.tree_observation_id
          and vm.decision='corrected'
      ) then 'corrected' else 'validated' end
  where t.mission_id=v_session.mission_id
    and (v_session.flight_session_id is null or t.flight_session_id=v_session.flight_session_id)
    and exists(
      select 1 from public.validation_matches vm
      where vm.validation_session_id=p_validation_session
        and vm.tree_observation_id=t.tree_observation_id
    );
  update public.media_assets set
    processing_status='validated'
  where media_id=v_session.source_media_id
    and processing_status in('completed','needs_review');
  v_event:=format('validation:%s:revision:%s:completed',p_validation_session,p_expected_revision);
  for v_user in
    select distinct x.user_id from (
      select v_mission.created_by as user_id
      union
      select user_id from public.mission_team_members
      where mission_id=v_mission.mission_id and team_role='researcher'
    ) x where x.user_id is not null
  loop
    perform public.create_workflow_notification(
      v_user,
      case when v_state='correction_required' then 'validation_completed_with_corrections' else 'validation_completed' end,
      case when v_state='correction_required' then 'Validation completed with corrections' else 'Ground-truth validation completed' end,
      format('%s · %s. %s',v_mission.mission_code,replace(v_state,'_',' '),
        coalesce(nullif(btrim(p_notes),''),'Validated insights are available.')),
      v_event,v_mission.mission_id,v_session.flight_session_id,v_session.source_media_id,
      v_session.processing_job_id,p_validation_session,v_actor,
      case when v_session.source_media_id is null
        then '/research/missions/'||v_mission.mission_id::text
        else '/research/captured-assets/'||v_session.source_media_id::text end,
      jsonb_build_object('validation_state',v_state)
    );
  end loop;
  perform public.write_workflow_audit(
    'validation.complete','validation_sessions',p_validation_session,
    jsonb_build_object('validation_state','in_progress'),
    jsonb_build_object('validation_state',v_state,'notes',p_notes),v_actor
  );
  return to_jsonb(v_session);
end
$$;

create or replace function public.get_operational_lifecycle_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
declare v_org uuid:=public.current_user_organization_id(); v_payload jsonb;
begin
  if not public.has_permission('mission_approvals.read')
    or not public.has_permission('flight_approvals.read')
    or not public.has_role('environmental_specialist') then
    raise exception 'unauthorized_transition: Environmental Specialist dashboard access required' using errcode='42501';
  end if;
  select jsonb_build_object(
    'generated_at',now(),
    'metrics',jsonb_build_object(
      'pending_mission_approvals',(select count(*) from public.survey_missions where organization_id=v_org and status='pending_approval'),
      'pending_flight_approvals',(select count(*) from public.flight_sessions f join public.survey_missions m using(mission_id) where m.organization_id=v_org and f.review_status='pending_approval'),
      'approved_upcoming_flights',(select count(*) from public.flight_sessions f join public.survey_missions m using(mission_id) where m.organization_id=v_org and f.review_status='approved' and f.status in('available_for_download','downloaded') and coalesce(f.planned_start,now())>=now()-interval '1 day'),
      'downloadable_flights',(select count(*) from public.flight_sessions f join public.survey_missions m using(mission_id) where m.organization_id=v_org and f.review_status='approved' and f.status='available_for_download'),
      'flights_in_progress',(select count(*) from public.flight_sessions f join public.survey_missions m using(mission_id) where m.organization_id=v_org and f.status='in_progress'),
      'completed_flights',(select count(*) from public.flight_sessions f join public.survey_missions m using(mission_id) where m.organization_id=v_org and f.status='completed'),
      'uploaded_assets',(select count(*) from public.media_assets a join public.flight_sessions f using(flight_session_id) join public.survey_missions m using(mission_id) where m.organization_id=v_org and a.upload_status='uploaded'),
      'assets_ready_for_processing',(select count(*) from public.media_assets a join public.flight_sessions f using(flight_session_id) join public.survey_missions m using(mission_id) where m.organization_id=v_org and a.processing_status='ready_for_processing'),
      'results_awaiting_validation',(select count(*) from public.validation_sessions where organization_id=v_org and validation_state in('pending','in_progress')),
      'recently_validated',(select count(*) from public.validation_sessions where organization_id=v_org and validation_state in('validated','correction_required') and completed_at>=now()-interval '30 days')
    ),
    'mission_approvals',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'entity_type','mission','entity_id',m.mission_id,'code',m.mission_code,
        'title',m.title,'objective',m.objective,'status',m.status,'revision',m.revision,
        'submitted_at',m.submitted_at,'submitter',coalesce(u.display_name,u.email),
        'site_name',s.name,'planned_start',m.planned_start,'planned_end',m.planned_end
      ) order by m.submitted_at),'[]'::jsonb)
      from public.survey_missions m join public.survey_sites s using(site_id)
      left join public.users u on u.user_id=m.submitted_by
      where m.organization_id=v_org and m.status='pending_approval'
    ),
    'flight_approvals',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'entity_type','flight','entity_id',f.flight_session_id,'code',f.sortie_code,
        'title',m.mission_code||' · '||f.sortie_code,'objective',f.objective,
        'status',f.review_status,'revision',f.revision,
        'submitted_at',f.submitted_for_review_at,'submitter',coalesce(submitter.display_name,submitter.email),
        'site_name',s.name,'planned_start',f.planned_start,'planned_end',m.planned_end,
        'pilot',coalesce(pilot.display_name,pilot.email),'drone',coalesce(d.asset_code||' · '||d.name,d.name)
      ) order by f.submitted_for_review_at),'[]'::jsonb)
      from public.flight_sessions f
      join public.survey_missions m using(mission_id)
      join public.survey_sites s using(site_id)
      left join public.users pilot on pilot.user_id=f.pilot_user_id
      left join public.drones d using(drone_id)
      left join lateral(
        select h.submitted_by from public.workflow_approval_history h
        where h.entity_type='flight' and h.entity_id=f.flight_session_id
          and h.event_type='submitted' and h.revision=f.revision
        order by h.created_at desc limit 1
      ) h on true
      left join public.users submitter on submitter.user_id=h.submitted_by
      where m.organization_id=v_org and f.review_status='pending_approval'
    ),
    'validation_queue',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'validation_session_id',v.validation_session_id,'validation_state',v.validation_state,
        'revision',v.revision,'assigned_to',v.assigned_to,
        'mission_id',m.mission_id,'mission_code',m.mission_code,
        'flight_session_id',f.flight_session_id,'flight_code',f.sortie_code,
        'media_id',a.media_id,'file_name',a.file_name,'storage_path',a.storage_path,
        'processing_job_id',j.processing_job_id,'capability',j.capability,
        'tree_count',(select count(*) from public.tree_observations t join public.model_runs mr on mr.model_run_id=t.model_run_id where mr.processing_job_id=j.processing_job_id),
        'species_summary',j.output_summary->'species_summary',
        'processing_time_ms',j.processing_time_ms,'processed_at',j.completed_at,
        'annotated_output_path',j.annotated_output_path,
        'low_confidence_count',(select count(*) from public.confidence_review_flags c where c.mission_id=m.mission_id and c.flight_session_id=f.flight_session_id and c.status in('open','assigned','in_review','awaiting_field_validation'))
      ) order by v.created_at),'[]'::jsonb)
      from public.validation_sessions v
      join public.survey_missions m using(mission_id)
      left join public.flight_sessions f using(flight_session_id)
      left join public.media_assets a on a.media_id=v.source_media_id
      left join public.processing_jobs j on j.processing_job_id=v.processing_job_id
      where v.organization_id=v_org and v.validation_state in('pending','in_progress')
    ),
    'recent_validations',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'validation_session_id',v.validation_session_id,'session_name',v.session_name,
        'validation_state',v.validation_state,'completed_at',v.completed_at,
        'mission_code',m.mission_code,'flight_code',f.sortie_code,
        'validator',coalesce(u.display_name,u.email)
      ) order by v.completed_at desc),'[]'::jsonb)
      from public.validation_sessions v
      join public.survey_missions m using(mission_id)
      left join public.flight_sessions f using(flight_session_id)
      left join public.users u on u.user_id=v.assigned_to
      where v.organization_id=v_org and v.validation_state in('validated','correction_required')
      limit 20
    )
  ) into v_payload;
  return v_payload;
end
$$;

create or replace function public.get_approval_work_item(p_entity_type text,p_entity uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,extensions
as $$
declare v_payload jsonb;
begin
  if not public.has_role('environmental_specialist')
    or (
      (p_entity_type='mission' and not public.has_permission('mission_approvals.read'))
      or (p_entity_type='flight' and not public.has_permission('flight_approvals.read'))
    ) then
    raise exception 'unauthorized_transition: approval detail access denied' using errcode='42501';
  end if;
  if p_entity_type='mission' then
    select jsonb_build_object(
      'entity_type','mission','entity',to_jsonb(m),
      'site',to_jsonb(s),
      'submitter',jsonb_build_object('user_id',u.user_id,'name',coalesce(u.display_name,u.email)),
      'team',(select coalesce(jsonb_agg(jsonb_build_object('user_id',x.user_id,'name',x.display_name,'role',mt.team_role) order by mt.team_role,x.display_name),'[]'::jsonb) from public.mission_team_members mt join public.users x using(user_id) where mt.mission_id=m.mission_id),
      'drones',(select coalesce(jsonb_agg(to_jsonb(d) order by d.asset_code),'[]'::jsonb) from public.mission_drone_assignments a join public.drones d using(drone_id) where a.mission_id=m.mission_id and a.unassigned_at is null),
      'sensors',(select coalesce(jsonb_agg(to_jsonb(ds) order by ds.asset_code),'[]'::jsonb) from public.mission_sensor_assignments a join public.drone_sensors ds using(sensor_id) where a.mission_id=m.mission_id and a.unassigned_at is null),
      'batteries',(select coalesce(jsonb_agg(to_jsonb(b) order by b.asset_code),'[]'::jsonb) from public.mission_battery_assignments a join public.battery_packs b using(battery_id) where a.mission_id=m.mission_id and a.unassigned_at is null),
      'flights',(select coalesce(jsonb_agg(to_jsonb(f) order by f.planned_start),'[]'::jsonb) from public.flight_sessions f where f.mission_id=m.mission_id),
      'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc),'[]'::jsonb) from public.workflow_approval_history h where h.entity_type='mission' and h.entity_id=m.mission_id)
    ) into v_payload
    from public.survey_missions m join public.survey_sites s using(site_id)
    left join public.users u on u.user_id=m.submitted_by
    where m.mission_id=p_entity and m.organization_id=public.current_user_organization_id();
  elsif p_entity_type='flight' then
    select jsonb_build_object(
      'entity_type','flight','entity',to_jsonb(f),
      'mission',to_jsonb(m),'site',to_jsonb(s),
      'pilot',jsonb_build_object('user_id',u.user_id,'name',coalesce(u.display_name,u.email)),
      'drone',to_jsonb(d),
      'sensors',(select coalesce(jsonb_agg(to_jsonb(ds) order by ds.asset_code),'[]'::jsonb) from public.mission_sensor_assignments a join public.drone_sensors ds using(sensor_id) where a.mission_id=m.mission_id and a.unassigned_at is null),
      'batteries',(select coalesce(jsonb_agg(to_jsonb(b) order by b.asset_code),'[]'::jsonb) from public.mission_battery_assignments a join public.battery_packs b using(battery_id) where a.mission_id=m.mission_id and a.unassigned_at is null),
      'waypoints',(select coalesce(jsonb_agg(jsonb_build_object('sequence_no',w.sequence_no,'altitude_m',w.altitude_m,'longitude',st_x(w.waypoint_location),'latitude',st_y(w.waypoint_location)) order by w.sequence_no),'[]'::jsonb) from public.flight_waypoints w where w.flight_session_id=f.flight_session_id),
      'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc),'[]'::jsonb) from public.workflow_approval_history h where h.entity_type='flight' and h.entity_id=f.flight_session_id)
    ) into v_payload
    from public.flight_sessions f
    join public.survey_missions m using(mission_id)
    join public.survey_sites s using(site_id)
    left join public.users u on u.user_id=f.pilot_user_id
    left join public.drones d using(drone_id)
    where f.flight_session_id=p_entity and m.organization_id=public.current_user_organization_id();
  else
    raise exception 'invalid_entity_type: expected mission or flight' using errcode='P0001';
  end if;
  if v_payload is null then raise exception 'approval_item_missing: work item not found' using errcode='P0001'; end if;
  return v_payload;
end
$$;

revoke all on function public.finalize_processing_lifecycle(uuid,uuid,boolean,text) from public,anon,authenticated;
revoke all on function public.sync_validation_lifecycle_state() from public,anon,authenticated;
grant execute on function public.finalize_processing_lifecycle(uuid,uuid,boolean,text) to service_role;
revoke all on function public.complete_validation_task(uuid,text,integer) from public,anon;
revoke all on function public.get_operational_lifecycle_dashboard() from public,anon;
revoke all on function public.get_approval_work_item(text,uuid) from public,anon;
grant execute on function public.complete_validation_task(uuid,text,integer) to authenticated;
grant execute on function public.get_operational_lifecycle_dashboard() to authenticated;
grant execute on function public.get_approval_work_item(text,uuid) to authenticated;
