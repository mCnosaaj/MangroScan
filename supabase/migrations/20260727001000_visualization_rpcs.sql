-- Secure aggregates and GeoJSON payloads for visualization-first workspaces.
create or replace function public.get_ai_management_overview()
returns jsonb language plpgsql stable security definer set search_path=public,extensions as $$
declare v jsonb;begin
 if not public.has_permission('ai_models.read') then raise exception 'forbidden' using errcode='42501';end if;
 with families(model_type,label) as(values
  ('tree_detector','Tree Detection and Counting'),('species_classifier','Species Classification'),
  ('height_estimator','Canopy Height Estimation'),('age_estimator','Age Approximation')
 ), model_data as(
  select f.model_type,f.label,count(distinct m.model_id) model_count,
   count(distinct v.version_id)filter(where v.status='deployed') deployed_count,
   max(v.version)filter(where v.status='deployed') deployed_version,
   max(v.precision_score) as "precision",max(v.recall_score) as "recall",max(v.f1_score) as f1,max(v.accuracy) as accuracy,max(v.rmse) as rmse,
   max(r.completed_at) latest_run,
   count(distinct r.model_run_id)filter(where r.run_status='completed') successful_runs,
   count(distinct r.model_run_id)filter(where r.run_status='failed') failed_runs
  from families f left join ai_models m on m.task_type=f.model_type
  left join ai_model_versions v on v.model_id=m.model_id left join model_runs r on r.model_version_id=v.version_id group by f.model_type,f.label
 ), result_counts as(select
  (select count(*)from tree_observations)trees,(select count(*)from species_classification_results)species,
  (select count(*)from canopy_height_estimations)heights,(select count(*)from age_estimations)ages,
  (select count(*)from species_classification_results where confidence_score<.65)low_species,
  (select count(*)from canopy_height_estimations where confidence_score<.65)low_heights,
  (select count(*)from age_estimations where confidence_score<.65)low_ages,
  (select count(*)from mangrove_species where is_active)species_classes,
  (select count(*)from species_growth_models)growth_models
 )
 select jsonb_build_object(
  'families',(select jsonb_agg(to_jsonb(md)||
    jsonb_build_object('result_count',case md.model_type when'tree_detector'then rc.trees when'species_classifier'then rc.species when'height_estimator'then rc.heights else rc.ages end,
    'low_confidence',case md.model_type when'tree_detector'then(select count(*)from tree_observations where detection_confidence<.65)when'species_classifier'then rc.low_species when'height_estimator'then rc.low_heights else rc.low_ages end,
    'reference_count',case md.model_type when'species_classifier'then rc.species_classes when'age_estimator'then rc.growth_models else 0 end)order by md.model_type)from model_data md cross join result_counts rc),
  'datasets',(select coalesce(jsonb_agg(jsonb_build_object('id',d.training_dataset_id,'name',d.dataset_name,'type',d.dataset_type,'status',d.status,
   'total',(select count(*)from training_dataset_items i where i.training_dataset_id=d.training_dataset_id),
   'approved',(select count(*)from training_dataset_items i where i.training_dataset_id=d.training_dataset_id and i.review_status='approved'))),'[]')from training_datasets d),
  'jobs',jsonb_build_object('total',(select count(*)from processing_jobs),'failed',(select count(*)from processing_jobs where job_status='failed'),
   'running',(select count(*)from processing_jobs where job_status='running'),'completed',(select count(*)from processing_jobs where job_status='completed'))
 )into v;return v;end$$;

