-- Explicit permission-based RLS. No application table is directly available to anon.
-- Rollback: drop policies, then disable RLS only in a controlled local environment.
do $$ declare t text; begin foreach t in array array[
'organizations','roles','permissions','users','user_roles','role_permissions','drones','drone_sensors',
'sensor_calibrations','battery_packs','mangrove_species','species_growth_models','survey_sites','site_boundaries',
'monitoring_plots','survey_missions','mission_team_members','mission_drone_assignments','mission_sensor_assignments',
'mission_battery_assignments','flight_sessions','flight_waypoints','ai_models','ai_model_versions','tree_observations',
'confidence_review_flags','validation_sessions','ground_truth_tree_records','validation_matches','accuracy_metrics',
'reports','exported_files','public_map_shares','audit_logs'
] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from anon',t); end loop; end $$;

create policy users_admin_read on public.users for select to authenticated using(public.has_permission('users.read') or user_id=auth.uid());
create policy users_admin_update on public.users for update to authenticated using(public.has_permission('users.manage')) with check(public.has_permission('users.manage'));
create policy roles_read on public.roles for select to authenticated using(public.has_permission('roles.read') or role_id in(select role_id from public.user_roles where user_id=auth.uid()));
create policy roles_manage on public.roles for update to authenticated using(public.has_permission('roles.manage')) with check(public.has_permission('roles.manage'));
create policy permissions_read on public.permissions for select to authenticated using(public.has_permission('permissions.read') or permission_id in(select permission_id from public.role_permissions rp join public.user_roles ur using(role_id) where ur.user_id=auth.uid()));
create policy role_permissions_read on public.role_permissions for select to authenticated using(public.has_permission('roles.read'));
create policy role_permissions_manage on public.role_permissions for all to authenticated using(public.has_permission('permissions.manage')) with check(public.has_permission('permissions.manage'));
create policy user_roles_read on public.user_roles for select to authenticated using(public.has_permission('users.read') or user_id=auth.uid());
create policy user_roles_manage on public.user_roles for all to authenticated using(public.has_permission('users.manage')) with check(public.has_permission('users.manage'));
create policy organizations_self_read on public.organizations for select to authenticated using(organization_id=public.current_user_organization_id());

create policy drones_read on public.drones for select to authenticated using(organization_id=public.current_user_organization_id() and (public.has_permission('hardware.drones.read') or public.has_permission('mission_resources.manage')));
create policy drones_manage on public.drones for all to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('hardware.drones.manage')) with check(organization_id=public.current_user_organization_id() and public.has_permission('hardware.drones.manage'));
create policy sensors_read on public.drone_sensors for select to authenticated using(organization_id=public.current_user_organization_id() and (public.has_permission('hardware.sensors.read') or public.has_permission('mission_resources.manage')));
create policy sensors_manage on public.drone_sensors for all to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('hardware.sensors.manage')) with check(organization_id=public.current_user_organization_id() and public.has_permission('hardware.sensors.manage'));
create policy calibrations_read on public.sensor_calibrations for select to authenticated using(public.has_permission('hardware.calibrations.read'));
create policy calibrations_manage on public.sensor_calibrations for all to authenticated using(public.has_permission('hardware.calibrations.manage')) with check(public.has_permission('hardware.calibrations.manage'));
create policy batteries_mission_reference on public.battery_packs for select to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('mission_resources.manage'));

create policy species_read on public.mangrove_species for select to authenticated using(public.has_permission('species_reference.read') or public.has_permission('dashboard.analytics.read'));
create policy species_manage on public.mangrove_species for all to authenticated using(public.has_permission('species_reference.manage')) with check(public.has_permission('species_reference.manage'));
create policy growth_read on public.species_growth_models for select to authenticated using(public.has_permission('species_growth_models.read') or public.has_permission('dashboard.analytics.read'));
create policy growth_manage on public.species_growth_models for all to authenticated using(public.has_permission('species_growth_models.manage')) with check(public.has_permission('species_growth_models.manage'));

