create or replace function public.get_development_seed_verification()
returns jsonb language plpgsql stable security definer set search_path=public,extensions as $$
declare result jsonb;
begin
  if not public.has_role('system_administrator') then raise exception 'forbidden' using errcode='42501'; end if;
  select jsonb_build_object(
    'counts',jsonb_build_object(
      'ai_models',(select count(*) from public.ai_models),
      'ai_model_versions',(select count(*) from public.ai_model_versions),
      'training_datasets',(select count(*) from public.training_datasets),
      'training_dataset_items',(select count(*) from public.training_dataset_items),
      'processing_jobs',(select count(*) from public.processing_jobs),
      'model_runs',(select count(*) from public.model_runs),
      'tree_observations',(select count(*) from public.tree_observations),
      'species_results',(select count(*) from public.species_classification_results),
      'height_estimations',(select count(*) from public.canopy_height_estimations),
      'age_estimations',(select count(*) from public.age_estimations),
      'tree_count_summaries',(select count(*) from public.tree_count_summaries),
      'validation_sessions',(select count(*) from public.validation_sessions),
      'ground_truth_records',(select count(*) from public.ground_truth_tree_records),
      'validation_matches',(select count(*) from public.validation_matches),
      'accuracy_metrics',(select count(*) from public.accuracy_metrics)
    ),
    'model_families',(select jsonb_object_agg(task_type,n) from (select task_type,count(*) n from public.ai_models group by task_type)s),
    'site',(select jsonb_build_object('code',site_code,'name',name,'province',province,'municipality',city_municipality,
      'barangay',barangay,'area_hectares',area_hectares,'latitude',st_y(center_point),'longitude',st_x(center_point),
      'srid',st_srid(center_point),'geometry_source',geometry_source) from public.survey_sites where site_code='SIIT-MANGROVE-001'),
    'spatial',jsonb_build_object(
      'valid_boundaries',(select bool_and(st_isvalid(boundary_geom)) from public.site_boundaries where site_id='30000000-0000-4000-8000-000000000001'),
      'plots_within_boundary',(select bool_and(st_within(p.plot_geom,b.boundary_geom)) from public.monitoring_plots p cross join public.site_boundaries b where p.site_id=b.site_id and b.boundary_type='main'),
      'trees_within_boundary',(select bool_and(st_covers(b.boundary_geom,t.tree_location)) from public.tree_observations t cross join public.site_boundaries b where t.site_id=b.site_id and b.boundary_type='main'),
      'boundary_area_hectares',(select round((st_area(boundary_geom::geography)/10000)::numeric,4) from public.site_boundaries where boundary_id='31000000-0000-4000-8000-000000000001')
    ),
    'admin_survey_permissions',(select jsonb_agg(p.code order by p.code) from public.role_permissions rp join public.roles r using(role_id) join public.permissions p using(permission_id)
      where r.code='system_administrator' and p.code in('survey_sites.read','survey_sites.manage','site_boundaries.read','site_boundaries.manage','monitoring_plots.read','monitoring_plots.manage','site_access_permissions.read','site_access_permissions.manage'))
  ) into result;
  return result;
end $$;
revoke all on function public.get_development_seed_verification() from public,anon;
grant execute on function public.get_development_seed_verification() to authenticated;
