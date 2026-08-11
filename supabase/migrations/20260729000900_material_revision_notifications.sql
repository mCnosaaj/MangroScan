-- Turn automatic approval invalidation into a durable, auditable submission
-- event and alert both reviewers and affected field users.
create or replace function public.record_material_revision_invalidation()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_actor uuid:=public.current_app_user_id();
  v_org uuid;
  v_mission uuid;
  v_event text;
  v_user uuid;
begin
  if tg_table_name='survey_missions' then
    if not (
      old.status='approved'
      and new.status='pending_approval'
      and new.revision>old.revision
      and new.approved_revision is null
    ) then
      return new;
    end if;

    v_org:=new.organization_id;
    v_mission:=new.mission_id;
    v_actor:=coalesce(v_actor,new.created_by);
    v_event:=format('mission:%s:revision:%s:material-change',new.mission_id,new.revision);

    perform set_config('mangroscan.lifecycle_rpc','on',true);
    update public.survey_missions
    set submitted_by=v_actor,submitted_at=now()
    where mission_id=new.mission_id;

    insert into public.workflow_approval_history(
      organization_id,entity_type,entity_id,event_type,submitted_by,submitted_at,
      notes,revision,previous_status,new_status,event_key
    ) values(
      v_org,'mission',new.mission_id,'submitted',v_actor,now(),
      'Material mission revision requires reapproval.',new.revision,
      'approved','pending_approval',v_event
    ) on conflict(event_key) do nothing;

    for v_user in
      select distinct u.user_id
      from public.users u
      join public.user_roles ur using(user_id)
      join public.roles r using(role_id)
      join public.role_permissions rp using(role_id)
      join public.permissions p using(permission_id)
      where u.organization_id=v_org and u.status='active'
        and r.code='environmental_specialist' and p.code='mission_approvals.manage'
    loop
      perform public.create_workflow_notification(
        v_user,'mission_resubmitted','Revised mission awaiting approval',
        format('%s · %s was materially revised and requires reapproval.',new.mission_code,new.title),
        v_event,v_mission,null,null,null,null,v_actor,
        '/environment/validation-dashboard',
        jsonb_build_object('revision',new.revision,'previous_revision',old.revision)
      );
    end loop;

    for v_user in
      select distinct x.user_id
      from (
        select user_id
        from public.mission_team_members
        where mission_id=v_mission and team_role='drone_operator'
        union
        select pilot_user_id
        from public.flight_sessions
        where mission_id=v_mission and pilot_user_id is not null
      ) x
      where x.user_id is not null
    loop
      perform public.create_workflow_notification(
        v_user,'mission_revision_requires_download','Approved mission was revised',
        format('%s · revision %s now requires reapproval and a fresh mobile download.',
          new.mission_code,new.revision),
        v_event||':field',v_mission,null,null,null,null,v_actor,
        '/missions',
        jsonb_build_object('revision',new.revision,'previous_revision',old.revision)
      );
    end loop;

    perform public.write_workflow_audit(
      'mission.material_revision','survey_missions',new.mission_id,
      jsonb_build_object('status',old.status,'revision',old.revision),
      jsonb_build_object('status',new.status,'revision',new.revision),v_actor
    );
    return new;
  end if;

  if not (
    old.review_status='approved'
    and new.review_status='pending_approval'
    and new.revision>old.revision
    and new.approved_revision is null
  ) then
    return new;
  end if;

  select m.organization_id,m.mission_id
  into v_org,v_mission
  from public.survey_missions m
  where m.mission_id=new.mission_id;
  v_actor:=coalesce(v_actor,new.created_by);
  v_event:=format('flight:%s:revision:%s:material-change',new.flight_session_id,new.revision);

  perform set_config('mangroscan.lifecycle_rpc','on',true);
  update public.flight_sessions
  set submitted_for_review_at=now()
  where flight_session_id=new.flight_session_id;

  insert into public.workflow_approval_history(
    organization_id,entity_type,entity_id,event_type,submitted_by,submitted_at,
    notes,revision,previous_status,new_status,event_key
  ) values(
    v_org,'flight',new.flight_session_id,'submitted',v_actor,now(),
    'Material flight revision requires reapproval.',new.revision,
    'approved','pending_approval',v_event
  ) on conflict(event_key) do nothing;

  for v_user in
    select distinct u.user_id
    from public.users u
    join public.user_roles ur using(user_id)
    join public.roles r using(role_id)
    join public.role_permissions rp using(role_id)
    join public.permissions p using(permission_id)
    where u.organization_id=v_org and u.status='active'
      and r.code='environmental_specialist' and p.code='flight_approvals.manage'
  loop
    perform public.create_workflow_notification(
      v_user,'flight_resubmitted','Revised flight awaiting approval',
      format('%s was materially revised and requires reapproval.',new.sortie_code),
      v_event,v_mission,new.flight_session_id,null,null,null,v_actor,
      '/environment/validation-dashboard',
      jsonb_build_object('revision',new.revision,'previous_revision',old.revision)
    );
  end loop;

  if new.pilot_user_id is not null then
    perform public.create_workflow_notification(
      new.pilot_user_id,'flight_revision_requires_download','Approved flight was revised',
      format('%s · revision %s now requires reapproval and a fresh mobile download.',
        new.sortie_code,new.revision),
      v_event||':field',v_mission,new.flight_session_id,null,null,null,v_actor,
      '/missions',
      jsonb_build_object('revision',new.revision,'previous_revision',old.revision)
    );
  end if;

  perform public.write_workflow_audit(
    'flight.material_revision','flight_sessions',new.flight_session_id,
    jsonb_build_object(
      'review_status',old.review_status,'status',old.status,'revision',old.revision
    ),
    jsonb_build_object(
      'review_status',new.review_status,'status',new.status,'revision',new.revision
    ),v_actor
  );
  return new;
end
$$;

drop trigger if exists survey_missions_material_revision_event on public.survey_missions;
create trigger survey_missions_material_revision_event
after update on public.survey_missions
for each row execute function public.record_material_revision_invalidation();

drop trigger if exists flight_sessions_material_revision_event on public.flight_sessions;
create trigger flight_sessions_material_revision_event
after update on public.flight_sessions
for each row execute function public.record_material_revision_invalidation();