create or replace function public.get_survey_site_map(p_site uuid)returns jsonb language plpgsql stable security definer set search_path=public,extensions as $$
declare v jsonb;begin
 if not(public.has_permission('survey_sites.read')or exists(select 1 from survey_missions m where m.site_id=p_site and public.can_view_mission(m.mission_id)))then raise exception'forbidden'using errcode='42501';end if;
 select jsonb_build_object('site',jsonb_build_object('type','Feature','geometry',st_asgeojson(s.center_point)::jsonb,'properties',jsonb_build_object('site_id',s.site_id,'site_code',s.site_code,'name',s.name,'area_hectares',s.area_hectares,'environment_type',s.environment_type)),
 'boundaries',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(b.boundary_geom)::jsonb,'properties',jsonb_build_object('boundary_id',b.boundary_id,'name',b.name,'type',b.boundary_type,'source',b.source))),'[]')from site_boundaries b where b.site_id=s.site_id),
 'plots',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(p.plot_geom)::jsonb,'properties',jsonb_build_object('plot_id',p.plot_id,'code',p.plot_code,'name',p.name,'area_square_meters',p.area_square_meters))),'[]')from monitoring_plots p where p.site_id=s.site_id),
 'mission_coverage',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(pp.bounding_geom)::jsonb,'properties',jsonb_build_object('mission_id',m.mission_id,'mission_code',m.mission_code,'status',m.status,'source','photogrammetry extent')))filter(where pp.bounding_geom is not null),'[]')from survey_missions m left join photogrammetry_products pp using(mission_id)where m.site_id=s.site_id),
 'flight_routes',(select coalesce(jsonb_agg(route.feature)filter(where route.feature is not null),'[]')from flight_sessions f join survey_missions m using(mission_id)left join lateral(select jsonb_build_object('type','Feature','geometry',st_asgeojson(st_makeline(w.waypoint_location order by w.sequence_no))::jsonb,'properties',jsonb_build_object('flight_session_id',f.flight_session_id,'flight_code',f.sortie_code,'mission_id',m.mission_id,'mission_code',m.mission_code,'review_status',f.review_status))feature from flight_waypoints w where w.flight_session_id=f.flight_session_id having count(*)>1)route on true where m.site_id=s.site_id),
 'trees',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(t.tree_location)::jsonb,'properties',jsonb_build_object('tree_observation_id',t.tree_observation_id,'tree_code',t.tree_code,'mission_id',t.mission_id,'flight_session_id',t.flight_session_id,'detection_confidence',t.detection_confidence,'height_meters',t.final_height_m,'estimated_age_years',t.final_estimated_age_years,'validation_status',t.validation_status))),'[]')from tree_observations t where t.site_id=s.site_id),
 'species',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(t.tree_location)::jsonb,'properties',jsonb_build_object('tree_observation_id',t.tree_observation_id,'tree_code',t.tree_code,'species',sp.scientific_name,'confidence',r.confidence_score,'validation_status',r.validation_status)))filter(where r.classification_result_id is not null),'[]')from tree_observations t left join species_classification_results r on r.tree_observation_id=t.tree_observation_id and r.is_final left join mangrove_species sp on sp.species_id=coalesce(r.corrected_species_id,r.predicted_species_id)where t.site_id=s.site_id),
 'heights',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(t.tree_location)::jsonb,'properties',jsonb_build_object('tree_observation_id',t.tree_observation_id,'tree_code',t.tree_code,'height_meters',h.height_m,'method',h.method,'confidence',h.confidence_score)))filter(where h.height_estimation_id is not null),'[]')from tree_observations t left join canopy_height_estimations h on h.tree_observation_id=t.tree_observation_id and h.is_final where t.site_id=s.site_id),
 'ages',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(t.tree_location)::jsonb,'properties',jsonb_build_object('tree_observation_id',t.tree_observation_id,'tree_code',t.tree_code,'approximate_age_years',a.estimated_age_years,'min_age_years',a.min_age_years,'max_age_years',a.max_age_years,'confidence',a.confidence_score)))filter(where a.age_estimation_id is not null),'[]')from tree_observations t left join age_estimations a on a.tree_observation_id=t.tree_observation_id and a.is_final where t.site_id=s.site_id),
 'orthomosaics',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(pp.bounding_geom)::jsonb,'properties',jsonb_build_object('product_id',pp.product_id,'mission_id',pp.mission_id,'file_name',pp.file_name,'resolution_cm_per_pixel',pp.resolution_cm_per_pixel)))filter(where pp.bounding_geom is not null and pp.product_type='orthomosaic'),'[]')from photogrammetry_products pp join survey_missions m using(mission_id)where m.site_id=s.site_id),
 'ground_truth',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(g.ground_location)::jsonb,'properties',jsonb_build_object('ground_truth_id',g.ground_truth_id,'field_code',g.field_code,'height_m',g.height_m))),'[]')from ground_truth_tree_records g join validation_sessions vs using(validation_session_id)where vs.site_id=s.site_id)
 )into v from survey_sites s where s.site_id=p_site;return v;end$$;

create or replace function public.get_mission_map(p_mission uuid)returns jsonb language plpgsql stable security definer set search_path=public,extensions as $$
declare v_site uuid;v jsonb;begin if not public.can_view_mission(p_mission)then raise exception'forbidden'using errcode='42501';end if;
 select site_id into v_site from survey_missions where mission_id=p_mission;
 select jsonb_build_object('site',public.get_survey_site_map(v_site),
 'flights',(select coalesce(jsonb_agg(jsonb_build_object('flight_session_id',f.flight_session_id,'flight_code',f.sortie_code,'review_status',f.review_status,
  'takeoff',case when f.takeoff_location is null then null else st_asgeojson(f.takeoff_location)::jsonb end,
  'landing',case when f.landing_location is null then null else st_asgeojson(f.landing_location)::jsonb end,
  'route',(select jsonb_build_object('type','Feature','geometry',st_asgeojson(st_makeline(w.waypoint_location order by w.sequence_no))::jsonb,'properties',jsonb_build_object('flight_session_id',f.flight_session_id,'flight_code',f.sortie_code))from flight_waypoints w where w.flight_session_id=f.flight_session_id))),'[]')from flight_sessions f where f.mission_id=p_mission),
 'media',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(a.capture_location)::jsonb,'properties',jsonb_build_object('media_id',a.media_id,'file_name',a.file_name,'quality_status',a.quality_status)))filter(where a.capture_location is not null),'[]')from media_assets a join flight_sessions f using(flight_session_id)where f.mission_id=p_mission)
 )into v;return v;end$$;