create policy sites_read on public.survey_sites for select to authenticated using(organization_id=public.current_user_organization_id() and (public.has_permission('survey_sites.read') or public.has_permission('dashboard.analytics.read') or public.has_permission('validation_sessions.read')));
create policy sites_manage on public.survey_sites for all to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('survey_sites.manage')) with check(organization_id=public.current_user_organization_id() and public.has_permission('survey_sites.manage'));
create policy boundaries_read on public.site_boundaries for select to authenticated using(public.has_permission('site_boundaries.read') or public.has_permission('dashboard.analytics.read'));
create policy boundaries_manage on public.site_boundaries for all to authenticated using(public.has_permission('site_boundaries.manage')) with check(public.has_permission('site_boundaries.manage'));
create policy plots_read on public.monitoring_plots for select to authenticated using(public.has_permission('monitoring_plots.read') or public.has_permission('validation_sessions.read'));
create policy plots_manage on public.monitoring_plots for all to authenticated using(public.has_permission('monitoring_plots.manage')) with check(public.has_permission('monitoring_plots.manage'));

create policy missions_read on public.survey_missions for select to authenticated using(organization_id=public.current_user_organization_id() and (public.has_permission('missions.read') or public.has_permission('validation_sessions.read') or public.has_permission('dashboard.analytics.read')));
create policy missions_manage on public.survey_missions for all to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('missions.plan')) with check(organization_id=public.current_user_organization_id() and public.has_permission('missions.plan'));
create policy mission_team_manage on public.mission_team_members for all to authenticated using(public.has_permission('mission_team.manage')) with check(public.has_permission('mission_team.manage'));
create policy mission_drones_manage on public.mission_drone_assignments for all to authenticated using(public.has_permission('mission_resources.manage')) with check(public.has_permission('mission_resources.manage'));
create policy mission_sensors_manage on public.mission_sensor_assignments for all to authenticated using(public.has_permission('mission_resources.manage')) with check(public.has_permission('mission_resources.manage'));
create policy mission_batteries_manage on public.mission_battery_assignments for all to authenticated using(public.has_permission('mission_resources.manage')) with check(public.has_permission('mission_resources.manage'));
create policy flights_read on public.flight_sessions for select to authenticated using(public.has_permission('flight_sessions.read') or public.has_permission('dashboard.analytics.read'));
create policy flights_manage on public.flight_sessions for all to authenticated using(public.has_permission('flight_sessions.manage')) with check(public.has_permission('flight_sessions.manage'));
create policy waypoints_read on public.flight_waypoints for select to authenticated using(public.has_permission('flight_sessions.read'));
create policy waypoints_manage on public.flight_waypoints for all to authenticated using(public.has_permission('flight_waypoints.manage')) with check(public.has_permission('flight_waypoints.manage'));

create policy ai_models_read on public.ai_models for select to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('ai_models.read'));
create policy ai_models_manage on public.ai_models for all to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('ai_models.manage')) with check(organization_id=public.current_user_organization_id() and public.has_permission('ai_models.manage'));
create policy ai_versions_read on public.ai_model_versions for select to authenticated using(public.has_permission('ai_model_versions.read') or public.has_permission('confidence_results.read'));
create policy ai_versions_manage on public.ai_model_versions for all to authenticated using(public.has_permission('ai_model_versions.manage')) with check(public.has_permission('ai_model_versions.manage'));
create policy observations_read on public.tree_observations for select to authenticated using(organization_id=public.current_user_organization_id() and (public.has_permission('confidence_results.read') or public.has_permission('dashboard.analytics.read') or public.has_permission('validation_sessions.read')));
create policy observations_validation_update on public.tree_observations for update to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('validation_matches.manage')) with check(organization_id=public.current_user_organization_id() and public.has_permission('validation_matches.manage'));
create policy flags_read on public.confidence_review_flags for select to authenticated using(public.has_permission('confidence_results.read'));
create policy flags_manage on public.confidence_review_flags for all to authenticated using(public.has_permission('confidence_results.flag')) with check(public.has_permission('confidence_results.flag'));

