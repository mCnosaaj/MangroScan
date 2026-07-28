-- Mission-aware Researcher analysis workspace.
-- Rollback: drop the functions and indexes created here, then restore the
-- previous result-table read policies from 20260727000600_complete_ai_pipeline.sql.

create index if not exists tree_observations_analysis_scope_idx
  on public.tree_observations(mission_id, flight_session_id, model_run_id, created_at desc);
create index if not exists tree_observations_analysis_confidence_idx
  on public.tree_observations(mission_id, detection_confidence, validation_status);
create index if not exists species_results_analysis_idx
  on public.species_classification_results(tree_observation_id, model_run_id, is_final, confidence_score, validation_status);
create index if not exists height_results_analysis_idx
  on public.canopy_height_estimations(tree_observation_id, model_run_id, is_final, confidence_score);
create index if not exists age_results_analysis_idx
  on public.age_estimations(tree_observation_id, model_run_id, is_final, confidence_score);
create index if not exists processing_jobs_analysis_idx
  on public.processing_jobs(mission_id, flight_session_id, job_status, created_at desc);
create index if not exists photogrammetry_products_mission_idx
  on public.photogrammetry_products(mission_id, product_type);

drop policy if exists species_results_read on public.species_classification_results;
create policy species_results_read on public.species_classification_results
for select to authenticated using(
  public.has_permission('dashboard.analytics.read')
  and exists(
    select 1
    from public.tree_observations t
    join public.survey_missions m using(mission_id)
    where t.tree_observation_id=species_classification_results.tree_observation_id
      and m.organization_id=public.current_user_organization_id()
      and public.can_view_mission(m.mission_id)
  )
);

drop policy if exists height_results_read on public.canopy_height_estimations;
create policy height_results_read on public.canopy_height_estimations
for select to authenticated using(
  public.has_permission('dashboard.analytics.read')
  and exists(
    select 1
    from public.tree_observations t
    join public.survey_missions m using(mission_id)
    where t.tree_observation_id=canopy_height_estimations.tree_observation_id
      and m.organization_id=public.current_user_organization_id()
      and public.can_view_mission(m.mission_id)
  )
);

drop policy if exists age_results_read on public.age_estimations;
create policy age_results_read on public.age_estimations
for select to authenticated using(
  public.has_permission('dashboard.analytics.read')
  and exists(
    select 1
    from public.tree_observations t
    join public.survey_missions m using(mission_id)
    where t.tree_observation_id=age_estimations.tree_observation_id
      and m.organization_id=public.current_user_organization_id()
      and public.can_view_mission(m.mission_id)
  )
);

drop policy if exists count_results_read on public.tree_count_summaries;
create policy count_results_read on public.tree_count_summaries
for select to authenticated using(
  public.has_permission('dashboard.analytics.read')
  and exists(
    select 1 from public.survey_missions m
    where m.mission_id=tree_count_summaries.mission_id
      and m.organization_id=public.current_user_organization_id()
      and public.can_view_mission(m.mission_id)
  )
);

