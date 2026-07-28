-- Forward-only repair for an ambiguous site_id in the mission AI result payload.
create or replace function public.get_mission_ai_results(p_mission uuid)
returns jsonb language plpgsql stable security definer set search_path=public,extensions as $$
declare v jsonb;
begin
 if not public.can_view_mission(p_mission)then raise exception'forbidden'using errcode='42501';end if;
 select jsonb_build_object(
   'type','FeatureCollection',
   'features',coalesce(jsonb_agg(jsonb_build_object(
     'type','Feature',
     'geometry',st_asgeojson(t.tree_location)::jsonb,
     'properties',jsonb_build_object(
       'tree_observation_id',t.tree_observation_id,'tree_code',t.tree_code,
       'site_id',m.site_id,'site_code',s.site_code,'site_name',s.name,
       'mission_id',t.mission_id,'mission_code',m.mission_code,
       'flight_session_id',t.flight_session_id,'flight_code',f.sortie_code,
       'processing_job_id',j.processing_job_id,'processing_status',j.job_status,
       'model_run_id',mr.model_run_id,'model_name',am.name,
       'model_version_id',mv.version_id,'version_label',mv.version,
       'source_media_id',t.source_media_id,'source_file_name',media.file_name,
       'detection_confidence',t.detection_confidence,'species',sp.scientific_name,
       'height_meters',t.final_height_m,'estimated_age_years',t.final_estimated_age_years,
       'validation_status',t.validation_status,
       'crown_polygon',case when t.crown_polygon is null then null else st_asgeojson(t.crown_polygon)::jsonb end
     )
   )),'[]'))
 into v
 from tree_observations t
 join survey_missions m using(mission_id)
 join survey_sites s on s.site_id=m.site_id
 left join flight_sessions f using(flight_session_id)
 left join model_runs mr using(model_run_id)
 left join processing_jobs j using(processing_job_id)
 left join ai_model_versions mv on mv.version_id=mr.model_version_id
 left join ai_models am using(model_id)
 left join media_assets media on media.media_id=t.source_media_id
 left join mangrove_species sp on sp.species_id=coalesce(t.accepted_species_id,t.predicted_species_id)
 where t.mission_id=p_mission;
 return v;
end;
$$;

revoke all on function public.get_mission_ai_results(uuid)from public,anon;
grant execute on function public.get_mission_ai_results(uuid)to authenticated;
