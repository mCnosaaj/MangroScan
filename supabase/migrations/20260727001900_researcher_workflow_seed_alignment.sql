-- Backfill the already-seeded development mission when those deterministic
-- fixture IDs exist. This is a no-op in projects without the demo seed.
do $$
begin
  if exists (
    select 1 from public.survey_missions
    where mission_id = '50000000-0000-4000-8000-000000000001'
  ) then
    update public.survey_missions
    set priority = 'high',
        notes = 'Seeded complete mission journey with team, hardware, batteries, sorties, and coverage.'
    where mission_id = '50000000-0000-4000-8000-000000000001';

    insert into public.mission_plot_assignments(mission_id, plot_id, assigned_by)
    select
      '50000000-0000-4000-8000-000000000001',
      p.plot_id,
      '21000000-0000-4000-8000-000000000002'
    from public.monitoring_plots p
    where p.plot_id in (
      '32000000-0000-4000-8000-000000000001',
      '32000000-0000-4000-8000-000000000002',
      '32000000-0000-4000-8000-000000000003'
    )
    on conflict(mission_id, plot_id) do update set assigned_by = excluded.assigned_by;

    insert into public.mission_coverage_areas(
      mission_coverage_id, mission_id, coverage_type, coverage_geom, source, created_by
    )
    values (
      '74600000-0000-4000-8000-000000000001',
      '50000000-0000-4000-8000-000000000001',
      'planned',
      st_geomfromtext(
        'POLYGON((123.13795 9.06830,123.14005 9.06830,123.14005 9.07050,123.13795 9.07050,123.13795 9.06830))',
        4326
      ),
      'seed_approximation',
      '21000000-0000-4000-8000-000000000002'
    )
    on conflict(mission_coverage_id) do update set
      coverage_geom = excluded.coverage_geom,
      source = excluded.source,
      updated_at = now();

    update public.flight_sessions f
    set planned_start = coalesce(f.started_at, m.planned_start),
        planned_route = (
          select st_makeline(w.waypoint_location order by w.sequence_no)
          from public.flight_waypoints w
          where w.flight_session_id = f.flight_session_id
        ),
        coverage_geom = st_geomfromtext(
          case f.sortie_code
            when 'FLIGHT-SIIT-001' then 'POLYGON((123.13800 9.06835,123.13865 9.06835,123.13865 9.07045,123.13800 9.07045,123.13800 9.06835))'
            when 'FLIGHT-SIIT-002' then 'POLYGON((123.13865 9.06835,123.13935 9.06835,123.13935 9.07045,123.13865 9.07045,123.13865 9.06835))'
            else 'POLYGON((123.13935 9.06835,123.14000 9.06835,123.14000 9.07045,123.13935 9.07045,123.13935 9.06835))'
          end,
          4326
        )
    from public.survey_missions m
    where f.mission_id = m.mission_id
      and f.mission_id = '50000000-0000-4000-8000-000000000001';
  end if;
end
$$;
