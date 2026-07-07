-- Optional: seed the missions the app previously shipped as mock data, so the
-- dashboard isn't empty after your first real login. Run after schema.sql.
-- User profiles are NOT seeded here -- they're created automatically when
-- someone signs up through the app (see the on_auth_user_created trigger).

insert into public.missions
  (code, title, site_id, site_name, objective, planned_start, planned_end, actual_start, actual_end, status, coverage_target, coverage_completed, team, drone_id, sensor_ids, approved_by, notes)
values
  ('MSN-2026-014', 'Tanjay Boardwalk Tourism Site', 'site-01', 'North Bais Bay Mangrove Reserve', 'Detect trees, classify species, and estimate canopy height', '2026-07-02T06:30', '2026-07-02T11:30', '2026-07-02T06:42', null, 'in_progress', 16, 9.8, array['Dr. Mara Villanueva','Paolo Reyes','Ana Lim'], 'DRN-M350-01', array['SNS-L2-01','SNS-RGB-01'], 'Engr. Rina Flores', 'Prioritize plots P-03 and P-04 after recent tidal disturbance.'),
  ('MSN-2026-015', 'Dauin Species Ground-Truth Flyover', 'site-02', 'Dauin Coastal Monitoring Site', 'Generate species distribution records for field validation', '2026-07-05T07:00', '2026-07-05T10:00', null, null, 'planned', 12, 0, array['Leah Ramos','Miguel Santos'], 'DRN-M3E-02', array['SNS-RGB-02','SNS-GPS-02'], 'Dr. Mara Villanueva', 'Coordinate validation markers with field team.'),
  ('MSN-2026-011', 'Manjuyod Restoration Baseline', 'site-03', 'Manjuyod Restoration Block', 'Baseline automated tree count and height approximation', '2026-06-28T06:00', '2026-06-28T09:00', null, null, 'postponed', 10, 0, array['Paolo Reyes','Carlo Dizon'], 'DRN-M350-01', array['SNS-L2-01'], 'Engr. Rina Flores', 'Awaiting safe wind conditions and boundary confirmation.'),
  ('MSN-2026-009', 'Siit Mangrove Ecopark', 'site-04', 'Siit Mangrove Ecopark, Siaton', 'Capture RGB and LiDAR validation dataset', '2026-06-20T06:00', '2026-06-20T10:00', '2026-06-20T06:10', '2026-06-20T09:44', 'completed', 14, 14, array['Miguel Santos','Ana Lim'], 'DRN-M350-01', array['SNS-L2-01','SNS-RGB-01'], 'Dr. Mara Villanueva', 'All target plots captured.'),
  ('MSN-2026-007', 'Dauin Post-Storm Rapid Assessment', 'site-02', 'Dauin Coastal Monitoring Site', 'Assess canopy disturbance after severe weather', '2026-06-12T07:00', '2026-06-12T09:30', '2026-06-12T07:11', '2026-06-12T07:29', 'failed', 8, 1.1, array['Carlo Dizon'], 'DRN-M3E-02', array['SNS-RGB-02'], 'Engr. Rina Flores', 'Flight failed after GPS/IMU inconsistency.'),
  ('MSN-2026-006', 'Campuyo Tidal Channel Survey', 'site-03', 'Manjuyod Restoration Block', 'Map young stands beside the tidal channel', '2026-06-10T06:30', '2026-06-10T08:30', null, null, 'cancelled', 6, 0, array['Paolo Reyes'], 'DRN-M3E-02', array['SNS-RGB-02'], 'Dr. Mara Villanueva', 'Access permission withdrawn for scheduled date.'),
  ('MSN-2026-012', 'Dauin Monitoring Plot Reflight', 'site-02', 'Dauin Coastal Monitoring Site', 'Recapture rejected imagery from plot DP-04', '2026-07-01T06:30', '2026-07-01T08:00', null, null, 'rescheduled', 3.5, 0, array['Leah Ramos','Carlo Dizon'], 'DRN-M3E-02', array['SNS-RGB-02'], 'Engr. Rina Flores', 'Moved to July 6 due to spring tide.'),
  ('MSN-2026-016', 'Katunggan Boardwalk, Mangrove River & Vanilla Beach in Sta. Catalina', 'site-01', 'Sta. Catalina, Negros Oriental', 'Baseline drone survey and species detection for the Katunggan boardwalk stand', '2026-07-08T06:30', '2026-07-08T10:30', null, null, 'planned', 12, 0, array['Leah Ramos','Miguel Santos'], 'DRN-M3E-02', array['SNS-RGB-02'], 'Dr. Mara Villanueva', 'New ecotourism monitoring site onboarding.')
on conflict (code) do nothing;

insert into public.mission_history (mission_id, status, changed_at, changed_by, reason, new_planned_date)
select m.id, h.status, h.changed_at, h.changed_by, h.reason, h.new_planned_date
from public.missions m
join (values
  ('MSN-2026-014', 'planned', '2026-06-18 09:20', 'Dr. Mara Villanueva', null::text, null::text),
  ('MSN-2026-014', 'in_progress', '2026-07-02 06:42', 'Paolo Reyes', null, null),
  ('MSN-2026-015', 'planned', '2026-06-22 14:05', 'Leah Ramos', null, null),
  ('MSN-2026-016', 'planned', '2026-07-07 09:00', 'Dr. Mara Villanueva', null, null),
  ('MSN-2026-011', 'planned', '2026-06-12 11:30', 'Dr. Mara Villanueva', null, null),
  ('MSN-2026-011', 'postponed', '2026-06-27 16:40', 'Paolo Reyes', 'Wind forecast exceeds operational threshold', '2026-07-08'),
  ('MSN-2026-009', 'completed', '2026-06-20 09:44', 'Miguel Santos', null, null),
  ('MSN-2026-007', 'failed', '2026-06-12 07:29', 'Carlo Dizon', 'GPS/IMU inconsistency', null),
  ('MSN-2026-006', 'cancelled', '2026-06-09 13:10', 'Dr. Mara Villanueva', 'Temporary access restriction', null),
  ('MSN-2026-012', 'rescheduled', '2026-06-30 10:15', 'Leah Ramos', 'Unsafe spring tide access', '2026-07-06')
) as h(code, status, changed_at, changed_by, reason, new_planned_date) on h.code = m.code
where not exists (
  select 1 from public.mission_history existing
  where existing.mission_id = m.id and existing.status = h.status and existing.changed_at = h.changed_at
);