create or replace function public.assert_researcher_analysis_access(p_mission_id uuid)
returns void
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  v_organization uuid;
begin
  if public.current_app_user_id() is null then
    raise exception 'unauthenticated' using errcode='42501';
  end if;
  if not public.has_permission('dashboard.analytics.read') then
    raise exception 'forbidden' using errcode='42501';
  end if;

  select organization_id into v_organization
  from public.survey_missions
  where mission_id=p_mission_id;

  if v_organization is null
     or v_organization<>public.current_user_organization_id()
     or not public.can_view_mission(p_mission_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
end
$$;

create or replace function public.get_researcher_analysis_scopes()
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  v_payload jsonb;
begin
  if public.current_app_user_id() is null then
    raise exception 'unauthenticated' using errcode='42501';
  end if;
  if not public.has_permission('dashboard.analytics.read') then
    raise exception 'forbidden' using errcode='42501';
  end if;

  with visible_missions as (
    select m.*, s.site_code, s.name as site_name, s.status as site_status
    from public.survey_missions m
    join public.survey_sites s on s.site_id=m.site_id
    where m.organization_id=public.current_user_organization_id()
      and public.can_view_mission(m.mission_id)
  )
  select jsonb_build_object(
    'sites', (
      select coalesce(jsonb_agg(to_jsonb(site_rows) order by site_name), '[]'::jsonb)
      from (
        select site_id, max(site_code) as site_code, max(site_name) as site_name,
          max(site_status) as status, count(*) as mission_count
        from visible_missions
        group by site_id
      ) site_rows
    ),
    'missions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'site_id', vm.site_id,
        'site_name', vm.site_name,
        'mission_id', vm.mission_id,
        'mission_code', vm.mission_code,
        'mission_title', vm.title,
        'mission_status', vm.status,
        'planned_start', vm.planned_start,
        'coverage_target_ha', vm.coverage_target_ha,
        'coverage_completed_ha', vm.coverage_completed_ha,
        'result_counts', jsonb_build_object(
          'tree_detection', (select count(*) from public.tree_observations t where t.mission_id=vm.mission_id),
          'species_classification', (select count(*) from public.species_classification_results r join public.tree_observations t using(tree_observation_id) where t.mission_id=vm.mission_id and (r.is_final or r.rank_no=1)),
          'canopy_height', (select count(*) from public.canopy_height_estimations r join public.tree_observations t using(tree_observation_id) where t.mission_id=vm.mission_id and r.is_final),
          'age_approximation', (select count(*) from public.age_estimations r join public.tree_observations t using(tree_observation_id) where t.mission_id=vm.mission_id and r.is_final)
        ),
        'flights', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'flight_session_id', f.flight_session_id,
            'flight_code', f.sortie_code,
            'status', f.status,
            'review_status', f.review_status,
            'started_at', f.started_at
          ) order by f.started_at nulls last), '[]'::jsonb)
          from public.flight_sessions f where f.mission_id=vm.mission_id
        ),
        'model_versions', (
          select coalesce(jsonb_agg(distinct jsonb_build_object(
            'model_version_id', mv.version_id,
            'version_label', mv.version,
            'model_name', am.name,
            'task_type', am.task_type
          )), '[]'::jsonb)
          from public.tree_observations t
          join public.model_runs mr using(model_run_id)
          join public.ai_model_versions mv on mv.version_id=mr.model_version_id
          join public.ai_models am using(model_id)
          where t.mission_id=vm.mission_id
        )
      ) order by vm.planned_start desc), '[]'::jsonb)
      from visible_missions vm
    )
  ) into v_payload;

  return v_payload;
end
$$;

