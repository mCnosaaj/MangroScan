-- Close the mission execution lifecycle after its final field flight ends.
-- Cancelled flights are terminal, but at least one flight must have completed.
create or replace function public.complete_mission_after_final_flight()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_mission public.survey_missions;
  v_actor uuid:=public.current_app_user_id();
begin
  if new.status<>'completed' or old.status='completed' then
    return new;
  end if;
  if exists(
    select 1
    from public.flight_sessions f
    where f.mission_id=new.mission_id
      and f.status not in('completed','cancelled')
  ) or not exists(
    select 1
    from public.flight_sessions f
    where f.mission_id=new.mission_id and f.status='completed'
  ) then
    return new;
  end if;

  select * into v_mission
  from public.survey_missions
  where mission_id=new.mission_id
  for update;
  if v_mission.status='completed' then
    return new;
  end if;
  if v_mission.status<>'in_progress' then
    raise exception 'invalid_mission_state: final flight cannot complete a non-active mission'
      using errcode='P0001';
  end if;

  perform set_config('mangroscan.lifecycle_rpc','on',true);
  update public.survey_missions
  set status='completed',actual_end=coalesce(actual_end,now())
  where mission_id=new.mission_id;

  perform public.write_workflow_audit(
    'mission.complete','survey_missions',new.mission_id,
    jsonb_build_object('status','in_progress'),
    jsonb_build_object('status','completed','final_flight_session_id',new.flight_session_id),
    coalesce(v_actor,new.pilot_user_id)
  );
  return new;
end
$$;

drop trigger if exists flight_sessions_complete_parent_mission on public.flight_sessions;
create trigger flight_sessions_complete_parent_mission
after update of status on public.flight_sessions
for each row execute function public.complete_mission_after_final_flight();
