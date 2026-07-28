-- Required system configuration only; safe and idempotent.
insert into public.roles(code,display_name) values
('system_administrator','System Administrator'),('researcher','Researcher'),
('environmental_specialist','Environmental Specialist') on conflict(code) do update set display_name=excluded.display_name;
insert into public.permissions(code,description)
select code,'MangroScan enterprise permission' from unnest(array[
'hardware.drones.read','hardware.drones.manage','hardware.sensors.read','hardware.sensors.manage',
'hardware.calibrations.read','hardware.calibrations.manage','audit_logs.read','users.read','users.manage',
'roles.read','roles.manage','permissions.read','permissions.manage','ai_models.read','ai_models.manage',
'ai_model_versions.read','ai_model_versions.manage','dashboard.analytics.read','confidence_results.read',
'confidence_results.flag','validation_sessions.read','validation_sessions.create','validation_sessions.manage',
'ground_truth_records.read','ground_truth_records.manage','validation_matches.read','validation_matches.manage',
'accuracy_metrics.read','accuracy_metrics.compute','reports.read','reports.generate','exports.create','exports.download',
'survey_sites.read','survey_sites.manage','site_boundaries.read','site_boundaries.manage','monitoring_plots.read',
'monitoring_plots.manage','missions.read','missions.plan','mission_team.manage','mission_resources.manage',
'flight_sessions.read','flight_sessions.manage','flight_waypoints.manage','share_links.read','share_links.create',
'share_links.revoke','species_reference.read','species_reference.manage','species_growth_models.read',
'species_growth_models.manage']::text[]) code on conflict(code) do nothing;
with grants(role_code,permission_code) as (values
('system_administrator','hardware.drones.read'),('system_administrator','hardware.drones.manage'),
('system_administrator','hardware.sensors.read'),('system_administrator','hardware.sensors.manage'),
('system_administrator','hardware.calibrations.read'),('system_administrator','hardware.calibrations.manage'),
('system_administrator','audit_logs.read'),('system_administrator','users.read'),('system_administrator','users.manage'),
('system_administrator','roles.read'),('system_administrator','roles.manage'),('system_administrator','permissions.read'),
('system_administrator','permissions.manage'),('system_administrator','ai_models.read'),('system_administrator','ai_models.manage'),
('system_administrator','ai_model_versions.read'),('system_administrator','ai_model_versions.manage'),
('researcher','dashboard.analytics.read'),('researcher','confidence_results.read'),('researcher','confidence_results.flag'),
('researcher','validation_sessions.read'),('researcher','validation_sessions.create'),('researcher','ground_truth_records.read'),
('researcher','ground_truth_records.manage'),('researcher','validation_matches.read'),('researcher','validation_matches.manage'),
('researcher','reports.read'),('researcher','reports.generate'),('researcher','exports.create'),('researcher','exports.download'),
('researcher','survey_sites.read'),('researcher','survey_sites.manage'),('researcher','site_boundaries.read'),
('researcher','site_boundaries.manage'),('researcher','monitoring_plots.read'),('researcher','monitoring_plots.manage'),
('researcher','missions.read'),('researcher','missions.plan'),('researcher','mission_team.manage'),
('researcher','mission_resources.manage'),('researcher','flight_sessions.read'),('researcher','flight_sessions.manage'),
('researcher','flight_waypoints.manage'),('researcher','share_links.read'),('researcher','share_links.create'),('researcher','share_links.revoke'),
('environmental_specialist','dashboard.analytics.read'),('environmental_specialist','confidence_results.read'),
('environmental_specialist','confidence_results.flag'),('environmental_specialist','validation_sessions.read'),
('environmental_specialist','validation_sessions.create'),('environmental_specialist','validation_sessions.manage'),
('environmental_specialist','ground_truth_records.read'),('environmental_specialist','ground_truth_records.manage'),
('environmental_specialist','validation_matches.read'),('environmental_specialist','validation_matches.manage'),
('environmental_specialist','accuracy_metrics.read'),('environmental_specialist','accuracy_metrics.compute'),
('environmental_specialist','reports.read'),('environmental_specialist','reports.generate'),
('environmental_specialist','exports.create'),('environmental_specialist','exports.download'),
('environmental_specialist','species_reference.read'),('environmental_specialist','species_reference.manage'),
('environmental_specialist','species_growth_models.read'),('environmental_specialist','species_growth_models.manage'))
insert into public.role_permissions(role_id,permission_id)
select r.role_id,p.permission_id from grants g join public.roles r on r.code=g.role_code join public.permissions p on p.code=g.permission_code
on conflict do nothing;