create or replace function public.get_flight_route_map(p_flight uuid)returns jsonb language plpgsql stable security definer set search_path=public,extensions as $$
declare v_mission uuid;v jsonb;begin select mission_id into v_mission from flight_sessions where flight_session_id=p_flight;if not public.can_view_mission(v_mission)then raise exception'forbidden'using errcode='42501';end if;
 select jsonb_build_object('flight_session_id',f.flight_session_id,'flight_code',f.sortie_code,
 'takeoff',case when f.takeoff_location is null then null else st_asgeojson(f.takeoff_location)::jsonb end,
 'landing',case when f.landing_location is null then null else st_asgeojson(f.landing_location)::jsonb end,
 'waypoints',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(w.waypoint_location)::jsonb,'properties',jsonb_build_object('sequence',w.sequence_no,'altitude_m',w.altitude_m))order by w.sequence_no),'[]')from flight_waypoints w where w.flight_session_id=f.flight_session_id),
 'captures',(select coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(a.capture_location)::jsonb,'properties',jsonb_build_object('media_id',a.media_id,'file_name',a.file_name)))filter(where a.capture_location is not null),'[]')from media_assets a where a.flight_session_id=f.flight_session_id))
 into v from flight_sessions f where f.flight_session_id=p_flight;return v;end$$;

create or replace function public.get_mission_ai_results(p_mission uuid)returns jsonb language plpgsql stable security definer set search_path=public,extensions as $$
declare v jsonb;begin if not public.can_view_mission(p_mission)then raise exception'forbidden'using errcode='42501';end if;
 select jsonb_build_object('type','FeatureCollection','features',coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(t.tree_location)::jsonb,'properties',
 jsonb_build_object('tree_observation_id',t.tree_observation_id,'tree_code',t.tree_code,'site_id',m.site_id,'site_code',s.site_code,'site_name',s.name,'mission_id',t.mission_id,'mission_code',m.mission_code,
 'flight_session_id',t.flight_session_id,'flight_code',f.sortie_code,'processing_job_id',j.processing_job_id,'model_run_id',mr.model_run_id,
 'model_name',am.name,'model_version_id',mv.version_id,'version_label',mv.version,'source_media_id',t.source_media_id,
 'source_file_name',media.file_name,'processing_status',j.job_status,
 'detection_confidence',t.detection_confidence,'species',sp.scientific_name,'height_meters',t.final_height_m,
 'estimated_age_years',t.final_estimated_age_years,'validation_status',t.validation_status,'crown_polygon',case when t.crown_polygon is null then null else st_asgeojson(t.crown_polygon)::jsonb end))),'[]'))
 into v from tree_observations t join survey_missions m using(mission_id)join survey_sites s using(site_id)left join flight_sessions f using(flight_session_id)
 left join model_runs mr using(model_run_id)left join processing_jobs j using(processing_job_id)
 left join ai_model_versions mv on mv.version_id=mr.model_version_id left join ai_models am using(model_id)
 left join media_assets media on media.media_id=t.source_media_id
 left join mangrove_species sp on sp.species_id=coalesce(t.accepted_species_id,t.predicted_species_id) where t.mission_id=p_mission;return v;end$$;

create or replace function public.get_tree_detection_geojson(p_mission uuid,p_flight uuid default null)returns jsonb language sql stable security definer set search_path=public as $$
with payload as(select public.get_mission_ai_results(p_mission)v)
select jsonb_build_object('type','FeatureCollection','features',
 coalesce((select jsonb_agg(feature)from payload cross join lateral jsonb_array_elements(v->'features')feature
 where p_flight is null or feature->'properties'->>'flight_session_id'=p_flight::text),'[]'::jsonb))from payload$$;
