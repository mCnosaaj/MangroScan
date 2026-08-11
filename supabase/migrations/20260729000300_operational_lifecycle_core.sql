-- Ordered, auditable mission and flight lifecycle.
-- Existing mission, flight, media, processing, and validation entities remain canonical.

insert into public.permissions(code,description) values
  ('missions.submit_for_approval','Submit mission revisions for Environmental Specialist approval'),
  ('mission_approvals.read','View mission approval queues and history'),
  ('mission_approvals.manage','Approve, reject, or request changes to submitted missions'),
  ('flight_sessions.submit_for_approval','Submit flight revisions for Environmental Specialist approval'),
  ('flight_approvals.read','View flight approval queues and history'),
  ('flight_approvals.manage','Approve, reject, or request changes to submitted flights'),
  ('notifications.read','Read the current user durable notifications'),
  ('validation_tasks.manage','Complete assigned AI ground-truth validation tasks')
on conflict(code) do update set description=excluded.description;

with grants(role_code,permission_code) as (values
  ('researcher','missions.submit_for_approval'),
  ('researcher','mission_approvals.read'),
  ('researcher','flight_sessions.submit_for_approval'),
  ('researcher','flight_approvals.read'),
  ('researcher','notifications.read'),
  ('environmental_specialist','mission_approvals.read'),
  ('environmental_specialist','mission_approvals.manage'),
  ('environmental_specialist','flight_approvals.read'),
  ('environmental_specialist','flight_approvals.manage'),
  ('environmental_specialist','notifications.read'),
  ('environmental_specialist','validation_tasks.manage'),
  ('drone_operator','notifications.read'),
  ('system_administrator','mission_approvals.read'),
  ('system_administrator','mission_approvals.manage'),
  ('system_administrator','flight_approvals.read'),
  ('system_administrator','flight_approvals.manage'),
  ('system_administrator','notifications.read'),
  ('system_administrator','validation_tasks.manage')
)
insert into public.role_permissions(role_id,permission_id)
select r.role_id,p.permission_id
from grants g
join public.roles r on r.code=g.role_code
join public.permissions p on p.code=g.permission_code
on conflict do nothing;

alter table public.survey_missions
  add column if not exists revision integer not null default 1,
  add column if not exists approved_revision integer,
  add column if not exists submitted_by uuid references public.users,
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_by uuid references public.users,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_notes text,
  add column if not exists rejection_reason text,
  add column if not exists requested_changes text;

alter table public.survey_missions drop constraint if exists survey_missions_status_check;
update public.survey_missions set
  status=case status
    when 'planned' then 'draft'
    when 'ready_for_flight' then 'approved'
    when 'awaiting_processing' then 'in_progress'
    when 'processing' then 'in_progress'
    when 'results_ready' then 'in_progress'
    when 'under_validation' then 'in_progress'
    else status
  end,
  approved_revision=case
    when status in('ready_for_flight','in_progress','awaiting_processing','processing','results_ready','under_validation','completed')
      then revision
    else approved_revision
  end,
  reviewed_at=case
    when status in('ready_for_flight','in_progress','awaiting_processing','processing','results_ready','under_validation','completed')
      then coalesce(reviewed_at,updated_at)
    else reviewed_at
  end;

alter table public.survey_missions add constraint survey_missions_status_check
  check(status in(
    'draft','pending_approval','approved','rejected','changes_requested',
    'in_progress','completed','cancelled'
  ));
alter table public.survey_missions drop constraint if exists survey_missions_revision_check;
alter table public.survey_missions add constraint survey_missions_revision_check
  check(revision>0 and (approved_revision is null or approved_revision<=revision));

alter table public.flight_sessions
  add column if not exists objective text not null default '',
  add column if not exists revision integer not null default 1,
  add column if not exists approved_revision integer,
  add column if not exists downloaded_by uuid references public.users,
  add column if not exists downloaded_at timestamptz,
  add column if not exists download_revision integer,
  add column if not exists completed_by uuid references public.users,
  add column if not exists rejection_reason text,
  add column if not exists requested_changes text;

-- Existing deployed work is retained as approved data. New journey inserts are
-- normalized to draft by the lifecycle trigger below.
alter table public.flight_sessions drop constraint if exists flight_review_status_check;
alter table public.flight_sessions drop constraint if exists flight_sessions_status_check;
update public.flight_sessions set
  review_status=case review_status
    when 'not_submitted' then 'draft'
    when 'pending_review' then 'pending_approval'
    when 'approved_for_processing' then 'approved'
    when 'needs_recapture' then 'changes_requested'
    else review_status
  end,
  status=case
    when status in('planned','ready_for_flight') and review_status='approved_for_processing' then 'available_for_download'
    when status in('planned','ready_for_flight') then 'draft'
    when status='flying' then 'in_progress'
    when status='aborted' then 'cancelled'
    else status
  end,
  objective=coalesce(nullif(btrim(objective),''),nullif(btrim(notes),''),'Legacy flight objective'),
  approved_revision=case when review_status='approved_for_processing' then revision else approved_revision end,
  reviewed_at=case when review_status='approved_for_processing' then coalesce(reviewed_at,updated_at) else reviewed_at end;

alter table public.flight_sessions add constraint flight_review_status_check
  check(review_status in('draft','pending_approval','approved','changes_requested','rejected'));
alter table public.flight_sessions add constraint flight_sessions_status_check
  check(status in(
    'draft','available_for_download','downloaded','in_progress',
    'completed','rejected','cancelled','failed'
  ));
