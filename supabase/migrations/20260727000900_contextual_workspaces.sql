create or replace function public.can_view_mission(p_mission uuid) returns boolean language sql stable security definer set search_path=public as $$
select public.has_role('system_administrator') or public.is_assigned_to_mission(p_mission)
 or exists(select 1 from survey_missions where mission_id=p_mission and created_by=public.current_app_user_id())
 or (public.has_role('environmental_specialist') and exists(select 1 from flight_sessions where mission_id=p_mission and review_status<>'not_submitted'))
$$;
create or replace function public.get_mission_workspace(p_mission uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v jsonb;begin
 if not public.can_view_mission(p_mission) then raise exception 'forbidden' using errcode='42501';end if;
 select jsonb_build_object(
  'mission',to_jsonb(m),'site',to_jsonb(s),
  'team',(select coalesce(jsonb_agg(jsonb_build_object('user_id',u.user_id,'name',u.display_name,'role',mt.team_role)),'[]') from mission_team_members mt join users u using(user_id) where mt.mission_id=m.mission_id),
  'resources',jsonb_build_object(
   'drones',(select coalesce(jsonb_agg(to_jsonb(d)),'[]') from mission_drone_assignments a join drones d using(drone_id) where a.mission_id=m.mission_id and a.unassigned_at is null),
   'sensors',(select coalesce(jsonb_agg(to_jsonb(ds)),'[]') from mission_sensor_assignments a join drone_sensors ds using(sensor_id) where a.mission_id=m.mission_id and a.unassigned_at is null),
   'batteries',(select coalesce(jsonb_agg(to_jsonb(b)),'[]') from mission_battery_assignments a join battery_packs b using(battery_id) where a.mission_id=m.mission_id and a.unassigned_at is null)),
  'flights',(select coalesce(jsonb_agg(to_jsonb(f) order by f.started_at),'[]') from flight_sessions f where f.mission_id=m.mission_id),
  'processing_jobs',(select coalesce(jsonb_agg(to_jsonb(j) order by j.created_at desc),'[]') from processing_jobs j where j.mission_id=m.mission_id),
  'result_counts',jsonb_build_object('trees',(select count(*) from tree_observations where mission_id=m.mission_id),
   'species',(select count(*) from species_classification_results r join tree_observations t using(tree_observation_id) where t.mission_id=m.mission_id),
   'heights',(select count(*) from canopy_height_estimations r join tree_observations t using(tree_observation_id) where t.mission_id=m.mission_id),
   'ages',(select count(*) from age_estimations r join tree_observations t using(tree_observation_id) where t.mission_id=m.mission_id))
 )into v from survey_missions m join survey_sites s using(site_id) where m.mission_id=p_mission;return v;end$$;
create or replace function public.get_flight_workspace(p_flight uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_mission uuid;v jsonb;begin
 select mission_id into v_mission from flight_sessions where flight_session_id=p_flight;
 if not public.can_view_mission(v_mission) then raise exception 'forbidden' using errcode='42501';end if;
 select jsonb_build_object('flight',to_jsonb(f),'mission',jsonb_build_object('id',m.mission_id,'code',m.mission_code,'title',m.title),
 'site',jsonb_build_object('id',s.site_id,'name',s.name),'pilot',jsonb_build_object('id',u.user_id,'name',u.display_name),
 'checklists',(select coalesce(jsonb_agg(to_jsonb(c)),'[]')from flight_checklists c where c.flight_session_id=f.flight_session_id),
 'waypoints',(select coalesce(jsonb_agg(to_jsonb(w)order by sequence_no),'[]')from flight_waypoints w where w.flight_session_id=f.flight_session_id),
 'environment',(select coalesce(jsonb_agg(to_jsonb(e)),'[]')from flight_environment_logs e where e.flight_session_id=f.flight_session_id),
 'battery_usage',(select coalesce(jsonb_agg(to_jsonb(b)),'[]')from battery_usage_logs b where b.flight_session_id=f.flight_session_id),
 'media',(select coalesce(jsonb_agg(to_jsonb(a)),'[]')from media_assets a where a.flight_session_id=f.flight_session_id),
 'sensor_data',(select coalesce(jsonb_agg(to_jsonb(d)),'[]')from sensor_datasets d where d.flight_session_id=f.flight_session_id),
 'processing_jobs',(select coalesce(jsonb_agg(to_jsonb(j)),'[]')from processing_jobs j where j.flight_session_id=f.flight_session_id))
 into v from flight_sessions f join survey_missions m using(mission_id)join survey_sites s using(site_id)left join users u on u.user_id=f.pilot_user_id where f.flight_session_id=p_flight;return v;end$$;
create or replace function public.get_tree_result_detail(p_tree uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_mission uuid;v jsonb;begin select mission_id into v_mission from tree_observations where tree_observation_id=p_tree;
 if not public.can_view_mission(v_mission) then raise exception 'forbidden' using errcode='42501';end if;
 select jsonb_build_object('observation',to_jsonb(t),'mission',jsonb_build_object('id',m.mission_id,'code',m.mission_code,'title',m.title),
 'site',jsonb_build_object('id',s.site_id,'name',s.name),'flight',jsonb_build_object('id',f.flight_session_id,'code',f.sortie_code),
 'model',jsonb_build_object('id',am.model_id,'name',am.name,'type',am.task_type,'version_id',mv.version_id,'version',mv.version),
 'processing_job',to_jsonb(j),'model_run',to_jsonb(mr),'source_media',to_jsonb(a),
 'species_predictions',(select coalesce(jsonb_agg(to_jsonb(x)order by rank_no),'[]')from species_classification_results x where x.tree_observation_id=t.tree_observation_id),
 'height_estimations',(select coalesce(jsonb_agg(to_jsonb(x)),'[]')from canopy_height_estimations x where x.tree_observation_id=t.tree_observation_id),
 'age_estimations',(select coalesce(jsonb_agg(to_jsonb(x)),'[]')from age_estimations x where x.tree_observation_id=t.tree_observation_id),
 'validation_matches',(select coalesce(jsonb_agg(to_jsonb(x)),'[]')from validation_matches x where x.tree_observation_id=t.tree_observation_id))
 into v from tree_observations t join survey_missions m using(mission_id)join survey_sites s using(site_id)
 left join flight_sessions f using(flight_session_id)left join model_runs mr using(model_run_id)
 left join processing_jobs j using(processing_job_id)left join ai_model_versions mv on mv.version_id=mr.model_version_id
 left join ai_models am using(model_id)left join media_assets a on a.media_id=t.source_media_id where t.tree_observation_id=p_tree;return v;end$$;
create or replace function public.get_flights_pending_review() returns setof jsonb language sql stable security definer set search_path=public as $$
select jsonb_build_object('flight',to_jsonb(f),'mission_code',m.mission_code,'mission_title',m.title,'site_name',s.name,'pilot_name',u.display_name)
from flight_sessions f join survey_missions m using(mission_id)join survey_sites s using(site_id)left join users u on u.user_id=f.pilot_user_id
where public.has_permission('flight_reviews.read') and f.review_status in('pending_review','needs_recapture') order by f.submitted_for_review_at$$;
revoke all on function public.get_mission_workspace(uuid),public.get_flight_workspace(uuid),public.get_tree_result_detail(uuid),public.get_flights_pending_review() from public,anon;
grant execute on function public.get_mission_workspace(uuid),public.get_flight_workspace(uuid),public.get_tree_result_detail(uuid),public.get_flights_pending_review() to authenticated;