create policy validation_read on public.validation_sessions for select to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('validation_sessions.read'));
create policy validation_manage on public.validation_sessions for all to authenticated using(organization_id=public.current_user_organization_id() and (public.has_permission('validation_sessions.manage') or public.has_permission('validation_sessions.create'))) with check(organization_id=public.current_user_organization_id() and (public.has_permission('validation_sessions.manage') or public.has_permission('validation_sessions.create')));
create policy ground_truth_read on public.ground_truth_tree_records for select to authenticated using(public.has_permission('ground_truth_records.read'));
create policy ground_truth_manage on public.ground_truth_tree_records for all to authenticated using(public.has_permission('ground_truth_records.manage')) with check(public.has_permission('ground_truth_records.manage'));
create policy matches_read on public.validation_matches for select to authenticated using(public.has_permission('validation_matches.read'));
create policy matches_manage on public.validation_matches for all to authenticated using(public.has_permission('validation_matches.manage')) with check(public.has_permission('validation_matches.manage'));
create policy metrics_read on public.accuracy_metrics for select to authenticated using(public.has_permission('accuracy_metrics.read') or public.has_permission('dashboard.analytics.read'));
create policy metrics_compute on public.accuracy_metrics for insert to authenticated with check(public.has_permission('accuracy_metrics.compute'));

create policy reports_read on public.reports for select to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('reports.read'));
create policy reports_generate on public.reports for all to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('reports.generate')) with check(organization_id=public.current_user_organization_id() and public.has_permission('reports.generate'));
create policy exports_read on public.exported_files for select to authenticated using(public.has_permission('exports.download'));
create policy exports_create on public.exported_files for insert to authenticated with check(public.has_permission('exports.create'));
create policy shares_read on public.public_map_shares for select to authenticated using(organization_id=public.current_user_organization_id() and public.has_permission('share_links.read'));
create policy shares_create on public.public_map_shares for insert to authenticated with check(organization_id=public.current_user_organization_id() and public.has_permission('share_links.create'));
create policy shares_revoke on public.public_map_shares for update to authenticated using(created_by=auth.uid() and public.has_permission('share_links.revoke')) with check(created_by=auth.uid() and public.has_permission('share_links.revoke'));
create policy audit_admin_read on public.audit_logs for select to authenticated using(public.has_permission('audit_logs.read'));
revoke insert,update,delete on public.audit_logs from authenticated,anon;

create policy storage_read_exports on storage.objects for select to authenticated using(bucket_id='report-exports' and public.has_permission('exports.download'));
create policy storage_write_exports on storage.objects for insert to authenticated with check(bucket_id='report-exports' and public.has_permission('exports.create'));
create policy storage_read_models on storage.objects for select to authenticated using(bucket_id='ai-model-artifacts' and public.has_permission('ai_model_versions.read'));
create policy storage_write_models on storage.objects for insert to authenticated with check(bucket_id='ai-model-artifacts' and public.has_permission('ai_model_versions.manage'));
create policy storage_validation_read on storage.objects for select to authenticated using(bucket_id='validation-photos' and public.has_permission('ground_truth_records.read'));
create policy storage_validation_write on storage.objects for insert to authenticated with check(bucket_id='validation-photos' and public.has_permission('ground_truth_records.manage'));

create or replace function public.resolve_public_map_share(p_token text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$ declare s public.public_map_shares; begin
 select * into s from public.public_map_shares where token_hash=encode(digest(p_token,'sha256'),'hex')
 and revoked_at is null and expires_at>now() for update;
 if not found then raise exception 'share unavailable' using errcode='42501'; end if;
 update public.public_map_shares set access_count=access_count+1,last_accessed_at=now() where share_id=s.share_id;
 return jsonb_build_object('share_id',s.share_id,'site_id',s.site_id,'mission_id',s.mission_id,
 'report_id',s.report_id,'scope',s.share_scope,'expires_at',s.expires_at);
end $$;
grant execute on function public.resolve_public_map_share(text) to anon,authenticated;
