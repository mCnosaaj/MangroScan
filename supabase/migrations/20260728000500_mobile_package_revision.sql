-- Include changes to downloaded child/reference records in the mission package
-- revision without duplicating the canonical package query.

alter function public.get_mobile_assigned_mission_packages(uuid)
  rename to get_mobile_assigned_mission_packages_base;

revoke all on function public.get_mobile_assigned_mission_packages_base(uuid)
  from public,anon,authenticated;

create or replace function public.get_mobile_assigned_mission_packages(
  p_mission_id uuid default null
)
returns jsonb
language sql
stable
security definer
set search_path=public
as $$
  with package_items as (
    select value as item
    from jsonb_array_elements(
      public.get_mobile_assigned_mission_packages_base(p_mission_id)
    )
  ),
  revisions as (
    select
      p.item,
      greatest(
        m.updated_at,
        s.updated_at,
        coalesce((
          select max(f.updated_at)
          from public.flight_sessions f
          where f.mission_id=m.mission_id
        ),'-infinity'::timestamptz),
        coalesce((
          select max(c.updated_at)
          from public.flight_checklists c
          join public.flight_sessions f using(flight_session_id)
          where f.mission_id=m.mission_id
        ),'-infinity'::timestamptz),
        coalesce((
          select max(t.updated_at)
          from public.flight_checklist_templates t
          where t.organization_id=m.organization_id and t.is_active
        ),'-infinity'::timestamptz),
        coalesce((
          select max(v.updated_at)
          from public.validation_sessions v
          where v.mission_id=m.mission_id
        ),'-infinity'::timestamptz)
      ) as package_updated_at
    from package_items p
    join public.survey_missions m
      on m.mission_id=(p.item->'mission'->>'mission_id')::uuid
    join public.survey_sites s using(site_id)
  )
  select coalesce(jsonb_agg(
    item || jsonb_build_object(
      'server_updated_at',package_updated_at,
      'mission_revision',extract(epoch from package_updated_at)::bigint
    )
  ),'[]'::jsonb)
  from revisions
$$;

revoke all on function public.get_mobile_assigned_mission_packages(uuid)
  from public,anon;
grant execute on function public.get_mobile_assigned_mission_packages(uuid)
  to authenticated;