alter table public.flight_sessions drop constraint if exists flight_sessions_revision_check;
alter table public.flight_sessions add constraint flight_sessions_revision_check
  check(
    revision>0
    and (approved_revision is null or approved_revision<=revision)
    and (download_revision is null or download_revision<=revision)
  );

create table if not exists public.workflow_approval_history(
  approval_history_id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  entity_type text not null check(entity_type in('mission','flight')),
  entity_id uuid not null,
  event_type text not null check(event_type in('submitted','approved','rejected','changes_requested')),
  submitted_by uuid references public.users,
  submitted_at timestamptz,
  reviewer_id uuid references public.users,
  decided_at timestamptz,
  notes text,
  revision integer not null check(revision>0),
  previous_status text not null,
  new_status text not null,
  event_key text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists workflow_approval_history_entity_idx
  on public.workflow_approval_history(entity_type,entity_id,created_at desc);
create index if not exists workflow_approval_history_org_event_idx
  on public.workflow_approval_history(organization_id,event_type,created_at desc);

create table if not exists public.notifications(
  notification_id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  recipient_user_id uuid not null references public.users on delete cascade,
  notification_type text not null,
  title text not null,
  message text not null,
  mission_id uuid references public.survey_missions on delete cascade,
  flight_session_id uuid references public.flight_sessions on delete cascade,
  media_id uuid references public.media_assets on delete cascade,
  processing_job_id uuid references public.processing_jobs on delete cascade,
  validation_session_id uuid references public.validation_sessions on delete cascade,
  actor_user_id uuid references public.users on delete set null,
  action_route text,
  metadata jsonb not null default '{}'::jsonb,
  event_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(recipient_user_id,event_key)
);
create index if not exists notifications_recipient_unread_idx
  on public.notifications(recipient_user_id,created_at desc) where read_at is null;
create index if not exists notifications_mission_idx
  on public.notifications(mission_id,created_at desc) where mission_id is not null;

create table if not exists public.mobile_download_events(
  download_event_id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  mission_id uuid not null references public.survey_missions on delete cascade,
  flight_session_id uuid not null references public.flight_sessions on delete cascade,
  user_id uuid not null references public.users on delete cascade,
  mission_revision integer not null,
  flight_revision integer not null,
  downloaded_at timestamptz not null default now(),
  last_synchronized_at timestamptz,
  client_metadata jsonb not null default '{}'::jsonb,
  event_key text not null unique,
  unique(flight_session_id,user_id,flight_revision)
);
create index if not exists mobile_download_events_user_idx
  on public.mobile_download_events(user_id,downloaded_at desc);

alter table public.workflow_approval_history enable row level security;
alter table public.notifications enable row level security;
alter table public.mobile_download_events enable row level security;
revoke all on public.workflow_approval_history,public.notifications,public.mobile_download_events from anon;
grant select on public.workflow_approval_history,public.notifications,public.mobile_download_events to authenticated;

create policy approval_history_read on public.workflow_approval_history
for select to authenticated using(
  organization_id=public.current_user_organization_id()
  and (
    public.has_permission('mission_approvals.read')
    or public.has_permission('flight_approvals.read')
    or public.has_role('system_administrator')
  )
  and (
    public.has_role('environmental_specialist')
    or public.has_role('system_administrator')
    or (entity_type='mission' and public.can_view_mission(entity_id))
    or (entity_type='flight' and exists(
      select 1 from public.flight_sessions f
      where f.flight_session_id=entity_id and public.can_view_mission(f.mission_id)
    ))
  )
);
create policy notifications_recipient_read on public.notifications
for select to authenticated using(
  recipient_user_id=public.current_app_user_id()
  and organization_id=public.current_user_organization_id()
  and public.has_permission('notifications.read')
);
create policy download_events_own_read on public.mobile_download_events
for select to authenticated using(user_id=public.current_app_user_id());

create or replace function public.create_workflow_notification(
  p_recipient uuid,
  p_type text,
  p_title text,
  p_message text,
  p_event_key text,
  p_mission uuid default null,
  p_flight uuid default null,
  p_media uuid default null,
  p_processing_job uuid default null,
  p_validation uuid default null,
  p_actor uuid default null,
  p_action_route text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
  v_notification uuid;
  v_org uuid;
begin
  select organization_id into v_org from public.users
  where user_id=p_recipient and status='active' and deleted_at is null;
  if v_org is null then return null; end if;
  insert into public.notifications(
    organization_id,recipient_user_id,notification_type,title,message,event_key,
    mission_id,flight_session_id,media_id,processing_job_id,validation_session_id,
    actor_user_id,action_route,metadata
  ) values(
    v_org,p_recipient,p_type,p_title,p_message,p_event_key,
    p_mission,p_flight,p_media,p_processing_job,p_validation,
    p_actor,p_action_route,coalesce(p_metadata,'{}'::jsonb)
  )
  on conflict(recipient_user_id,event_key) do update set
    title=excluded.title,
    message=excluded.message,
    action_route=excluded.action_route,
    metadata=excluded.metadata
  returning notification_id into v_notification;
  return v_notification;
end
$$;

create or replace function public.write_workflow_audit(
  p_action text,p_table text,p_record uuid,p_old jsonb,p_new jsonb,p_actor uuid default null
)
returns void
language sql
security definer
set search_path=public
as $$
  insert into public.audit_logs(actor_user_id,action,table_name,record_id,old_values,new_values)
  values(coalesce(p_actor,public.current_app_user_id()),p_action,p_table,p_record::text,p_old,p_new)
$$;

create or replace function public.mark_notification_read(p_notification uuid default null)
returns integer
language plpgsql
security definer
set search_path=public
as $$
declare v_count integer;
begin
  if not public.has_permission('notifications.read') then
    raise exception 'unauthorized_transition: notification permission required' using errcode='42501';
  end if;
  update public.notifications set read_at=coalesce(read_at,now())
  where recipient_user_id=public.current_app_user_id()
    and (p_notification is null or notification_id=p_notification);
  get diagnostics v_count=row_count;
  return v_count;
end
$$;

create or replace function public.mission_lifecycle_guard()
returns trigger
language plpgsql
set search_path=public
as $$
declare
  v_rpc boolean:=coalesce(current_setting('mangroscan.lifecycle_rpc',true),'off')='on';
  v_material boolean;
begin
  if tg_op='INSERT' then
    new.revision:=greatest(coalesce(new.revision,1),1);
    if not v_rpc then
      new.status:='draft';
      new.approved_revision:=null;
      new.approved_by:=null;
    end if;
    return new;
  end if;

  v_material:=
    new.site_id is distinct from old.site_id
    or new.objective is distinct from old.objective
    or new.planned_start is distinct from old.planned_start
    or new.planned_end is distinct from old.planned_end
    or new.coverage_target_ha is distinct from old.coverage_target_ha
    or new.priority is distinct from old.priority;

  if not v_rpc and (
    new.status is distinct from old.status
    or new.approved_revision is distinct from old.approved_revision
    or new.submitted_by is distinct from old.submitted_by
    or new.submitted_at is distinct from old.submitted_at
    or new.reviewed_by is distinct from old.reviewed_by
    or new.reviewed_at is distinct from old.reviewed_at
    or new.review_notes is distinct from old.review_notes
    or new.rejection_reason is distinct from old.rejection_reason
    or new.requested_changes is distinct from old.requested_changes
  ) then
    raise exception 'unauthorized_transition: use a mission lifecycle RPC' using errcode='42501';
  end if;

  if not v_rpc and v_material then
    if old.status in('in_progress','completed','cancelled') then
      raise exception 'invalid_mission_state: execution-critical mission fields are locked' using errcode='P0001';
    end if;
    new.revision:=old.revision+1;
    new.status:=case when old.status='approved' then 'pending_approval' else 'draft' end;
    new.approved_revision:=null;
    new.approved_by:=null;
    new.reviewed_by:=null;
    new.reviewed_at:=null;
    new.review_notes:=null;
  elsif not v_rpc then
    new.revision:=old.revision;
  end if;
  return new;
end
$$;

drop trigger if exists survey_missions_lifecycle_guard on public.survey_missions;
create trigger survey_missions_lifecycle_guard
before insert or update on public.survey_missions
for each row execute function public.mission_lifecycle_guard();

create or replace function public.flight_lifecycle_guard()
returns trigger
language plpgsql
set search_path=public
as $$
declare
  v_rpc boolean:=coalesce(current_setting('mangroscan.lifecycle_rpc',true),'off')='on';
  v_material boolean;
begin
  if tg_op='INSERT' then
    new.revision:=greatest(coalesce(new.revision,1),1);
    if not v_rpc then
      new.status:='draft';
      new.review_status:='draft';
      new.approved_revision:=null;
    end if;
    return new;
  end if;

  v_material:=
    new.objective is distinct from old.objective
    or new.pilot_user_id is distinct from old.pilot_user_id
    or new.drone_id is distinct from old.drone_id
    or new.planned_start is distinct from old.planned_start
    or new.planned_altitude_m is distinct from old.planned_altitude_m
    or new.planned_route is distinct from old.planned_route
    or new.coverage_geom is distinct from old.coverage_geom;

  if not v_rpc and (
    new.status is distinct from old.status
    or new.review_status is distinct from old.review_status
    or new.submitted_for_review_at is distinct from old.submitted_for_review_at
    or new.reviewed_by is distinct from old.reviewed_by
    or new.reviewed_at is distinct from old.reviewed_at
    or new.review_notes is distinct from old.review_notes
    or new.downloaded_by is distinct from old.downloaded_by
    or new.downloaded_at is distinct from old.downloaded_at
    or new.completed_by is distinct from old.completed_by
  ) then
    raise exception 'unauthorized_transition: use a flight lifecycle RPC' using errcode='42501';
  end if;

  if not v_rpc and v_material then
    if old.status in('in_progress','completed','cancelled','failed') then
      raise exception 'invalid_flight_state: execution-critical flight fields are locked' using errcode='P0001';
    end if;
    new.revision:=old.revision+1;
    new.review_status:=case when old.review_status='approved' then 'pending_approval' else 'draft' end;
    new.status:='draft';
    new.approved_revision:=null;
    new.download_revision:=null;
    new.downloaded_by:=null;
    new.downloaded_at:=null;
    new.reviewed_by:=null;
    new.reviewed_at:=null;
    new.review_notes:=null;
  elsif not v_rpc then
    new.revision:=old.revision;
  end if;
  return new;
end
$$;

drop trigger if exists flight_sessions_lifecycle_guard on public.flight_sessions;
create trigger flight_sessions_lifecycle_guard
before insert or update on public.flight_sessions
for each row execute function public.flight_lifecycle_guard();

create or replace function public.reset_approved_mission_for_related_edit()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare v_mission uuid;
begin
  v_mission:=case
    when tg_op='DELETE' then old.mission_id
    else new.mission_id
  end;
  if exists(select 1 from public.survey_missions where mission_id=v_mission and status='approved') then
    perform set_config('mangroscan.lifecycle_rpc','on',true);
    update public.survey_missions set
      status='pending_approval',revision=revision+1,approved_revision=null,approved_by=null,
      reviewed_by=null,reviewed_at=null,review_notes=null,requested_changes=null,rejection_reason=null
    where mission_id=v_mission and status='approved';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'mission_team_members','mission_drone_assignments','mission_sensor_assignments',
    'mission_battery_assignments','mission_coverage_areas','mission_plot_assignments'
  ] loop
    execute format('drop trigger if exists %I_material_revision on public.%I',t,t);
    execute format(
      'create trigger %I_material_revision after insert or update or delete on public.%I for each row execute function public.reset_approved_mission_for_related_edit()',
      t,t
    );
  end loop;
end
$$;

create or replace function public.reset_approved_mission_for_flight_plan_edit()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare v_mission uuid; v_material boolean;
begin
  v_mission:=case when tg_op='DELETE' then old.mission_id else new.mission_id end;
  v_material:=tg_op<>'UPDATE'
    or new.objective is distinct from old.objective
    or new.pilot_user_id is distinct from old.pilot_user_id
    or new.drone_id is distinct from old.drone_id
    or new.planned_start is distinct from old.planned_start
    or new.planned_altitude_m is distinct from old.planned_altitude_m
    or new.planned_route is distinct from old.planned_route
    or new.coverage_geom is distinct from old.coverage_geom;
  if v_material and exists(
    select 1 from public.survey_missions where mission_id=v_mission and status='approved'
  ) then
    perform set_config('mangroscan.lifecycle_rpc','on',true);
    update public.survey_missions set
      status='pending_approval',revision=revision+1,approved_revision=null,approved_by=null,
      reviewed_by=null,reviewed_at=null,review_notes=null,requested_changes=null,rejection_reason=null
    where mission_id=v_mission and status='approved';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end
$$;
drop trigger if exists flight_sessions_material_revision on public.flight_sessions;
create trigger flight_sessions_material_revision
after insert or update or delete on public.flight_sessions
for each row execute function public.reset_approved_mission_for_flight_plan_edit();

create or replace function public.submit_mission_for_approval(
  p_mission uuid,p_expected_revision integer
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_mission public.survey_missions;
  v_actor uuid:=public.current_app_user_id();
  v_previous text;
  v_event text;
  v_user uuid;
begin
  if not public.has_permission('missions.submit_for_approval') then
    raise exception 'unauthorized_transition: mission submission permission required' using errcode='42501';
  end if;
  select * into v_mission from public.survey_missions where mission_id=p_mission for update;
  if not found or v_mission.organization_id<>public.current_user_organization_id()
    or not public.can_view_mission(p_mission) then
    raise exception 'unauthorized_transition: mission unavailable' using errcode='42501';
  end if;
  if v_mission.revision<>p_expected_revision then
    raise exception 'revision_conflict: mission revision changed' using errcode='P0001';
  end if;
  if v_mission.status='pending_approval' then return to_jsonb(v_mission); end if;
  if v_mission.status not in('draft','rejected','changes_requested') then
    raise exception 'invalid_mission_state: mission cannot be submitted from %',v_mission.status using errcode='P0001';
  end if;
  if nullif(btrim(v_mission.title),'') is null
    or nullif(btrim(v_mission.objective),'') is null
    or v_mission.site_id is null
    or v_mission.planned_start is null
    or v_mission.planned_end is null then
    raise exception 'mission_incomplete: required mission fields are missing' using errcode='P0001';
  end if;
  if not exists(select 1 from public.mission_team_members where mission_id=p_mission and team_role='researcher')
    or not exists(select 1 from public.mission_team_members where mission_id=p_mission and team_role='drone_operator') then
    raise exception 'mission_team_incomplete: Researcher and Drone Operator assignments are required' using errcode='P0001';
  end if;
  if not exists(select 1 from public.flight_sessions where mission_id=p_mission) then
    raise exception 'mission_flights_missing: at least one flight is required' using errcode='P0001';
  end if;
  if exists(select 1 from public.flight_sessions where mission_id=p_mission and nullif(btrim(objective),'') is null) then
    raise exception 'flight_objectives_missing: every flight requires an objective' using errcode='P0001';
  end if;
  v_previous:=v_mission.status;
  v_event:=format('mission:%s:revision:%s:submitted',p_mission,v_mission.revision);
  perform set_config('mangroscan.lifecycle_rpc','on',true);
  update public.survey_missions set
    status='pending_approval',submitted_by=v_actor,submitted_at=now(),
    reviewed_by=null,reviewed_at=null,review_notes=null,rejection_reason=null,requested_changes=null
  where mission_id=p_mission returning * into v_mission;
  insert into public.workflow_approval_history(
    organization_id,entity_type,entity_id,event_type,submitted_by,submitted_at,
    notes,revision,previous_status,new_status,event_key
  ) values(
    v_mission.organization_id,'mission',p_mission,'submitted',v_actor,v_mission.submitted_at,
    null,v_mission.revision,v_previous,'pending_approval',v_event
  ) on conflict(event_key) do nothing;
  for v_user in
    select u.user_id
    from public.users u
    join public.user_roles ur using(user_id)
    join public.roles r using(role_id)
    join public.role_permissions rp using(role_id)
    join public.permissions p using(permission_id)
    where u.organization_id=v_mission.organization_id and u.status='active'
      and r.code='environmental_specialist' and p.code='mission_approvals.manage'
  loop
    perform public.create_workflow_notification(
      v_user,'mission_submitted','Mission awaiting approval',
      format('%s · %s was submitted for review.',v_mission.mission_code,v_mission.title),
      v_event,p_mission,null,null,null,null,v_actor,
      '/environment/validation-dashboard',
      jsonb_build_object('revision',v_mission.revision)
    );
  end loop;
  perform public.write_workflow_audit(
    'mission.submit','survey_missions',p_mission,
    jsonb_build_object('status',v_previous),
    jsonb_build_object('status','pending_approval','revision',v_mission.revision),v_actor
  );
  return to_jsonb(v_mission);
end
$$;

create or replace function public.create_researcher_mission_journey_v2(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_result jsonb;
  v_mission uuid;
  v_sortie jsonb;
begin
  v_result:=public.create_researcher_mission_journey(p_payload);
  v_mission:=(v_result->>'mission_id')::uuid;
  for v_sortie in select value from jsonb_array_elements(coalesce(p_payload->'sorties','[]'::jsonb))
  loop
    if nullif(btrim(v_sortie->>'objective'),'') is null then
      raise exception 'flight_objectives_missing: every flight requires an objective' using errcode='P0001';
    end if;
    update public.flight_sessions set objective=btrim(v_sortie->>'objective')
    where mission_id=v_mission and sortie_code=btrim(v_sortie->>'sortie_code');
  end loop;
  return v_result || jsonb_build_object('status','draft');
end
$$;

create or replace function public.review_mission_approval(
  p_mission uuid,p_decision text,p_notes text,p_expected_revision integer
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_mission public.survey_missions;
  v_actor uuid:=public.current_app_user_id();
  v_recipient uuid;
  v_event text;
  v_status text;
begin
  if not public.has_permission('mission_approvals.manage') or not public.has_role('environmental_specialist') then
    raise exception 'unauthorized_transition: Environmental Specialist approval permission required' using errcode='42501';
  end if;
  if p_decision not in('approved','rejected','changes_requested') then
    raise exception 'invalid_decision: expected approved, rejected, or changes_requested' using errcode='P0001';
  end if;
  if p_decision<>'approved' and nullif(btrim(p_notes),'') is null then
    raise exception 'review_reason_required: rejection or requested changes require a reason' using errcode='P0001';
  end if;
  select * into v_mission from public.survey_missions where mission_id=p_mission for update;
  if not found or v_mission.organization_id<>public.current_user_organization_id() then
    raise exception 'unauthorized_transition: mission unavailable' using errcode='42501';
  end if;
  if v_mission.created_by=v_actor then
    raise exception 'separation_of_duties: a creator cannot approve their own mission' using errcode='42501';
  end if;
  if v_mission.revision<>p_expected_revision then
    raise exception 'revision_conflict: mission revision changed' using errcode='P0001';
  end if;
  if v_mission.status=p_decision and v_mission.reviewed_by=v_actor then return to_jsonb(v_mission); end if;
  if v_mission.status<>'pending_approval' then
    raise exception 'invalid_mission_state: mission is not pending approval' using errcode='P0001';
  end if;
  v_event:=format('mission:%s:revision:%s:%s',p_mission,v_mission.revision,p_decision);
  v_status:=p_decision;
  perform set_config('mangroscan.lifecycle_rpc','on',true);
  update public.survey_missions set
    status=v_status,reviewed_by=v_actor,reviewed_at=now(),review_notes=nullif(btrim(p_notes),''),
    approved_by=case when p_decision='approved' then v_actor else null end,
    approved_revision=case when p_decision='approved' then revision else null end,
    rejection_reason=case when p_decision='rejected' then nullif(btrim(p_notes),'') else null end,
    requested_changes=case when p_decision='changes_requested' then nullif(btrim(p_notes),'') else null end
  where mission_id=p_mission returning * into v_mission;
  insert into public.workflow_approval_history(
    organization_id,entity_type,entity_id,event_type,submitted_by,submitted_at,
    reviewer_id,decided_at,notes,revision,previous_status,new_status,event_key
  ) values(
    v_mission.organization_id,'mission',p_mission,p_decision,v_mission.submitted_by,v_mission.submitted_at,
    v_actor,v_mission.reviewed_at,p_notes,v_mission.revision,'pending_approval',v_status,v_event
  ) on conflict(event_key) do nothing;
  for v_recipient in
    select distinct x.user_id from (
      select v_mission.created_by as user_id
      union
      select user_id from public.mission_team_members
      where mission_id=p_mission and team_role='researcher'
    ) x where x.user_id is not null
  loop
    perform public.create_workflow_notification(
      v_recipient,'mission_'||p_decision,
      case p_decision when 'approved' then 'Mission approved' when 'rejected' then 'Mission rejected' else 'Mission changes requested' end,
      format('%s · %s. %s',v_mission.mission_code,replace(p_decision,'_',' '),coalesce(nullif(btrim(p_notes),''),'Ready for flight submission.')),
      v_event,p_mission,null,null,null,null,v_actor,
      '/research/missions/'||p_mission::text,
      jsonb_build_object('revision',v_mission.revision,'decision',p_decision)
    );
  end loop;
  perform public.write_workflow_audit(
    'mission.'||p_decision,'survey_missions',p_mission,
    jsonb_build_object('status','pending_approval'),
    jsonb_build_object('status',v_status,'revision',v_mission.revision,'notes',p_notes),v_actor
  );
  return to_jsonb(v_mission);
end
$$;

create or replace function public.submit_flight_for_approval(
  p_flight uuid,p_expected_revision integer
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_flight public.flight_sessions;
  v_mission public.survey_missions;
  v_actor uuid:=public.current_app_user_id();
  v_previous text;
  v_event text;
  v_user uuid;
begin
  if not public.has_permission('flight_sessions.submit_for_approval') then
    raise exception 'unauthorized_transition: flight submission permission required' using errcode='42501';
  end if;
  select * into v_flight from public.flight_sessions where flight_session_id=p_flight for update;
  select * into v_mission from public.survey_missions where mission_id=v_flight.mission_id;
  if not found or v_mission.organization_id<>public.current_user_organization_id()
    or not public.can_view_mission(v_flight.mission_id) then
    raise exception 'unauthorized_transition: flight unavailable' using errcode='42501';
  end if;
  if v_flight.revision<>p_expected_revision then
    raise exception 'revision_conflict: flight revision changed' using errcode='P0001';
  end if;
  if v_flight.review_status='pending_approval' then return to_jsonb(v_flight); end if;
  if v_mission.status<>'approved' then
    raise exception 'mission_not_approved: approve the parent mission first' using errcode='P0001';
  end if;
  if v_flight.review_status not in('draft','rejected','changes_requested') then
    raise exception 'invalid_flight_state: flight cannot be submitted from %',v_flight.review_status using errcode='P0001';
  end if;
  if nullif(btrim(v_flight.objective),'') is null then
    raise exception 'flight_objectives_missing: define the flight objective before submission' using errcode='P0001';
  end if;
  if v_flight.planned_start is null or v_flight.pilot_user_id is null or v_flight.drone_id is null
    or v_flight.planned_altitude_m is null or v_flight.planned_route is null then
    raise exception 'flight_plan_incomplete: schedule, pilot, drone, altitude, and route are required' using errcode='P0001';
  end if;
  if not exists(select 1 from public.mission_sensor_assignments where mission_id=v_flight.mission_id and unassigned_at is null)
    or not exists(select 1 from public.mission_battery_assignments where mission_id=v_flight.mission_id and unassigned_at is null) then
    raise exception 'flight_resources_incomplete: assigned sensor and battery are required' using errcode='P0001';
  end if;
  v_previous:=v_flight.review_status;
  v_event:=format('flight:%s:revision:%s:submitted',p_flight,v_flight.revision);
  perform set_config('mangroscan.lifecycle_rpc','on',true);
  update public.flight_sessions set
    review_status='pending_approval',status='draft',submitted_for_review_at=now(),
    reviewed_by=null,reviewed_at=null,review_notes=null,rejection_reason=null,requested_changes=null
  where flight_session_id=p_flight returning * into v_flight;
  insert into public.workflow_approval_history(
    organization_id,entity_type,entity_id,event_type,submitted_by,submitted_at,
    notes,revision,previous_status,new_status,event_key
  ) values(
    v_mission.organization_id,'flight',p_flight,'submitted',v_actor,v_flight.submitted_for_review_at,
    null,v_flight.revision,v_previous,'pending_approval',v_event
  ) on conflict(event_key) do nothing;
  for v_user in
    select u.user_id
    from public.users u
    join public.user_roles ur using(user_id)
    join public.roles r using(role_id)
    join public.role_permissions rp using(role_id)
    join public.permissions p using(permission_id)
    where u.organization_id=v_mission.organization_id and u.status='active'
      and r.code='environmental_specialist' and p.code='flight_approvals.manage'
  loop
    perform public.create_workflow_notification(
      v_user,'flight_submitted','Flight awaiting approval',
      format('%s · %s was submitted for review.',v_mission.mission_code,v_flight.sortie_code),
      v_event,v_mission.mission_id,p_flight,null,null,null,v_actor,
      '/environment/validation-dashboard',
      jsonb_build_object('revision',v_flight.revision,'objective',v_flight.objective)
    );
  end loop;
  perform public.write_workflow_audit(
    'flight.submit','flight_sessions',p_flight,
    jsonb_build_object('review_status',v_previous),
    jsonb_build_object('review_status','pending_approval','revision',v_flight.revision),v_actor
  );
  return to_jsonb(v_flight);
end
$$;

create or replace function public.review_flight_approval(
  p_flight uuid,p_decision text,p_notes text,p_expected_revision integer
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_flight public.flight_sessions;
  v_mission public.survey_missions;
  v_actor uuid:=public.current_app_user_id();
  v_event text;
  v_recipient uuid;
begin
  if not public.has_permission('flight_approvals.manage') or not public.has_role('environmental_specialist') then
    raise exception 'unauthorized_transition: Environmental Specialist approval permission required' using errcode='42501';
  end if;
  if p_decision not in('approved','rejected','changes_requested') then
    raise exception 'invalid_decision: expected approved, rejected, or changes_requested' using errcode='P0001';
  end if;
  if p_decision<>'approved' and nullif(btrim(p_notes),'') is null then
    raise exception 'review_reason_required: rejection or requested changes require a reason' using errcode='P0001';
  end if;
  select * into v_flight from public.flight_sessions where flight_session_id=p_flight for update;
  select * into v_mission from public.survey_missions where mission_id=v_flight.mission_id;
  if not found or v_mission.organization_id<>public.current_user_organization_id() then
    raise exception 'unauthorized_transition: flight unavailable' using errcode='42501';
  end if;
  if v_mission.status<>'approved' then
    raise exception 'mission_not_approved: parent mission approval is required' using errcode='P0001';
  end if;
  if v_flight.pilot_user_id=v_actor or v_flight.created_by=v_actor then
    raise exception 'separation_of_duties: a pilot or creator cannot approve their own flight' using errcode='42501';
  end if;
  if v_flight.revision<>p_expected_revision then
    raise exception 'revision_conflict: flight revision changed' using errcode='P0001';
  end if;
  if v_flight.review_status=p_decision and v_flight.reviewed_by=v_actor then return to_jsonb(v_flight); end if;
  if v_flight.review_status<>'pending_approval' then
    raise exception 'invalid_flight_state: flight is not pending approval' using errcode='P0001';
  end if;
  v_event:=format('flight:%s:revision:%s:%s',p_flight,v_flight.revision,p_decision);
  perform set_config('mangroscan.lifecycle_rpc','on',true);
  update public.flight_sessions set
    review_status=p_decision,
    status=case when p_decision='approved' then 'available_for_download'
      when p_decision='rejected' then 'rejected' else 'draft' end,
    reviewed_by=v_actor,reviewed_at=now(),review_notes=nullif(btrim(p_notes),''),
    approved_revision=case when p_decision='approved' then revision else null end,
    rejection_reason=case when p_decision='rejected' then nullif(btrim(p_notes),'') else null end,
    requested_changes=case when p_decision='changes_requested' then nullif(btrim(p_notes),'') else null end,
    downloaded_by=null,downloaded_at=null,download_revision=null
  where flight_session_id=p_flight returning * into v_flight;
  insert into public.workflow_approval_history(
    organization_id,entity_type,entity_id,event_type,submitted_by,submitted_at,
    reviewer_id,decided_at,notes,revision,previous_status,new_status,event_key
  ) values(
    v_mission.organization_id,'flight',p_flight,p_decision,null,v_flight.submitted_for_review_at,
    v_actor,v_flight.reviewed_at,p_notes,v_flight.revision,'pending_approval',p_decision,v_event
  ) on conflict(event_key) do nothing;
  for v_recipient in
    select distinct x.user_id from (
      select v_mission.created_by as user_id
      union
      select user_id from public.mission_team_members
      where mission_id=v_mission.mission_id and team_role='researcher'
      union
      select v_flight.pilot_user_id where p_decision='approved'
    ) x where x.user_id is not null
  loop
    perform public.create_workflow_notification(
      v_recipient,
      case when v_recipient=v_flight.pilot_user_id and p_decision='approved'
        then 'flight_available_for_download' else 'flight_'||p_decision end,
      case
        when v_recipient=v_flight.pilot_user_id and p_decision='approved' then 'Approved flight ready to download'
        when p_decision='approved' then 'Flight approved'
        when p_decision='rejected' then 'Flight rejected'
        else 'Flight changes requested'
      end,
      format('%s · %s · %s. %s',v_mission.mission_code,v_flight.sortie_code,
        replace(p_decision,'_',' '),coalesce(nullif(btrim(p_notes),''),'Available for mobile download.')),
      v_event,v_mission.mission_id,p_flight,null,null,null,v_actor,
      case when v_recipient=v_flight.pilot_user_id then '/missions' else '/research/missions/'||v_mission.mission_id::text end,
      jsonb_build_object('revision',v_flight.revision,'decision',p_decision)
    );
  end loop;
  perform public.write_workflow_audit(
    'flight.'||p_decision,'flight_sessions',p_flight,
    jsonb_build_object('review_status','pending_approval'),
    jsonb_build_object('review_status',p_decision,'status',v_flight.status,'revision',v_flight.revision),v_actor
  );
  return to_jsonb(v_flight);
end
$$;

-- Compatibility aliases now follow the pre-execution approval semantics.
create or replace function public.submit_flight_for_review(p_flight uuid)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare v_revision integer;
begin
  select revision into v_revision from public.flight_sessions where flight_session_id=p_flight;
  perform public.submit_flight_for_approval(p_flight,v_revision);
end
$$;

create or replace function public.review_flight(p_flight uuid,p_decision text,p_notes text)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare v_revision integer; v_decision text;
begin
  select revision into v_revision from public.flight_sessions where flight_session_id=p_flight;
  v_decision:=case p_decision
    when 'approved_for_processing' then 'approved'
    when 'needs_recapture' then 'changes_requested'
    else p_decision
  end;
  perform public.review_flight_approval(p_flight,v_decision,p_notes,v_revision);
end
$$;

-- Environmental Specialist access is driven by actual submitted lifecycle state.
create or replace function public.can_view_mission(p_mission uuid)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select
    public.has_role('system_administrator')
    or exists(
      select 1 from public.survey_missions m
      where m.mission_id=p_mission
        and m.organization_id=public.current_user_organization_id()
        and (
          m.created_by=public.current_app_user_id()
          or public.is_assigned_to_mission(p_mission)
          or (
            public.has_role('environmental_specialist')
            and (
              m.status in('pending_approval','approved','in_progress','completed')
              or exists(select 1 from public.flight_sessions f
                where f.mission_id=m.mission_id and f.review_status<>'draft')
            )
          )
        )
    )
$$;

drop policy if exists missions_read on public.survey_missions;
drop policy if exists operator_assigned_missions on public.survey_missions;

create or replace function public.mobile_can_access_mission(p_mission uuid)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select exists(
    select 1
    from public.survey_missions m
    where m.mission_id=p_mission
      and m.organization_id=public.current_user_organization_id()
      and m.status in('approved','in_progress','completed')
      and exists(
        select 1 from public.flight_sessions f
        where f.mission_id=m.mission_id
          and f.pilot_user_id=public.current_app_user_id()
          and f.review_status='approved'
          and f.status in('available_for_download','downloaded','in_progress','completed')
      )
  )
$$;

create or replace function public.mobile_can_access_flight(p_flight uuid)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select exists(
    select 1
    from public.flight_sessions f
    join public.survey_missions m using(mission_id)
    where f.flight_session_id=p_flight
      and f.pilot_user_id=public.current_app_user_id()
      and f.review_status='approved'
      and f.status in('available_for_download','downloaded','in_progress','completed')
      and m.organization_id=public.current_user_organization_id()
      and m.status in('approved','in_progress','completed')
  )
$$;

create policy missions_read on public.survey_missions for select to authenticated using(
  organization_id=public.current_user_organization_id()
  and (
    public.has_role('system_administrator')
    or public.has_role('researcher')
    or public.has_role('environmental_specialist')
    or (public.has_role('drone_operator') and public.mobile_can_access_mission(mission_id))
  )
);

drop policy if exists flights_read on public.flight_sessions;
drop policy if exists operator_own_flights_read on public.flight_sessions;
drop policy if exists specialist_flights_read on public.flight_sessions;
create policy flights_read on public.flight_sessions for select to authenticated using(
  exists(
    select 1 from public.survey_missions m
    where m.mission_id=flight_sessions.mission_id
      and m.organization_id=public.current_user_organization_id()
      and (
        public.has_role('system_administrator')
        or public.has_role('researcher')
        or public.has_role('environmental_specialist')
        or (public.has_role('drone_operator') and public.mobile_can_access_flight(flight_session_id))
      )
  )
);

drop policy if exists operator_own_flights_update on public.flight_sessions;
drop policy if exists own_checklists on public.flight_checklists;
create policy operator_checklists_read on public.flight_checklists for select to authenticated using(
  public.mobile_can_access_flight(flight_session_id)
);

-- Approval queues are no longer post-flight or synthetic.
create or replace function public.get_flights_pending_review()
returns setof jsonb
language sql
stable
security definer
set search_path=public
as $$
  select jsonb_build_object(
    'flight',to_jsonb(f),
    'mission_code',m.mission_code,'mission_title',m.title,
    'site_name',s.name,'pilot_name',coalesce(u.display_name,u.email),
    'submitted_by_name',coalesce(submitter.display_name,submitter.email)
  )
  from public.flight_sessions f
  join public.survey_missions m using(mission_id)
  join public.survey_sites s using(site_id)
  left join public.users u on u.user_id=f.pilot_user_id
  left join public.workflow_approval_history h on
    h.entity_type='flight' and h.entity_id=f.flight_session_id
    and h.event_type='submitted' and h.revision=f.revision
  left join public.users submitter on submitter.user_id=h.submitted_by
  where public.has_permission('flight_approvals.read')
    and f.review_status='pending_approval'
    and m.organization_id=public.current_user_organization_id()
  order by f.submitted_for_review_at
$$;

revoke all on function public.create_workflow_notification(uuid,text,text,text,text,uuid,uuid,uuid,uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
revoke all on function public.write_workflow_audit(text,text,uuid,jsonb,jsonb,uuid) from public,anon,authenticated;
revoke all on function public.mission_lifecycle_guard() from public,anon,authenticated;
revoke all on function public.flight_lifecycle_guard() from public,anon,authenticated;
revoke all on function public.reset_approved_mission_for_related_edit() from public,anon,authenticated;
revoke all on function public.reset_approved_mission_for_flight_plan_edit() from public,anon,authenticated;
revoke all on function public.mobile_can_access_mission(uuid) from public,anon;
revoke all on function public.mobile_can_access_flight(uuid) from public,anon;
grant execute on function public.mobile_can_access_mission(uuid) to authenticated;
grant execute on function public.mobile_can_access_flight(uuid) to authenticated;
revoke all on function public.mark_notification_read(uuid) from public,anon;
revoke all on function public.submit_mission_for_approval(uuid,integer) from public,anon;
revoke all on function public.create_researcher_mission_journey_v2(jsonb) from public,anon;
revoke all on function public.review_mission_approval(uuid,text,text,integer) from public,anon;
revoke all on function public.submit_flight_for_approval(uuid,integer) from public,anon;
revoke all on function public.review_flight_approval(uuid,text,text,integer) from public,anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.submit_mission_for_approval(uuid,integer) to authenticated;
grant execute on function public.create_researcher_mission_journey_v2(jsonb) to authenticated;
grant execute on function public.review_mission_approval(uuid,text,text,integer) to authenticated;
grant execute on function public.submit_flight_for_approval(uuid,integer) to authenticated;
grant execute on function public.review_flight_approval(uuid,text,text,integer) to authenticated;

do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
    and not exists(
      select 1 from pg_publication_tables
      where pubname='supabase_realtime' and schemaname='public' and tablename='notifications'
    ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end
$$;