create or replace function public.get_researcher_analysis_payload(
  p_kind text,
  p_mission_id uuid,
  p_flight_id uuid default null,
  p_model_version_id uuid default null,
  p_date_from timestamptz default null,
  p_date_to timestamptz default null,
  p_validation_status text default null,
  p_confidence_min numeric default null,
  p_confidence_max numeric default null,
  p_page integer default 1,
  p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,extensions
as $$
declare
  v_payload jsonb;
  v_offset integer;
  v_page_size integer;
begin
  if p_kind not in('tree-detection','species-classification','canopy-height','age-approximation') then
    raise exception 'unsupported analysis kind' using errcode='22023';
  end if;
  perform public.assert_researcher_analysis_access(p_mission_id);
  v_page_size:=least(greatest(coalesce(p_page_size,25),1),100);
  v_offset:=(greatest(coalesce(p_page,1),1)-1)*v_page_size;

  with base as (
    select
      case p_kind
        when 'tree-detection' then t.tree_observation_id
        when 'species-classification' then sr.classification_result_id
        when 'canopy-height' then he.height_estimation_id
        else ae.age_estimation_id
      end as result_id,
      t.tree_observation_id,
      t.tree_code,
      s.site_id,
      s.site_code,
      s.name as site_name,
      m.mission_id,
      m.mission_code,
      m.title as mission_title,
      m.status as mission_status,
      m.planned_start as survey_date,
      m.coverage_target_ha,
      m.coverage_completed_ha,
      f.flight_session_id,
      f.sortie_code as flight_code,
      f.review_status as flight_review_status,
      mr.processing_job_id,
      mr.model_run_id,
      mv.version_id as model_version_id,
      mv.version as version_label,
      am.model_id,
      am.name as model_name,
      am.task_type as model_task_type,
      t.source_media_id,
      media.file_name as source_file_name,
      case when p_kind='canopy-height' then he.source_dataset_id
           when p_kind='age-approximation' then age_height.source_dataset_id end as source_dataset_id,
      case when p_kind='canopy-height' then he.source_product_id
           when p_kind='age-approximation' then age_height.source_product_id end as source_product_id,
      case p_kind
        when 'tree-detection' then t.detection_confidence
        when 'species-classification' then sr.confidence_score
        when 'canopy-height' then he.confidence_score
        else ae.confidence_score
      end as confidence,
      case when p_kind='species-classification' then sr.validation_status else t.validation_status end as validation_status,
      case p_kind
        when 'tree-detection' then 'Detected tree'
        when 'species-classification' then coalesce(corrected_species.scientific_name,predicted_species.scientific_name,'Unclassified')
        when 'canopy-height' then concat(he.height_m,' m')
        else concat(ae.estimated_age_years,' years (approx.)')
      end as result_label,
      case when p_kind='canopy-height' then he.height_m
           when p_kind='age-approximation' then ae.estimated_age_years end as numeric_value,
      coalesce(corrected_species.scientific_name,predicted_species.scientific_name,tree_species.scientific_name) as species_name,
      sr.rank_no,
      sr.classification_basis,
      he.method as estimation_method,
      he.ground_truth_height_m,
      he.error_m as height_error_m,
      ae.min_age_years,
      ae.max_age_years,
      ae.assumptions,
      ae.ground_truth_age_years,
      ae.error_years as age_error_years,
      gm.model_name as growth_model_name,
      st_asgeojson(t.tree_location)::jsonb as location,
      case when t.crown_polygon is null then null else st_asgeojson(t.crown_polygon)::jsonb end as crown_polygon,
      t.bounding_box,
      case p_kind
        when 'species-classification' then sr.created_at
        when 'canopy-height' then he.created_at
        when 'age-approximation' then ae.created_at
        else t.created_at
      end as created_at
    from public.tree_observations t
    join public.survey_missions m using(mission_id)
    join public.survey_sites s on s.site_id=m.site_id
    left join public.flight_sessions f using(flight_session_id)
    left join lateral (
      select x.* from public.species_classification_results x
      where x.tree_observation_id=t.tree_observation_id
      order by x.is_final desc, x.rank_no, x.created_at desc limit 1
    ) sr on p_kind='species-classification'
    left join lateral (
      select x.* from public.canopy_height_estimations x
      where x.tree_observation_id=t.tree_observation_id
      order by x.is_final desc, x.created_at desc limit 1
    ) he on p_kind='canopy-height'
    left join lateral (
      select x.* from public.age_estimations x
      where x.tree_observation_id=t.tree_observation_id
      order by x.is_final desc, x.created_at desc limit 1
    ) ae on p_kind='age-approximation'
    left join public.canopy_height_estimations age_height on age_height.height_estimation_id=ae.height_estimation_id
    left join public.species_growth_models gm on gm.growth_model_id=ae.growth_model_id
    left join public.mangrove_species predicted_species on predicted_species.species_id=sr.predicted_species_id
    left join public.mangrove_species corrected_species on corrected_species.species_id=sr.corrected_species_id
    left join public.mangrove_species tree_species on tree_species.species_id=coalesce(t.accepted_species_id,t.predicted_species_id)
    left join public.model_runs mr on mr.model_run_id=coalesce(sr.model_run_id,he.model_run_id,ae.model_run_id,t.model_run_id)
    left join public.processing_jobs pj using(processing_job_id)
    left join public.ai_model_versions mv on mv.version_id=mr.model_version_id
    left join public.ai_models am using(model_id)
    left join public.media_assets media on media.media_id=t.source_media_id
    where t.mission_id=p_mission_id
      and (p_flight_id is null or t.flight_session_id=p_flight_id)
      and (p_kind='tree-detection'
        or (p_kind='species-classification' and sr.classification_result_id is not null)
        or (p_kind='canopy-height' and he.height_estimation_id is not null)
        or (p_kind='age-approximation' and ae.age_estimation_id is not null))
  ),
  filtered as (
    select * from base
    where (p_model_version_id is null or model_version_id=p_model_version_id)
      and (p_date_from is null or created_at>=p_date_from)
      and (p_date_to is null or created_at<=p_date_to)
      and (p_validation_status is null or validation_status=p_validation_status)
      and (p_confidence_min is null or confidence>=p_confidence_min)
      and (p_confidence_max is null or confidence<=p_confidence_max)
  ),
  mission_context as (
    select m.*,s.site_code,s.name as site_name
    from public.survey_missions m join public.survey_sites s using(site_id)
    where m.mission_id=p_mission_id
  )
  select jsonb_build_object(
    'kind', p_kind,
    'context', (
      select jsonb_build_object(
        'site_id', mc.site_id,
        'site_code', mc.site_code,
        'site_name', mc.site_name,
        'mission_id', mc.mission_id,
        'mission_code', mc.mission_code,
        'mission_title', mc.title,
        'mission_status', mc.status,
        'survey_date', mc.planned_start,
        'flight_count', (select count(*) from public.flight_sessions f where f.mission_id=mc.mission_id),
        'approved_flights', (select count(*) from public.flight_sessions f where f.mission_id=mc.mission_id and f.review_status='approved_for_processing'),
        'coverage_target_ha', mc.coverage_target_ha,
        'coverage_completed_ha', mc.coverage_completed_ha,
        'processing_complete', exists(select 1 from public.processing_jobs j where j.mission_id=mc.mission_id and j.job_status='completed'),
        'validation_progress', (
          select jsonb_build_object(
            'total',count(*),
            'validated',count(*) filter(where validation_status in('validated','matched','corrected'))
          ) from base
        )
      ) from mission_context mc
    ),
    'summary', (
      select jsonb_build_object(
        'total',count(*),
        'validated',count(*) filter(where validation_status in('validated','matched','corrected')),
        'high_confidence',count(*) filter(where confidence>=.85),
        'low_confidence',count(*) filter(where confidence<.65),
        'average',avg(numeric_value),
        'median',percentile_cont(.5) within group(order by numeric_value) filter(where numeric_value is not null),
        'minimum',min(numeric_value),
        'maximum',max(numeric_value)
      ) from filtered
    ),
    'charts', jsonb_build_object(
      'confidence_distribution', (
        select coalesce(jsonb_agg(jsonb_build_object('label',label,'value',value) order by bucket),'[]'::jsonb)
        from (select floor(coalesce(confidence,0)*10)/10 bucket,
          concat(round((floor(coalesce(confidence,0)*10)/10)*100),'-',round(((floor(coalesce(confidence,0)*10)/10)+.1)*100),'%') label,
          count(*) value from filtered group by 1) x
      ),
      'by_flight', (
        select coalesce(jsonb_agg(jsonb_build_object('label',coalesce(flight_code,'No flight'),'value',value) order by value desc),'[]'::jsonb)
        from (select flight_code,count(*) value from filtered group by flight_code) x
      ),
      'by_plot', (
        select coalesce(jsonb_agg(jsonb_build_object('label',plot_code,'value',value) order by value desc),'[]'::jsonb)
        from (
          select p.plot_code,count(*) value
          from filtered r
          join public.monitoring_plots p on p.site_id=r.site_id and st_covers(p.plot_geom,st_setsrid(st_geomfromgeojson(r.location::text),4326))
          group by p.plot_code
        ) x
      ),
      'by_species', (
        select coalesce(jsonb_agg(jsonb_build_object('label',coalesce(species_name,'Unknown'),'value',value) order by value desc),'[]'::jsonb)
        from (select species_name,count(*) value from filtered group by species_name) x
      ),
      'validation', (
        select coalesce(jsonb_agg(jsonb_build_object('label',coalesce(validation_status,'unvalidated'),'value',value) order by value desc),'[]'::jsonb)
        from (select validation_status,count(*) value from filtered group by validation_status) x
      ),
      'value_distribution', (
        select coalesce(jsonb_agg(jsonb_build_object('label',label,'value',value) order by bucket),'[]'::jsonb)
        from (select floor(coalesce(numeric_value,0)/5)*5 bucket,
          concat(floor(coalesce(numeric_value,0)/5)*5,'-',floor(coalesce(numeric_value,0)/5)*5+5) label,
          count(*) value from filtered where numeric_value is not null group by 1) x
      ),
      'trend', (
        select coalesce(jsonb_agg(jsonb_build_object('label',trend_date,'value',value) order by trend_date),'[]'::jsonb)
        from (select created_at::date as trend_date,count(*) as value from filtered group by created_at::date) x
      ),
      'ground_truth_comparison', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'label',tree_code,
          'value',numeric_value,
          'reference',case when p_kind='canopy-height' then ground_truth_height_m else ground_truth_age_years end
        )),'[]'::jsonb)
        from filtered
        where (p_kind='canopy-height' and ground_truth_height_m is not null)
           or (p_kind='age-approximation' and ground_truth_age_years is not null)
      )
    ),
    'layers', jsonb_build_object(
      'site_boundary', (
        select jsonb_build_object('type','FeatureCollection','features',coalesce(jsonb_agg(jsonb_build_object(
          'type','Feature','geometry',st_asgeojson(b.boundary_geom)::jsonb,
          'properties',jsonb_build_object('boundary_id',b.boundary_id,'name',b.name,'type',b.boundary_type)
        )),'[]'::jsonb))
        from public.site_boundaries b join mission_context mc on mc.site_id=b.site_id
      ),
      'mission_coverage', (
        select jsonb_build_object('type','FeatureCollection','features',coalesce(jsonb_agg(jsonb_build_object(
          'type','Feature','geometry',st_asgeojson(pp.bounding_geom)::jsonb,
          'properties',jsonb_build_object('product_id',pp.product_id,'type',pp.product_type,'source','photogrammetry')
        )) filter(where pp.bounding_geom is not null),'[]'::jsonb))
        from public.photogrammetry_products pp where pp.mission_id=p_mission_id
      ),
      'flight_routes', (
        select jsonb_build_object('type','FeatureCollection','features',coalesce(jsonb_agg(route.feature) filter(where route.feature is not null),'[]'::jsonb))
        from public.flight_sessions f
        left join lateral (
          select jsonb_build_object(
            'type','Feature',
            'geometry',st_asgeojson(st_makeline(w.waypoint_location order by w.sequence_no))::jsonb,
            'properties',jsonb_build_object('flight_session_id',f.flight_session_id,'flight_code',f.sortie_code)
          ) feature
          from public.flight_waypoints w where w.flight_session_id=f.flight_session_id having count(*)>1
        ) route on true
        where f.mission_id=p_mission_id and (p_flight_id is null or f.flight_session_id=p_flight_id)
      ),
      'results', (
        select jsonb_build_object('type','FeatureCollection','features',coalesce(jsonb_agg(jsonb_build_object(
          'type','Feature','geometry',location,
          'properties',jsonb_build_object(
            'result_id',result_id,'tree_observation_id',tree_observation_id,'tree_code',tree_code,
            'result_label',result_label,'confidence',confidence,'validation_status',validation_status,
            'species',species_name,'value',numeric_value,'crown_polygon',crown_polygon
          )
        )),'[]'::jsonb)) from filtered
      ),
      'validation_points', (
        select jsonb_build_object('type','FeatureCollection','features',coalesce(jsonb_agg(jsonb_build_object(
          'type','Feature','geometry',st_asgeojson(g.ground_location)::jsonb,
          'properties',jsonb_build_object('ground_truth_id',g.ground_truth_id,'field_code',g.field_code,'height_m',g.height_m)
        )),'[]'::jsonb))
        from public.ground_truth_tree_records g
        join public.validation_sessions vs using(validation_session_id)
        where vs.mission_id=p_mission_id
      )
    ),
    'records', (
      select coalesce(jsonb_agg(to_jsonb(page_rows) order by created_at desc),'[]'::jsonb)
      from (select * from filtered order by created_at desc limit v_page_size offset v_offset) page_rows
    ),
    'total_count',(select count(*) from filtered),
    'page',greatest(coalesce(p_page,1),1),
    'page_size',v_page_size,
    'missing_reasons',to_jsonb(array_remove(array[
      case when not exists(select 1 from public.site_boundaries b join mission_context mc on mc.site_id=b.site_id) then 'missing_site_boundary' end,
      case when not exists(select 1 from public.flight_sessions f where f.mission_id=p_mission_id and f.review_status='approved_for_processing') then 'missing_approved_flights' end,
      case when not exists(select 1 from public.processing_jobs j where j.mission_id=p_mission_id and j.job_status='completed') then 'missing_processing_results' end,
      case when not exists(select 1 from filtered) then concat('missing_',replace(p_kind,'-','_'),'_results') end,
      case when not exists(select 1 from public.photogrammetry_products pp where pp.mission_id=p_mission_id and pp.bounding_geom is not null) then 'missing_mission_coverage' end
    ]::text[],null))
  ) into v_payload;

  return v_payload;
