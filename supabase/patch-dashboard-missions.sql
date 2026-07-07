-- Dashboard mission timeline update.
-- Run in Supabase Dashboard -> SQL Editor (it runs with elevated rights, so RLS
-- will not block these writes). After running, refresh the MangroScan app (F5)
-- to see the changes -- missions are loaded once at login.

-- 0. Siit Mangrove Ecopark is a real site in Siaton (near Tambobo Bay /
--    Bonbonon), not North Bais Bay. Give it its own survey site so both the
--    Sites layer and the mission pin land in the right place on the map.
--    Coordinates are an approximate area pin (9.1346, 123.2378) -- adjust to
--    the exact boardwalk GPS point if you have it, via Survey Sites in the app
--    or another `update public.survey_sites set latitude = ..., longitude = ...`.
insert into public.survey_sites
  (id, code, name, barangay, city, province, area_hectares, environment_type,
   boundary_defined, monitoring_plots, access_notes, access_permission, status, latitude, longitude)
values
  ('site-04', 'SIT-STN-04', 'Siit Mangrove Ecopark', 'Bonbonon', 'Siaton', 'Negros Oriental',
   15.2, 'Ecotourism mangrove boardwalk', true, 3,
   'Coordinate with the ecopark caretakers before flights; boardwalk stays open to visitors.',
   'LGU tourism office endorsement', 'active', 9.1346, 123.2378)
on conflict (id) do nothing;

-- 1. Rename two existing missions shown on the dashboard timeline, and point
--    MSN-2026-009 at the new Siit site so its map pin moves to Siaton.
update public.missions
  set title = 'Siit Mangrove Ecopark', site_id = 'site-04', site_name = 'Siit Mangrove Ecopark, Siaton'
  where code = 'MSN-2026-009';
update public.missions set title = 'Tanjay Boardwalk Tourism Site' where code = 'MSN-2026-014';

-- 2. Add a new mission for the Sta. Catalina ecotourism site.
--    site_id 'site-01' is reused only to stay foreign-key-safe; the visible
--    sub-label comes from site_name below. Point it at a real Sta. Catalina
--    survey site later if you add one.
insert into public.missions
  (code, title, site_id, site_name, objective, planned_start, planned_end, actual_start, actual_end,
   status, coverage_target, coverage_completed, team, drone_id, sensor_ids, approved_by, notes)
values
  ('MSN-2026-016',
   'Katunggan Boardwalk, Mangrove River & Vanilla Beach in Sta. Catalina',
   'site-01', 'Sta. Catalina, Negros Oriental',
   'Baseline drone survey and species detection for the Katunggan boardwalk stand',
   '2026-07-08T06:30', '2026-07-08T10:30', null, null,
   'planned', 12, 0,
   array['Leah Ramos','Miguel Santos'], 'DRN-M3E-02', array['SNS-RGB-02'],
   'Dr. Mara Villanueva', 'New ecotourism monitoring site onboarding.')
on conflict (code) do nothing;

-- 3. Give the new mission a status-history entry (so it renders consistently).
insert into public.mission_history (mission_id, status, changed_at, changed_by, reason, new_planned_date)
select m.id, 'planned', '2026-07-07 09:00', 'Dr. Mara Villanueva', null, null
from public.missions m
where m.code = 'MSN-2026-016'
  and not exists (
    select 1 from public.mission_history h where h.mission_id = m.id and h.status = 'planned'
  );