create or replace function public.get_species_distribution_geojson(p_mission uuid,p_flight uuid default null)returns jsonb language sql stable security definer set search_path=public as $$select public.get_tree_detection_geojson(p_mission,p_flight)$$;
create or replace function public.get_canopy_height_geojson(p_mission uuid,p_flight uuid default null)returns jsonb language sql stable security definer set search_path=public as $$select public.get_tree_detection_geojson(p_mission,p_flight)$$;
create or replace function public.get_age_approximation_geojson(p_mission uuid,p_flight uuid default null)returns jsonb language sql stable security definer set search_path=public as $$select public.get_tree_detection_geojson(p_mission,p_flight)$$;
create or replace function public.get_validation_matches_geojson(p_validation uuid)returns jsonb language plpgsql stable security definer set search_path=public,extensions as $$
declare v_mission uuid;v jsonb;begin select mission_id into v_mission from validation_sessions where validation_session_id=p_validation;if not public.can_view_mission(v_mission)then raise exception'forbidden'using errcode='42501';end if;
 select jsonb_build_object('type','FeatureCollection','features',coalesce(jsonb_agg(jsonb_build_object('type','Feature','geometry',st_asgeojson(g.ground_location)::jsonb,'properties',jsonb_build_object('validation_match_id',vm.validation_match_id,'decision',vm.decision,'distance_error_m',vm.distance_error_m,'height_error_m',vm.height_error_m,'age_error_years',vm.age_error_years,'tree_observation_id',vm.tree_observation_id))),'[]'))
 into v from validation_matches vm join ground_truth_tree_records g using(ground_truth_id)where g.validation_session_id=p_validation;return v;end$$;

create or replace function public.get_role_dashboard_summary()returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_role text;begin
 if public.current_app_user_id()is null then raise exception'unauthenticated'using errcode='42501';end if;
 select r.code into v_role from user_roles ur join roles r using(role_id)where ur.user_id=public.current_app_user_id();
 return jsonb_build_object('role',v_role,
 'sites',(select count(distinct m.site_id)from survey_missions m join survey_sites s using(site_id)where s.status='active'and public.can_view_mission(m.mission_id)),
 'missions',(select count(*)from survey_missions m where public.can_view_mission(m.mission_id)),
 'flights',jsonb_build_object(
   'planned',(select count(*)from flight_sessions f where f.status='planned'and public.can_view_mission(f.mission_id)),
   'pending_review',(select count(*)from flight_sessions f where f.review_status='pending_review'and public.can_view_mission(f.mission_id)),
   'recapture',(select count(*)from flight_sessions f where f.review_status='needs_recapture'and public.can_view_mission(f.mission_id)),
   'approved',(select count(*)from flight_sessions f where f.review_status='approved_for_processing'and public.can_view_mission(f.mission_id))),
 'results',jsonb_build_object(
   'trees',(select count(*)from tree_observations t where t.mission_id is not null and public.can_view_mission(t.mission_id)),
   'low_confidence',(select count(*)from tree_observations t where t.detection_confidence<.65 and t.mission_id is not null and public.can_view_mission(t.mission_id)),
   'validated',(select count(*)from tree_observations t where t.validation_status in('validated','corrected')and t.mission_id is not null and public.can_view_mission(t.mission_id))),
 'validation',jsonb_build_object(
   'sessions',(select count(*)from validation_sessions vs where vs.mission_id is not null and public.can_view_mission(vs.mission_id)),
   'matches',(select count(*)from validation_matches vm join ground_truth_tree_records g using(ground_truth_id)join validation_sessions vs using(validation_session_id)where vs.mission_id is not null and public.can_view_mission(vs.mission_id))),
 'hardware',jsonb_build_object(
   'drones',(select count(distinct a.drone_id)from mission_drone_assignments a where public.can_view_mission(a.mission_id)),
   'sensors',(select count(distinct a.sensor_id)from mission_sensor_assignments a where public.can_view_mission(a.mission_id)),
   'batteries',(select count(distinct a.battery_id)from mission_battery_assignments a where public.can_view_mission(a.mission_id))),
 'reports',(select count(*)from reports r where r.mission_id is not null and public.can_view_mission(r.mission_id)));
end$$;

revoke all on function public.get_ai_management_overview(),public.get_survey_site_map(uuid),public.get_mission_map(uuid),public.get_flight_route_map(uuid),public.get_mission_ai_results(uuid),public.get_tree_detection_geojson(uuid,uuid),public.get_species_distribution_geojson(uuid,uuid),public.get_canopy_height_geojson(uuid,uuid),public.get_age_approximation_geojson(uuid,uuid),public.get_validation_matches_geojson(uuid),public.get_role_dashboard_summary()from public,anon;
grant execute on function public.get_ai_management_overview(),public.get_survey_site_map(uuid),public.get_mission_map(uuid),public.get_flight_route_map(uuid),public.get_mission_ai_results(uuid),public.get_tree_detection_geojson(uuid,uuid),public.get_species_distribution_geojson(uuid,uuid),public.get_canopy_height_geojson(uuid,uuid),public.get_age_approximation_geojson(uuid,uuid),public.get_validation_matches_geojson(uuid),public.get_role_dashboard_summary()to authenticated;