end
$$;

create or replace function public.get_tree_detection_analysis(
  p_mission_id uuid,
  p_flight_id uuid default null,
  p_model_version_id uuid default null,
  p_date_from timestamptz default null,
  p_date_to timestamptz default null,
  p_validation_status text default null,
  p_confidence_min numeric default null,
  p_confidence_max numeric default null,
  p_page integer default 1,
  p_page_size integer default 25
) returns jsonb language sql stable security definer set search_path=public
as $$ select public.get_researcher_analysis_payload('tree-detection',p_mission_id,p_flight_id,p_model_version_id,p_date_from,p_date_to,p_validation_status,p_confidence_min,p_confidence_max,p_page,p_page_size) $$;

create or replace function public.get_species_analysis(
  p_mission_id uuid,
  p_flight_id uuid default null,
  p_model_version_id uuid default null,
  p_date_from timestamptz default null,
  p_date_to timestamptz default null,
  p_validation_status text default null,
  p_confidence_min numeric default null,
  p_confidence_max numeric default null,
  p_page integer default 1,
  p_page_size integer default 25
) returns jsonb language sql stable security definer set search_path=public
as $$ select public.get_researcher_analysis_payload('species-classification',p_mission_id,p_flight_id,p_model_version_id,p_date_from,p_date_to,p_validation_status,p_confidence_min,p_confidence_max,p_page,p_page_size) $$;

create or replace function public.get_canopy_height_analysis(
  p_mission_id uuid,
  p_flight_id uuid default null,
  p_model_version_id uuid default null,
  p_date_from timestamptz default null,
  p_date_to timestamptz default null,
  p_validation_status text default null,
  p_confidence_min numeric default null,
  p_confidence_max numeric default null,
  p_page integer default 1,
  p_page_size integer default 25
) returns jsonb language sql stable security definer set search_path=public
as $$ select public.get_researcher_analysis_payload('canopy-height',p_mission_id,p_flight_id,p_model_version_id,p_date_from,p_date_to,p_validation_status,p_confidence_min,p_confidence_max,p_page,p_page_size) $$;

create or replace function public.get_age_analysis(
  p_mission_id uuid,
  p_flight_id uuid default null,
  p_model_version_id uuid default null,
  p_date_from timestamptz default null,
  p_date_to timestamptz default null,
  p_validation_status text default null,
  p_confidence_min numeric default null,
  p_confidence_max numeric default null,
  p_page integer default 1,
  p_page_size integer default 25
) returns jsonb language sql stable security definer set search_path=public
as $$ select public.get_researcher_analysis_payload('age-approximation',p_mission_id,p_flight_id,p_model_version_id,p_date_from,p_date_to,p_validation_status,p_confidence_min,p_confidence_max,p_page,p_page_size) $$;

create or replace function public.get_tree_result_detail(p_tree uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,extensions
as $$
declare
  v_mission uuid;
  v_payload jsonb;
begin
  select mission_id into v_mission from public.tree_observations where tree_observation_id=p_tree;
  perform public.assert_researcher_analysis_access(v_mission);

  select jsonb_build_object(
    'observation',to_jsonb(t),
    'mission',jsonb_build_object('id',m.mission_id,'code',m.mission_code,'title',m.title,'status',m.status),
    'site',jsonb_build_object('id',s.site_id,'code',s.site_code,'name',s.name),
    'flight',jsonb_build_object('id',f.flight_session_id,'code',f.sortie_code,'review_status',f.review_status),
    'model',jsonb_build_object('id',am.model_id,'name',am.name,'type',am.task_type,'version_id',mv.version_id,'version',mv.version),
    'processing_job',to_jsonb(j),
    'model_run',to_jsonb(mr),
    'source_media',to_jsonb(a),
    'map',jsonb_build_object(
      'type','FeatureCollection',
      'features',jsonb_build_array(jsonb_build_object(
        'type','Feature','geometry',st_asgeojson(t.tree_location)::jsonb,
        'properties',jsonb_build_object('kind','tree_location','tree_observation_id',t.tree_observation_id,'tree_code',t.tree_code)
      )) || case when t.crown_polygon is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object(
        'type','Feature','geometry',st_asgeojson(t.crown_polygon)::jsonb,
        'properties',jsonb_build_object('kind','crown_polygon','tree_observation_id',t.tree_observation_id,'tree_code',t.tree_code)
      )) end
    ),
    'species_predictions',(
      select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object(
        'predicted_species',pred.scientific_name,
        'corrected_species',corr.scientific_name
      ) order by x.rank_no),'[]'::jsonb)
      from public.species_classification_results x
      left join public.mangrove_species pred on pred.species_id=x.predicted_species_id
      left join public.mangrove_species corr on corr.species_id=x.corrected_species_id
      where x.tree_observation_id=t.tree_observation_id
    ),
    'height_estimations',(
      select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb)
      from public.canopy_height_estimations x where x.tree_observation_id=t.tree_observation_id
    ),
    'age_estimations',(
      select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object('growth_model',gm.model_name) order by x.created_at desc),'[]'::jsonb)
      from public.age_estimations x
      left join public.species_growth_models gm using(growth_model_id)
      where x.tree_observation_id=t.tree_observation_id
    ),
    'validation_matches',(
      select coalesce(jsonb_agg(to_jsonb(x) order by x.matched_at desc),'[]'::jsonb)
      from public.validation_matches x where x.tree_observation_id=t.tree_observation_id
    )
  ) into v_payload
  from public.tree_observations t
  join public.survey_missions m using(mission_id)
  join public.survey_sites s on s.site_id=m.site_id
  left join public.flight_sessions f using(flight_session_id)
  left join public.model_runs mr using(model_run_id)
  left join public.processing_jobs j using(processing_job_id)
  left join public.ai_model_versions mv on mv.version_id=mr.model_version_id
  left join public.ai_models am using(model_id)
  left join public.media_assets a on a.media_id=t.source_media_id
  where t.tree_observation_id=p_tree;

  return v_payload;
end
$$;

revoke all on function public.assert_researcher_analysis_access(uuid) from public,anon,authenticated;
revoke all on function public.get_researcher_analysis_payload(text,uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,integer,integer) from public,anon,authenticated;
revoke all on function public.get_researcher_analysis_scopes() from public,anon;
revoke all on function public.get_tree_detection_analysis(uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,integer,integer) from public,anon;
revoke all on function public.get_species_analysis(uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,integer,integer) from public,anon;
revoke all on function public.get_canopy_height_analysis(uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,integer,integer) from public,anon;
revoke all on function public.get_age_analysis(uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,integer,integer) from public,anon;

grant execute on function public.get_researcher_analysis_scopes() to authenticated;
grant execute on function public.get_tree_detection_analysis(uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,integer,integer) to authenticated;
grant execute on function public.get_species_analysis(uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,integer,integer) to authenticated;
grant execute on function public.get_canopy_height_analysis(uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,integer,integer) to authenticated;
grant execute on function public.get_age_analysis(uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,integer,integer) to authenticated;
grant execute on function public.get_tree_result_detail(uuid) to authenticated;
