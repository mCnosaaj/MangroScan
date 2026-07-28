-- Mission-scoped Researcher confidence review and field-validation workflow.
-- AI predictions remain immutable; accepted/corrected values live in validation evidence.

alter table public.confidence_review_flags
  add column if not exists mission_id uuid references public.survey_missions on delete cascade,
  add column if not exists flight_session_id uuid references public.flight_sessions on delete set null,
  add column if not exists assigned_to uuid references public.users,
  add column if not exists validation_session_id uuid references public.validation_sessions on delete set null,
  add column if not exists review_note text,
  add column if not exists dismissed_reason text,
  add column if not exists reviewed_by uuid references public.users,
  add column if not exists reviewed_at timestamptz;

update public.confidence_review_flags f
set mission_id = t.mission_id,
    flight_session_id = t.flight_session_id
from public.tree_observations t
where t.tree_observation_id = f.tree_observation_id
  and f.mission_id is null;

alter table public.confidence_review_flags
  alter column tree_observation_id drop not null;

alter table public.confidence_review_flags
  drop constraint if exists confidence_review_flags_status_check;
alter table public.confidence_review_flags
  add constraint confidence_review_flags_status_check
  check(status in('open','assigned','in_review','awaiting_field_validation','resolved','dismissed'));
alter table public.confidence_review_flags
  add constraint confidence_review_flags_mission_check
  check(mission_id is not null);

drop index if exists public.confidence_active_flag_key;
create unique index confidence_active_flag_key
on public.confidence_review_flags(
  mission_id,
  result_type,
  coalesce(source_result_id,'00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(tree_observation_id,'00000000-0000-0000-0000-000000000000'::uuid)
)
where status in('open','assigned','in_review','awaiting_field_validation');

alter table public.validation_sessions
  add column if not exists session_name text,
  add column if not exists validation_method text,
  add column if not exists validation_date date,
  add column if not exists assigned_to uuid references public.users,
  add column if not exists notes text,
  add column if not exists completed_at timestamptz;

alter table public.validation_sessions
  drop constraint if exists validation_sessions_status_check;
alter table public.validation_sessions
  add constraint validation_sessions_status_check
  check(status in('planned','in_progress','completed','cancelled'));

alter table public.ground_truth_tree_records
  add column if not exists is_tree boolean,
  add column if not exists age_notes text,
  add column if not exists corrected_geometry geometry(Geometry,4326),
  add column if not exists updated_at timestamptz not null default now();

alter table public.validation_matches
  add column if not exists validation_session_id uuid references public.validation_sessions on delete cascade,
  add column if not exists accepted_species_id uuid references public.mangrove_species,
  add column if not exists accepted_height_m numeric(8,3),
  add column if not exists accepted_age_years numeric(8,2),
  add column if not exists accepted_is_tree boolean,
  add column if not exists corrected_geometry geometry(Geometry,4326),
  add column if not exists original_prediction jsonb not null default '{}'::jsonb,
  add column if not exists validation_evidence jsonb not null default '{}'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

update public.validation_matches vm
set validation_session_id = gt.validation_session_id
from public.ground_truth_tree_records gt
where gt.ground_truth_id = vm.ground_truth_id
  and vm.validation_session_id is null;

alter table public.validation_matches
  alter column ground_truth_id drop not null;

alter table public.validation_matches
  add constraint validation_matches_session_check
  check(validation_session_id is not null);
alter table public.validation_matches
  add constraint validation_matches_decision_evidence_check
  check(
    (decision in('matched','corrected') and ground_truth_id is not null and tree_observation_id is not null)
    or (decision='false_positive' and tree_observation_id is not null)
    or (decision='false_negative' and ground_truth_id is not null and tree_observation_id is null)
  );

create index if not exists confidence_flags_scope_idx
  on public.confidence_review_flags(mission_id,flight_session_id,status,result_type,confidence_score);
create index if not exists validation_sessions_scope_idx
  on public.validation_sessions(mission_id,flight_session_id,status,validation_date desc);
create index if not exists validation_ground_truth_session_idx
  on public.ground_truth_tree_records(validation_session_id,recorded_at desc);
create index if not exists validation_matches_session_decision_idx
  on public.validation_matches(validation_session_id,decision,matched_at desc);
create index if not exists accuracy_metrics_session_computed_idx
  on public.accuracy_metrics(validation_session_id,computed_at desc);
create index if not exists ground_truth_corrected_geometry_gix
  on public.ground_truth_tree_records using gist(corrected_geometry);
create index if not exists validation_matches_corrected_geometry_gix
  on public.validation_matches using gist(corrected_geometry);

drop trigger if exists ground_truth_tree_records_updated_at on public.ground_truth_tree_records;
create trigger ground_truth_tree_records_updated_at
before update on public.ground_truth_tree_records
for each row execute function public.set_updated_at();

drop trigger if exists validation_matches_updated_at on public.validation_matches;
create trigger validation_matches_updated_at
before update on public.validation_matches
for each row execute function public.set_updated_at();

-- Researchers are responsible for recomputing mission-scoped validation evidence.
insert into public.role_permissions(role_id,permission_id)
select r.role_id,p.permission_id
from public.roles r
join public.permissions p on p.code='accuracy_metrics.compute'
where r.code='researcher'
on conflict do nothing;

-- AI result rows cannot be edited by validation clients. Corrections are stored below.
drop policy if exists observations_validation_update on public.tree_observations;

drop policy if exists flags_read on public.confidence_review_flags;
drop policy if exists flags_manage on public.confidence_review_flags;
create policy flags_read on public.confidence_review_flags
for select to authenticated using(
  public.has_permission('confidence_results.read')
  and exists(
    select 1 from public.survey_missions m
    where m.mission_id=confidence_review_flags.mission_id
      and m.organization_id=public.current_user_organization_id()
      and public.can_view_mission(m.mission_id)
  )
);
create policy flags_manage on public.confidence_review_flags
for all to authenticated using(
  public.has_permission('confidence_results.flag')
  and exists(
    select 1 from public.survey_missions m
    where m.mission_id=confidence_review_flags.mission_id
      and m.organization_id=public.current_user_organization_id()
      and public.can_view_mission(m.mission_id)
  )
) with check(
  public.has_permission('confidence_results.flag')
  and exists(
    select 1 from public.survey_missions m
    where m.mission_id=confidence_review_flags.mission_id
      and m.organization_id=public.current_user_organization_id()
      and public.can_view_mission(m.mission_id)
  )
);

drop policy if exists validation_read on public.validation_sessions;
drop policy if exists validation_manage on public.validation_sessions;
create policy validation_read on public.validation_sessions
for select to authenticated using(
  organization_id=public.current_user_organization_id()
  and public.has_permission('validation_sessions.read')
  and mission_id is not null
  and public.can_view_mission(mission_id)
);
create policy validation_manage on public.validation_sessions
for all to authenticated using(
  organization_id=public.current_user_organization_id()
  and (public.has_permission('validation_sessions.manage') or public.has_permission('validation_sessions.create'))
  and mission_id is not null
  and public.can_view_mission(mission_id)
) with check(
  organization_id=public.current_user_organization_id()
  and (public.has_permission('validation_sessions.manage') or public.has_permission('validation_sessions.create'))
  and mission_id is not null
  and public.can_view_mission(mission_id)
);

drop policy if exists ground_truth_read on public.ground_truth_tree_records;
drop policy if exists ground_truth_manage on public.ground_truth_tree_records;
create policy ground_truth_read on public.ground_truth_tree_records
for select to authenticated using(
  public.has_permission('ground_truth_records.read')
  and exists(
    select 1 from public.validation_sessions vs
    where vs.validation_session_id=ground_truth_tree_records.validation_session_id
      and vs.organization_id=public.current_user_organization_id()
      and public.can_view_mission(vs.mission_id)
  )
);
create policy ground_truth_manage on public.ground_truth_tree_records
for all to authenticated using(
  public.has_permission('ground_truth_records.manage')
  and exists(
    select 1 from public.validation_sessions vs
    where vs.validation_session_id=ground_truth_tree_records.validation_session_id
      and vs.organization_id=public.current_user_organization_id()
      and public.can_view_mission(vs.mission_id)
  )
) with check(
  public.has_permission('ground_truth_records.manage')
  and exists(
    select 1 from public.validation_sessions vs
    where vs.validation_session_id=ground_truth_tree_records.validation_session_id
      and vs.organization_id=public.current_user_organization_id()
      and public.can_view_mission(vs.mission_id)
  )
);

drop policy if exists matches_read on public.validation_matches;
drop policy if exists matches_manage on public.validation_matches;
create policy matches_read on public.validation_matches
for select to authenticated using(
  public.has_permission('validation_matches.read')
  and exists(
    select 1 from public.validation_sessions vs
    where vs.validation_session_id=validation_matches.validation_session_id
      and vs.organization_id=public.current_user_organization_id()
      and public.can_view_mission(vs.mission_id)
  )
);
create policy matches_manage on public.validation_matches
for all to authenticated using(
  public.has_permission('validation_matches.manage')
  and exists(
    select 1 from public.validation_sessions vs
    where vs.validation_session_id=validation_matches.validation_session_id
      and vs.organization_id=public.current_user_organization_id()
      and public.can_view_mission(vs.mission_id)
  )
) with check(
  public.has_permission('validation_matches.manage')
  and exists(
    select 1 from public.validation_sessions vs
    where vs.validation_session_id=validation_matches.validation_session_id
      and vs.organization_id=public.current_user_organization_id()
      and public.can_view_mission(vs.mission_id)
  )
);

drop policy if exists metrics_read on public.accuracy_metrics;
drop policy if exists metrics_compute on public.accuracy_metrics;
create policy metrics_read on public.accuracy_metrics
for select to authenticated using(
  (public.has_permission('accuracy_metrics.read') or public.has_permission('dashboard.analytics.read'))
  and exists(
    select 1 from public.validation_sessions vs
    where vs.validation_session_id=accuracy_metrics.validation_session_id
      and vs.organization_id=public.current_user_organization_id()
      and public.can_view_mission(vs.mission_id)
  )
);
create policy metrics_compute on public.accuracy_metrics
for all to authenticated using(
  public.has_permission('accuracy_metrics.compute')
  and exists(
    select 1 from public.validation_sessions vs
    where vs.validation_session_id=accuracy_metrics.validation_session_id
      and vs.organization_id=public.current_user_organization_id()
      and public.can_view_mission(vs.mission_id)
  )
) with check(
  public.has_permission('accuracy_metrics.compute')
  and exists(
    select 1 from public.validation_sessions vs
    where vs.validation_session_id=accuracy_metrics.validation_session_id
      and vs.organization_id=public.current_user_organization_id()
      and public.can_view_mission(vs.mission_id)
  )
);

create or replace function public.assert_researcher_validation_access(
  p_mission_id uuid,
  p_permission text
)
returns void
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  v_organization uuid;
begin
  if auth.uid() is null or public.current_app_user_id() is null then
    raise exception 'authentication required' using errcode='42501';
  end if;
  if not public.has_permission(p_permission) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  select organization_id into v_organization
  from public.survey_missions
  where mission_id=p_mission_id;
  if v_organization is null
     or v_organization<>public.current_user_organization_id()
     or not public.can_view_mission(p_mission_id) then
    raise exception 'mission is not visible' using errcode='42501';
  end if;
end
$$;

create or replace function public.get_researcher_validation_scopes()
returns jsonb
language plpgsql
stable
security definer
set search_path=public,extensions
as $$
declare
  v_payload jsonb;
begin
  if auth.uid() is null or not public.has_permission('validation_sessions.read') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  with visible_missions as (
    select m.*,s.site_code,s.name as site_name
    from public.survey_missions m
    join public.survey_sites s using(site_id)
    where m.organization_id=public.current_user_organization_id()
      and public.can_view_mission(m.mission_id)
  )
  select jsonb_build_object(
    'missions',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'mission_id',vm.mission_id,'mission_code',vm.mission_code,'mission_title',vm.title,
        'mission_status',vm.status,'site_id',vm.site_id,'site_code',vm.site_code,'site_name',vm.site_name,
        'flights',(select coalesce(jsonb_agg(jsonb_build_object(
          'flight_session_id',f.flight_session_id,'flight_code',f.sortie_code,
          'status',f.status,'review_status',f.review_status
        ) order by f.sortie_code),'[]'::jsonb) from public.flight_sessions f where f.mission_id=vm.mission_id),
        'plots',(select coalesce(jsonb_agg(jsonb_build_object(
          'plot_id',p.plot_id,'plot_code',p.plot_code,'name',p.name
        ) order by p.plot_code),'[]'::jsonb) from public.monitoring_plots p where p.site_id=vm.site_id)
      ) order by vm.planned_start desc),'[]'::jsonb)
      from visible_missions vm
    ),
    'sessions',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'validation_session_id',vs.validation_session_id,'session_name',vs.session_name,
        'mission_id',vs.mission_id,'mission_code',vm.mission_code,'mission_title',vm.title,
        'site_name',vm.site_name,'flight_session_id',vs.flight_session_id,
        'flight_code',f.sortie_code,'plot_id',vs.plot_id,'plot_code',p.plot_code,
        'status',vs.status,'validation_method',vs.validation_method,
        'validation_date',vs.validation_date,'assigned_to',vs.assigned_to,
        'assigned_name',coalesce(u.display_name,u.email),'created_at',vs.created_at,
        'ground_truth_count',(select count(*) from public.ground_truth_tree_records gt where gt.validation_session_id=vs.validation_session_id),
        'match_count',(select count(*) from public.validation_matches mt where mt.validation_session_id=vs.validation_session_id)
      ) order by vs.created_at desc),'[]'::jsonb)
      from public.validation_sessions vs
      join visible_missions vm using(mission_id)
      left join public.flight_sessions f using(flight_session_id)
      left join public.monitoring_plots p using(plot_id)
      left join public.users u on u.user_id=vs.assigned_to
    ),
    'species',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'species_id',species_id,'scientific_name',scientific_name,'common_name',common_name
      ) order by scientific_name),'[]'::jsonb)
      from public.mangrove_species where is_active
    ),
    'assignees',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id',u.user_id,'full_name',u.display_name,'email',u.email,'role_code',r.code
      ) order by u.display_name,u.email),'[]'::jsonb)
      from public.users u
      join public.user_roles ur using(user_id)
      join public.roles r using(role_id)
      where u.organization_id=public.current_user_organization_id()
        and u.status='active'
        and r.code in('researcher','environmental_specialist')
    )
  ) into v_payload;
  return v_payload;
end
$$;

create or replace function public.get_confidence_review_queue(
  p_mission_id uuid,
  p_flight_id uuid default null,
  p_result_type text default null,
  p_status text default null,
  p_severity text default null,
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
  v_page_size integer:=least(greatest(coalesce(p_page_size,25),1),100);
  v_offset integer:=(greatest(coalesce(p_page,1),1)-1)*least(greatest(coalesce(p_page_size,25),1),100);
begin
  perform public.assert_researcher_validation_access(p_mission_id,'confidence_results.read');
  if p_flight_id is not null and not exists(
    select 1 from public.flight_sessions where flight_session_id=p_flight_id and mission_id=p_mission_id
  ) then
    raise exception 'flight does not belong to mission' using errcode='22023';
  end if;

  with candidates as (
    select t.tree_observation_id as result_id,t.tree_observation_id,'detection'::text as result_type,
      t.detection_confidence as confidence,t.mission_id,t.flight_session_id,t.model_run_id,t.source_media_id,
      t.created_at,jsonb_build_object('tree_code',t.tree_code,'bounding_box',t.bounding_box,
        'crown_polygon',case when t.crown_polygon is null then null else st_asgeojson(t.crown_polygon)::jsonb end,
        'is_tree_prediction',true) as ai_output
    from public.tree_observations t where t.mission_id=p_mission_id
    union all
    select sr.classification_result_id,t.tree_observation_id,'species',sr.confidence_score,t.mission_id,
      t.flight_session_id,sr.model_run_id,t.source_media_id,sr.created_at,
      jsonb_build_object('predicted_species_id',sr.predicted_species_id,'predicted_species',sp.scientific_name,
        'rank',sr.rank_no,'classification_basis',sr.classification_basis,
        'alternatives',(select coalesce(jsonb_agg(jsonb_build_object(
          'species',asp.scientific_name,'confidence',alt.confidence_score,'rank',alt.rank_no
        ) order by alt.rank_no),'[]'::jsonb)
        from public.species_classification_results alt
        join public.mangrove_species asp on asp.species_id=alt.predicted_species_id
        where alt.tree_observation_id=t.tree_observation_id and alt.model_run_id=sr.model_run_id)) as ai_output
    from public.species_classification_results sr
    join public.tree_observations t using(tree_observation_id)
    join public.mangrove_species sp on sp.species_id=sr.predicted_species_id
    where t.mission_id=p_mission_id and sr.is_final
    union all
    select he.height_estimation_id,t.tree_observation_id,'height',he.confidence_score,t.mission_id,
      t.flight_session_id,he.model_run_id,t.source_media_id,he.created_at,
      jsonb_build_object('height_m',he.height_m,'method',he.method,
        'source_dataset_id',he.source_dataset_id,'source_product_id',he.source_product_id) as ai_output
    from public.canopy_height_estimations he
    join public.tree_observations t using(tree_observation_id)
    where t.mission_id=p_mission_id and he.is_final
    union all
    select ae.age_estimation_id,t.tree_observation_id,'age',ae.confidence_score,t.mission_id,
      t.flight_session_id,ae.model_run_id,t.source_media_id,ae.created_at,
      jsonb_build_object('estimated_age_years',ae.estimated_age_years,'min_age_years',ae.min_age_years,
        'max_age_years',ae.max_age_years,'assumptions',ae.assumptions,'growth_model_id',ae.growth_model_id) as ai_output
    from public.age_estimations ae
    join public.tree_observations t using(tree_observation_id)
    where t.mission_id=p_mission_id and ae.is_final
    union all
    select tc.tree_count_summary_id,null::uuid,'count',tc.count_confidence_score,tc.mission_id,
      null::uuid,tc.model_run_id,null::uuid,tc.created_at,
      jsonb_build_object('total_detected_trees',tc.total_detected_trees,
        'validated_tree_count',tc.validated_tree_count,
        'density_per_hectare',tc.estimated_density_per_hectare) as ai_output
    from public.tree_count_summaries tc where tc.mission_id=p_mission_id
  ), enriched as (
    select c.*,t.tree_code,t.tree_location,t.crown_polygon,t.bounding_box,
      s.site_id,s.name as site_name,m.mission_code,m.title as mission_title,
      f.sortie_code as flight_code,media.file_name as source_file_name,media.storage_path as source_storage_path,
      pj.processing_job_id,mr.model_version_id,mv.version as version_label,am.name as model_name,am.task_type,
      flag.flag_id,coalesce(flag.status,'open') as review_status,flag.reason,flag.review_note,
      flag.dismissed_reason,flag.assigned_to,coalesce(au.display_name,au.email) as assigned_name,
      flag.validation_session_id,
      case when c.confidence is null or c.confidence<.5 then 'critical'
           when c.confidence<.65 then 'high' else 'moderate' end as severity
    from candidates c
    join public.survey_missions m using(mission_id)
    join public.survey_sites s using(site_id)
    left join public.tree_observations t using(tree_observation_id)
    left join public.flight_sessions f on f.flight_session_id=c.flight_session_id
    left join public.model_runs mr on mr.model_run_id=c.model_run_id
    left join public.processing_jobs pj using(processing_job_id)
    left join public.ai_model_versions mv on mv.version_id=mr.model_version_id
    left join public.ai_models am using(model_id)
    left join public.media_assets media on media.media_id=c.source_media_id
    left join lateral(
      select x.* from public.confidence_review_flags x
      where x.mission_id=c.mission_id and x.result_type=c.result_type
        and x.source_result_id=c.result_id
      order by x.updated_at desc limit 1
    ) flag on true
    left join public.users au on au.user_id=flag.assigned_to
    where (c.confidence is null or c.confidence<.80 or flag.flag_id is not null)
      and (p_flight_id is null or c.flight_session_id=p_flight_id)
  ), filtered as (
    select * from enriched
    where (p_result_type is null or result_type=p_result_type)
      and (p_status is null or review_status=p_status)
      and (p_severity is null or severity=p_severity)
  ), page_rows as (
    select * from filtered order by
      case severity when 'critical' then 1 when 'high' then 2 else 3 end,
      confidence nulls first,created_at desc
    offset v_offset limit v_page_size
  )
  select jsonb_build_object(
    'context',jsonb_build_object(
      'mission_id',m.mission_id,'mission_code',m.mission_code,'mission_title',m.title,
      'site_id',s.site_id,'site_name',s.name,'flight_session_id',p_flight_id,
      'flight_code',(select sortie_code from public.flight_sessions where flight_session_id=p_flight_id)
    ),
    'summary',jsonb_build_object(
      'total',(select count(*) from filtered),
      'critical',(select count(*) from filtered where severity='critical'),
      'high',(select count(*) from filtered where severity='high'),
      'moderate',(select count(*) from filtered where severity='moderate'),
      'awaiting_field_validation',(select count(*) from filtered where review_status='awaiting_field_validation'),
      'resolved',(select count(*) from filtered where review_status='resolved')
    ),
    'groups',(select coalesce(jsonb_agg(to_jsonb(g) order by result_type,severity),'[]'::jsonb)
      from (select result_type,severity,review_status,count(*) as count from filtered
        group by result_type,severity,review_status) g),
    'records',(select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object(
      'location',case when r.tree_location is null then null else st_asgeojson(r.tree_location)::jsonb end,
      'crown_geometry',case when r.crown_polygon is null then null else st_asgeojson(r.crown_polygon)::jsonb end,
      'related_outputs',case when r.tree_observation_id is null then '{}'::jsonb else jsonb_build_object(
        'height',(select jsonb_build_object('height_m',x.height_m,'confidence',x.confidence_score)
          from public.canopy_height_estimations x where x.tree_observation_id=r.tree_observation_id
          order by x.is_final desc,x.created_at desc limit 1),
        'age',(select jsonb_build_object('estimated_age_years',x.estimated_age_years,'confidence',x.confidence_score)
          from public.age_estimations x where x.tree_observation_id=r.tree_observation_id
          order by x.is_final desc,x.created_at desc limit 1),
        'validation',(select coalesce(jsonb_agg(to_jsonb(x) order by x.matched_at desc),'[]'::jsonb)
          from public.validation_matches x where x.tree_observation_id=r.tree_observation_id)
      ) end
    ) order by case r.severity when 'critical' then 1 when 'high' then 2 else 3 end,
      r.confidence nulls first,r.created_at desc),'[]'::jsonb) from page_rows r),
    'map',jsonb_build_object('type','FeatureCollection','features',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'type','Feature','geometry',st_asgeojson(r.tree_location)::jsonb,
        'properties',jsonb_build_object('result_id',r.result_id,'tree_observation_id',r.tree_observation_id,
          'tree_code',r.tree_code,'result_type',r.result_type,'confidence',r.confidence,
          'severity',r.severity,'review_status',r.review_status)
      )),'[]'::jsonb) from page_rows r where r.tree_location is not null
    )),
    'page',greatest(coalesce(p_page,1),1),'page_size',v_page_size,
    'total_count',(select count(*) from filtered)
  ) into v_payload
  from public.survey_missions m join public.survey_sites s using(site_id)
  where m.mission_id=p_mission_id;
  return v_payload;
end
$$;

create or replace function public.upsert_confidence_review_flag(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_mission uuid:=(p_payload->>'mission_id')::uuid;
  v_tree uuid:=nullif(p_payload->>'tree_observation_id','')::uuid;
  v_source uuid:=nullif(p_payload->>'source_result_id','')::uuid;
  v_result_type text:=p_payload->>'result_type';
  v_status text:=coalesce(p_payload->>'status','open');
  v_flight uuid;
  v_confidence numeric;
  v_flag public.confidence_review_flags;
begin
  perform public.assert_researcher_validation_access(v_mission,'confidence_results.flag');
  if v_status not in('open','assigned','in_review','awaiting_field_validation','resolved','dismissed') then
    raise exception 'invalid confidence review status' using errcode='22023';
  end if;
  if v_status='dismissed' and nullif(trim(p_payload->>'dismissed_reason'),'') is null then
    raise exception 'dismissal reason is required' using errcode='22023';
  end if;
  if v_tree is not null then
    select flight_session_id into v_flight from public.tree_observations
    where tree_observation_id=v_tree and mission_id=v_mission;
    if not found then raise exception 'tree observation is outside mission' using errcode='22023'; end if;
  end if;
  if v_result_type='detection' then
    select detection_confidence into v_confidence from public.tree_observations where tree_observation_id=v_source;
  elsif v_result_type='species' then
    select confidence_score into v_confidence from public.species_classification_results where classification_result_id=v_source;
  elsif v_result_type='height' then
    select confidence_score into v_confidence from public.canopy_height_estimations where height_estimation_id=v_source;
  elsif v_result_type='age' then
    select confidence_score into v_confidence from public.age_estimations where age_estimation_id=v_source;
  elsif v_result_type='count' then
    select count_confidence_score into v_confidence from public.tree_count_summaries
    where tree_count_summary_id=v_source and mission_id=v_mission;
  else
    raise exception 'invalid result type' using errcode='22023';
  end if;
  if v_confidence is null and v_source is not null then
    raise exception 'source result is outside mission or unavailable' using errcode='22023';
  end if;

  select * into v_flag from public.confidence_review_flags
  where mission_id=v_mission and result_type=v_result_type
    and source_result_id is not distinct from v_source
    and tree_observation_id is not distinct from v_tree
  order by updated_at desc limit 1;

  if v_flag.flag_id is null then
    insert into public.confidence_review_flags(
      mission_id,flight_session_id,tree_observation_id,result_type,source_result_id,
      confidence_score,threshold_used,reason,status,flagged_by,assigned_to,
      validation_session_id,review_note,dismissed_reason,reviewed_by,reviewed_at,
      resolved_by,resolved_at,resolution_notes
    ) values(
      v_mission,v_flight,v_tree,v_result_type,v_source,v_confidence,
      coalesce((p_payload->>'threshold_used')::numeric,.80),p_payload->>'reason',v_status,
      auth.uid(),nullif(p_payload->>'assigned_to','')::uuid,
      nullif(p_payload->>'validation_session_id','')::uuid,p_payload->>'review_note',
      p_payload->>'dismissed_reason',auth.uid(),now(),
      case when v_status in('resolved','dismissed') then auth.uid() end,
      case when v_status in('resolved','dismissed') then now() end,
      p_payload->>'resolution_notes'
    ) returning * into v_flag;
  else
    update public.confidence_review_flags set
      status=v_status,
      reason=coalesce(p_payload->>'reason',reason),
      assigned_to=coalesce(nullif(p_payload->>'assigned_to','')::uuid,assigned_to),
      validation_session_id=coalesce(nullif(p_payload->>'validation_session_id','')::uuid,validation_session_id),
      review_note=coalesce(p_payload->>'review_note',review_note),
      dismissed_reason=case when v_status='dismissed' then p_payload->>'dismissed_reason' else dismissed_reason end,
      reviewed_by=auth.uid(),reviewed_at=now(),
      resolved_by=case when v_status in('resolved','dismissed') then auth.uid() else null end,
      resolved_at=case when v_status in('resolved','dismissed') then now() else null end,
      resolution_notes=coalesce(p_payload->>'resolution_notes',resolution_notes)
    where flag_id=v_flag.flag_id returning * into v_flag;
  end if;
  return to_jsonb(v_flag);
end
$$;

create or replace function public.create_researcher_validation_session(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_mission uuid:=(p_payload->>'mission_id')::uuid;
  v_site uuid;
  v_organization uuid;
  v_flight uuid:=nullif(p_payload->>'flight_session_id','')::uuid;
  v_plot uuid:=nullif(p_payload->>'plot_id','')::uuid;
  v_assigned uuid:=coalesce(nullif(p_payload->>'assigned_to','')::uuid,auth.uid());
  v_session public.validation_sessions;
begin
  perform public.assert_researcher_validation_access(v_mission,'validation_sessions.create');
  select site_id,organization_id into v_site,v_organization
  from public.survey_missions where mission_id=v_mission;
  if v_flight is not null and not exists(
    select 1 from public.flight_sessions where flight_session_id=v_flight and mission_id=v_mission
  ) then raise exception 'flight does not belong to mission' using errcode='22023'; end if;
  if v_plot is not null and not exists(
    select 1 from public.monitoring_plots where plot_id=v_plot and site_id=v_site
  ) then raise exception 'plot does not belong to mission site' using errcode='22023'; end if;
  if not exists(
    select 1 from public.users where user_id=v_assigned
      and organization_id=v_organization and status='active'
  ) then raise exception 'assignee is outside organization' using errcode='22023'; end if;
  insert into public.validation_sessions(
    organization_id,site_id,mission_id,flight_session_id,plot_id,status,created_by,
    session_name,validation_method,validation_date,assigned_to,notes
  ) values(
    v_organization,v_site,v_mission,v_flight,v_plot,'planned',auth.uid(),
    coalesce(nullif(trim(p_payload->>'session_name'),''),'Mission field validation'),
    coalesce(nullif(trim(p_payload->>'validation_method'),''),'targeted_low_confidence_review'),
    coalesce((p_payload->>'validation_date')::date,current_date),v_assigned,p_payload->>'notes'
  ) returning * into v_session;
  update public.confidence_review_flags set
    validation_session_id=v_session.validation_session_id,
    status='awaiting_field_validation',reviewed_by=auth.uid(),reviewed_at=now()
  where flag_id=nullif(p_payload->>'flag_id','')::uuid and mission_id=v_mission;
  return to_jsonb(v_session);
end
$$;

create or replace function public.create_researcher_ground_truth_record(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public,extensions
as $$
declare
  v_session uuid:=(p_payload->>'validation_session_id')::uuid;
  v_mission uuid;
  v_record public.ground_truth_tree_records;
  v_geometry geometry;
begin
  select mission_id into v_mission from public.validation_sessions where validation_session_id=v_session;
  perform public.assert_researcher_validation_access(v_mission,'ground_truth_records.manage');
  v_geometry:=st_setsrid(st_makepoint(
    (p_payload->>'longitude')::double precision,(p_payload->>'latitude')::double precision
  ),4326);
  if not st_isvalid(v_geometry) then raise exception 'invalid ground location' using errcode='22023'; end if;
  insert into public.ground_truth_tree_records(
    validation_session_id,field_code,species_id,ground_location,height_m,crown_diameter_m,
    estimated_age_years,diameter_cm,health_status,photo_path,notes,recorded_by,recorded_at,
    is_tree,age_notes,corrected_geometry
  ) values(
    v_session,trim(p_payload->>'field_code'),nullif(p_payload->>'species_id','')::uuid,
    v_geometry,nullif(p_payload->>'height_m','')::numeric,nullif(p_payload->>'crown_diameter_m','')::numeric,
    nullif(p_payload->>'estimated_age_years','')::numeric,nullif(p_payload->>'diameter_cm','')::numeric,
    p_payload->>'health_status',p_payload->>'photo_path',p_payload->>'notes',auth.uid(),
    coalesce((p_payload->>'recorded_at')::timestamptz,now()),
    coalesce((p_payload->>'is_tree')::boolean,true),p_payload->>'age_notes',
    case when p_payload ? 'corrected_geometry'
      then st_setsrid(st_geomfromgeojson((p_payload->'corrected_geometry')::text),4326) end
  ) returning * into v_record;
  update public.validation_sessions set status='in_progress'
  where validation_session_id=v_session and status='planned';
  return to_jsonb(v_record) || jsonb_build_object(
    'longitude',st_x(v_record.ground_location),'latitude',st_y(v_record.ground_location)
  );
end
$$;

create or replace function public.save_researcher_validation_decision(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public,extensions
as $$
declare
  v_session uuid:=(p_payload->>'validation_session_id')::uuid;
  v_ground uuid:=nullif(p_payload->>'ground_truth_id','')::uuid;
  v_tree uuid:=nullif(p_payload->>'tree_observation_id','')::uuid;
  v_decision text:=p_payload->>'decision';
  v_mission uuid;
  v_gt public.ground_truth_tree_records;
  v_tree_row public.tree_observations;
  v_match public.validation_matches;
  v_original jsonb:='{}'::jsonb;
  v_ai_height numeric;
  v_ai_age numeric;
  v_ai_species uuid;
  v_corrected geometry;
  v_distance numeric;
begin
  select mission_id into v_mission from public.validation_sessions where validation_session_id=v_session;
  perform public.assert_researcher_validation_access(v_mission,'validation_matches.manage');
  if v_decision not in('matched','false_positive','false_negative','corrected') then
    raise exception 'invalid validation decision' using errcode='22023';
  end if;
  if v_ground is not null then
    select * into v_gt from public.ground_truth_tree_records
    where ground_truth_id=v_ground and validation_session_id=v_session;
    if not found then raise exception 'ground truth is outside validation session' using errcode='22023'; end if;
  end if;
  if v_tree is not null then
    select * into v_tree_row from public.tree_observations
    where tree_observation_id=v_tree and mission_id=v_mission;
    if not found then raise exception 'AI observation is outside validation mission' using errcode='22023'; end if;
    select predicted_species_id into v_ai_species from public.species_classification_results
      where tree_observation_id=v_tree order by is_final desc,rank_no,created_at desc limit 1;
    select height_m into v_ai_height from public.canopy_height_estimations
      where tree_observation_id=v_tree order by is_final desc,created_at desc limit 1;
    select estimated_age_years into v_ai_age from public.age_estimations
      where tree_observation_id=v_tree order by is_final desc,created_at desc limit 1;
    v_original:=jsonb_build_object(
      'tree_observation',to_jsonb(v_tree_row),
      'tree_location',st_asgeojson(v_tree_row.tree_location)::jsonb,
      'crown_polygon',case when v_tree_row.crown_polygon is null then null else st_asgeojson(v_tree_row.crown_polygon)::jsonb end,
      'species_prediction',(select to_jsonb(x) from public.species_classification_results x
        where x.tree_observation_id=v_tree order by x.is_final desc,x.rank_no,x.created_at desc limit 1),
      'height_prediction',(select to_jsonb(x) from public.canopy_height_estimations x
        where x.tree_observation_id=v_tree order by x.is_final desc,x.created_at desc limit 1),
      'age_prediction',(select to_jsonb(x) from public.age_estimations x
        where x.tree_observation_id=v_tree order by x.is_final desc,x.created_at desc limit 1)
    );
  end if;
  if (v_decision in('matched','corrected') and (v_ground is null or v_tree is null))
    or (v_decision='false_positive' and v_tree is null)
    or (v_decision='false_negative' and (v_ground is null or v_tree is not null)) then
    raise exception 'decision evidence is incomplete' using errcode='22023';
  end if;
  if p_payload ? 'corrected_geometry' then
    v_corrected:=st_setsrid(st_geomfromgeojson((p_payload->'corrected_geometry')::text),4326);
  end if;
  if v_ground is not null and v_tree is not null then
    v_distance:=st_distance(v_gt.ground_location::geography,v_tree_row.tree_location::geography);
  end if;

  insert into public.validation_matches(
    validation_session_id,ground_truth_id,tree_observation_id,decision,distance_error_m,
    height_error_m,age_error_years,species_correct,notes,matched_by,matched_at,
    accepted_species_id,accepted_height_m,accepted_age_years,accepted_is_tree,
    corrected_geometry,original_prediction,validation_evidence
  ) values(
    v_session,v_ground,v_tree,v_decision,v_distance,
    case when v_gt.height_m is not null and v_ai_height is not null then v_gt.height_m-v_ai_height end,
    case when v_gt.estimated_age_years is not null and v_ai_age is not null then v_gt.estimated_age_years-v_ai_age end,
    case when v_gt.species_id is not null and v_ai_species is not null then v_gt.species_id=v_ai_species end,
    p_payload->>'notes',auth.uid(),now(),
    coalesce(nullif(p_payload->>'accepted_species_id','')::uuid,v_gt.species_id),
    coalesce(nullif(p_payload->>'accepted_height_m','')::numeric,v_gt.height_m),
    coalesce(nullif(p_payload->>'accepted_age_years','')::numeric,v_gt.estimated_age_years),
    coalesce((p_payload->>'accepted_is_tree')::boolean,v_gt.is_tree,v_decision<>'false_positive'),
    coalesce(v_corrected,v_gt.corrected_geometry),v_original,
    coalesce(p_payload->'validation_evidence','{}'::jsonb)
  ) returning * into v_match;

  update public.validation_sessions set status='in_progress'
  where validation_session_id=v_session and status='planned';
  update public.confidence_review_flags set
    status='resolved',validation_session_id=v_session,resolved_by=auth.uid(),resolved_at=now(),
    resolution_notes=coalesce(p_payload->>'notes','Resolved through validation match.')
  where mission_id=v_mission and tree_observation_id is not distinct from v_tree
    and status in('open','assigned','in_review','awaiting_field_validation');
  return to_jsonb(v_match);
end
$$;

create or replace function public.compute_validation_match_errors(p_validation_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,extensions
as $$
declare
  v_match public.validation_matches;
  v_mission uuid;
  v_gt public.ground_truth_tree_records;
  v_tree public.tree_observations;
  v_height numeric;
  v_age numeric;
  v_species uuid;
begin
  select * into v_match from public.validation_matches where validation_match_id=p_validation_match_id;
  select mission_id into v_mission from public.validation_sessions
    where validation_session_id=v_match.validation_session_id;
  perform public.assert_researcher_validation_access(v_mission,'validation_matches.manage');
  if v_match.ground_truth_id is not null then
    select * into v_gt from public.ground_truth_tree_records where ground_truth_id=v_match.ground_truth_id;
  end if;
  if v_match.tree_observation_id is not null then
    select * into v_tree from public.tree_observations where tree_observation_id=v_match.tree_observation_id;
    select height_m into v_height from public.canopy_height_estimations where tree_observation_id=v_match.tree_observation_id
      order by is_final desc,created_at desc limit 1;
    select estimated_age_years into v_age from public.age_estimations where tree_observation_id=v_match.tree_observation_id
      order by is_final desc,created_at desc limit 1;
    select predicted_species_id into v_species from public.species_classification_results where tree_observation_id=v_match.tree_observation_id
      order by is_final desc,rank_no,created_at desc limit 1;
  end if;
  update public.validation_matches set
    distance_error_m=case when v_gt.ground_location is not null and v_tree.tree_location is not null
      then st_distance(v_gt.ground_location::geography,v_tree.tree_location::geography) end,
    height_error_m=case when v_gt.height_m is not null and v_height is not null then v_gt.height_m-v_height end,
    age_error_years=case when v_gt.estimated_age_years is not null and v_age is not null then v_gt.estimated_age_years-v_age end,
    species_correct=case when v_gt.species_id is not null and v_species is not null then v_gt.species_id=v_species end
  where validation_match_id=p_validation_match_id returning * into v_match;
  return to_jsonb(v_match);
end
$$;

create or replace function public.recompute_validation_accuracy(p_validation_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_mission uuid;
  v_actor uuid:=auth.uid();
  v_payload jsonb;
begin
  select mission_id into v_mission from public.validation_sessions
    where validation_session_id=p_validation_session_id;
  perform public.assert_researcher_validation_access(v_mission,'accuracy_metrics.compute');
  with totals as (
    select
      count(*) filter(where decision in('matched','corrected'))::numeric as tp,
      count(*) filter(where decision='false_positive')::numeric as fp,
      count(*) filter(where decision='false_negative')::numeric as fn
    from public.validation_matches where validation_session_id=p_validation_session_id
  ), computed(metric_code,metric_value,sample_size) as (
    select 'detection_precision',case when tp+fp=0 then 0 else tp/(tp+fp) end,(tp+fp)::integer from totals
    union all select 'detection_recall',case when tp+fn=0 then 0 else tp/(tp+fn) end,(tp+fn)::integer from totals
    union all select 'detection_f1',
      case when (2*tp+fp+fn)=0 then 0 else (2*tp)/(2*tp+fp+fn) end,(tp+fp+fn)::integer from totals
    union all select 'species_accuracy',coalesce(avg(case when species_correct then 1 else 0 end),0),
      count(species_correct)::integer from public.validation_matches where validation_session_id=p_validation_session_id
    union all select 'height_rmse',coalesce(sqrt(avg(power(height_error_m,2))),0),
      count(height_error_m)::integer from public.validation_matches where validation_session_id=p_validation_session_id
    union all select 'height_mae',coalesce(avg(abs(height_error_m)),0),
      count(height_error_m)::integer from public.validation_matches where validation_session_id=p_validation_session_id
    union all select 'age_mae',coalesce(avg(abs(age_error_years)),0),
      count(age_error_years)::integer from public.validation_matches where validation_session_id=p_validation_session_id
    union all select 'mean_spatial_error',coalesce(avg(distance_error_m),0),
      count(distance_error_m)::integer from public.validation_matches where validation_session_id=p_validation_session_id
  ), upserted as (
    insert into public.accuracy_metrics(
      validation_session_id,metric_code,metric_value,sample_size,computed_by,computed_at
    )
    select p_validation_session_id,metric_code,metric_value,sample_size,v_actor,now() from computed
    on conflict(validation_session_id,metric_code) do update set
      metric_value=excluded.metric_value,sample_size=excluded.sample_size,
      computed_by=excluded.computed_by,computed_at=excluded.computed_at
    returning *
  )
  select coalesce(jsonb_agg(to_jsonb(upserted) order by metric_code),'[]'::jsonb)
  into v_payload from upserted;
  return v_payload;
end
$$;

create or replace function public.get_validation_workspace(p_validation_session_id uuid)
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
  select mission_id into v_mission from public.validation_sessions
    where validation_session_id=p_validation_session_id;
  perform public.assert_researcher_validation_access(v_mission,'validation_sessions.read');
  select jsonb_build_object(
    'context',jsonb_build_object(
      'validation_session_id',vs.validation_session_id,'session_name',vs.session_name,
      'status',vs.status,'validation_method',vs.validation_method,'validation_date',vs.validation_date,
      'assigned_to',vs.assigned_to,'assigned_name',coalesce(u.display_name,u.email),'notes',vs.notes,
      'site_id',s.site_id,'site_code',s.site_code,'site_name',s.name,
      'mission_id',m.mission_id,'mission_code',m.mission_code,'mission_title',m.title,
      'flight_session_id',vs.flight_session_id,'flight_code',f.sortie_code,
      'plot_id',vs.plot_id,'plot_code',p.plot_code
    ),
    'observations',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'tree_observation_id',t.tree_observation_id,'tree_code',t.tree_code,
        'detection_confidence',t.detection_confidence,'validation_status',t.validation_status,
        'longitude',st_x(t.tree_location),'latitude',st_y(t.tree_location),
        'location',st_asgeojson(t.tree_location)::jsonb,
        'crown_geometry',case when t.crown_polygon is null then null else st_asgeojson(t.crown_polygon)::jsonb end,
        'bounding_box',t.bounding_box,
        'species_id',sp.species_id,'species',sp.scientific_name,
        'species_confidence',sr.confidence_score,
        'height_m',he.height_m,'height_confidence',he.confidence_score,
        'estimated_age_years',ae.estimated_age_years,'age_confidence',ae.confidence_score,
        'source_file_name',media.file_name,'source_storage_path',media.storage_path,
        'match_state',(select x.decision from public.validation_matches x
          where x.validation_session_id=vs.validation_session_id and x.tree_observation_id=t.tree_observation_id
          order by x.matched_at desc limit 1)
      ) order by t.tree_code),'[]'::jsonb)
      from public.tree_observations t
      left join lateral(select x.* from public.species_classification_results x
        where x.tree_observation_id=t.tree_observation_id order by x.is_final desc,x.rank_no,x.created_at desc limit 1) sr on true
      left join public.mangrove_species sp on sp.species_id=sr.predicted_species_id
      left join lateral(select x.* from public.canopy_height_estimations x
        where x.tree_observation_id=t.tree_observation_id order by x.is_final desc,x.created_at desc limit 1) he on true
      left join lateral(select x.* from public.age_estimations x
        where x.tree_observation_id=t.tree_observation_id order by x.is_final desc,x.created_at desc limit 1) ae on true
      left join public.media_assets media on media.media_id=t.source_media_id
      where t.mission_id=vs.mission_id
        and (vs.flight_session_id is null or t.flight_session_id=vs.flight_session_id)
    ),
    'ground_truth_records',(
      select coalesce(jsonb_agg(to_jsonb(gt) || jsonb_build_object(
        'longitude',st_x(gt.ground_location),'latitude',st_y(gt.ground_location),
        'location',st_asgeojson(gt.ground_location)::jsonb,
        'species',sp.scientific_name,'common_name',sp.common_name,
        'corrected_geometry_geojson',case when gt.corrected_geometry is null then null else st_asgeojson(gt.corrected_geometry)::jsonb end
      ) order by gt.recorded_at desc),'[]'::jsonb)
      from public.ground_truth_tree_records gt
      left join public.mangrove_species sp using(species_id)
      where gt.validation_session_id=vs.validation_session_id
    ),
    'matches',(
      select coalesce(jsonb_agg(to_jsonb(mt) || jsonb_build_object(
        'field_code',gt.field_code,'tree_code',t.tree_code,
        'accepted_species',asp.scientific_name,
        'corrected_geometry_geojson',case when mt.corrected_geometry is null then null else st_asgeojson(mt.corrected_geometry)::jsonb end
      ) order by mt.matched_at desc),'[]'::jsonb)
      from public.validation_matches mt
      left join public.ground_truth_tree_records gt using(ground_truth_id)
      left join public.tree_observations t using(tree_observation_id)
      left join public.mangrove_species asp on asp.species_id=mt.accepted_species_id
      where mt.validation_session_id=vs.validation_session_id
    ),
    'metrics',(
      select coalesce(jsonb_agg(to_jsonb(am) order by am.metric_code),'[]'::jsonb)
      from public.accuracy_metrics am where am.validation_session_id=vs.validation_session_id
    ),
    'layers',jsonb_build_object(
      'site_boundary',jsonb_build_object('type','FeatureCollection','features',(
        select coalesce(jsonb_agg(jsonb_build_object('type','Feature',
          'geometry',st_asgeojson(sb.boundary_geom)::jsonb,
          'properties',jsonb_build_object('kind','boundary','name',sb.name))),'[]'::jsonb)
        from public.site_boundaries sb where sb.site_id=vs.site_id
      )),
      'plot',jsonb_build_object('type','FeatureCollection','features',(
        select coalesce(jsonb_agg(jsonb_build_object('type','Feature',
          'geometry',st_asgeojson(mp.plot_geom)::jsonb,
          'properties',jsonb_build_object('kind','plot','plot_code',mp.plot_code))),'[]'::jsonb)
        from public.monitoring_plots mp where mp.plot_id=vs.plot_id
      )),
      'ai_observations',jsonb_build_object('type','FeatureCollection','features',(
        select coalesce(jsonb_agg(jsonb_build_object('type','Feature',
          'geometry',st_asgeojson(t.tree_location)::jsonb,
          'properties',jsonb_build_object('kind','tree','tree_observation_id',t.tree_observation_id,
            'tree_code',t.tree_code,'confidence',t.detection_confidence,
            'decision',(select x.decision from public.validation_matches x
              where x.validation_session_id=vs.validation_session_id and x.tree_observation_id=t.tree_observation_id
              order by x.matched_at desc limit 1)))),'[]'::jsonb)
        from public.tree_observations t where t.mission_id=vs.mission_id
          and (vs.flight_session_id is null or t.flight_session_id=vs.flight_session_id)
      )),
      'ground_truth',jsonb_build_object('type','FeatureCollection','features',(
        select coalesce(jsonb_agg(jsonb_build_object('type','Feature',
          'geometry',st_asgeojson(gt.ground_location)::jsonb,
          'properties',jsonb_build_object('kind','ground_truth','ground_truth_id',gt.ground_truth_id,
            'field_code',gt.field_code,'species',sp.scientific_name,
            'decision',(select x.decision from public.validation_matches x
              where x.validation_session_id=vs.validation_session_id and x.ground_truth_id=gt.ground_truth_id
              order by x.matched_at desc limit 1)))),'[]'::jsonb)
        from public.ground_truth_tree_records gt
        left join public.mangrove_species sp using(species_id)
        where gt.validation_session_id=vs.validation_session_id
      )),
      'match_lines',jsonb_build_object('type','FeatureCollection','features',(
        select coalesce(jsonb_agg(jsonb_build_object('type','Feature',
          'geometry',st_asgeojson(st_makeline(gt.ground_location,t.tree_location))::jsonb,
          'properties',jsonb_build_object('kind','validation','validation_match_id',mt.validation_match_id,
            'decision',mt.decision,'distance_error_m',mt.distance_error_m))),'[]'::jsonb)
        from public.validation_matches mt
        join public.ground_truth_tree_records gt using(ground_truth_id)
        join public.tree_observations t using(tree_observation_id)
        where mt.validation_session_id=vs.validation_session_id
      )),
      'false_positives',jsonb_build_object('type','FeatureCollection','features',(
        select coalesce(jsonb_agg(jsonb_build_object('type','Feature',
          'geometry',st_asgeojson(t.tree_location)::jsonb,
          'properties',jsonb_build_object('kind','false_positive','validation_match_id',mt.validation_match_id,
            'tree_code',t.tree_code))),'[]'::jsonb)
        from public.validation_matches mt join public.tree_observations t using(tree_observation_id)
        where mt.validation_session_id=vs.validation_session_id and mt.decision='false_positive'
      )),
      'false_negatives',jsonb_build_object('type','FeatureCollection','features',(
        select coalesce(jsonb_agg(jsonb_build_object('type','Feature',
          'geometry',st_asgeojson(gt.ground_location)::jsonb,
          'properties',jsonb_build_object('kind','false_negative','validation_match_id',mt.validation_match_id,
            'field_code',gt.field_code))),'[]'::jsonb)
        from public.validation_matches mt join public.ground_truth_tree_records gt using(ground_truth_id)
        where mt.validation_session_id=vs.validation_session_id and mt.decision='false_negative'
      )),
      'corrections',jsonb_build_object('type','FeatureCollection','features',(
        select coalesce(jsonb_agg(jsonb_build_object('type','Feature',
          'geometry',coalesce(st_asgeojson(mt.corrected_geometry)::jsonb,st_asgeojson(gt.ground_location)::jsonb),
          'properties',jsonb_build_object('kind','correction','validation_match_id',mt.validation_match_id,
            'tree_code',t.tree_code,'field_code',gt.field_code))),'[]'::jsonb)
        from public.validation_matches mt
        left join public.ground_truth_tree_records gt using(ground_truth_id)
        left join public.tree_observations t using(tree_observation_id)
        where mt.validation_session_id=vs.validation_session_id and mt.decision='corrected'
      ))
    )
  ) into v_payload
  from public.validation_sessions vs
  join public.survey_missions m using(mission_id)
  join public.survey_sites s on s.site_id=m.site_id
  left join public.flight_sessions f using(flight_session_id)
  left join public.monitoring_plots p using(plot_id)
  left join public.users u on u.user_id=vs.assigned_to
  where vs.validation_session_id=p_validation_session_id;
  return v_payload;
end
$$;

revoke all on function public.assert_researcher_validation_access(uuid,text) from public,anon;
revoke all on function public.get_researcher_validation_scopes() from public,anon;
revoke all on function public.get_confidence_review_queue(uuid,uuid,text,text,text,integer,integer) from public,anon;
revoke all on function public.upsert_confidence_review_flag(jsonb) from public,anon;
revoke all on function public.create_researcher_validation_session(jsonb) from public,anon;
revoke all on function public.create_researcher_ground_truth_record(jsonb) from public,anon;
revoke all on function public.save_researcher_validation_decision(jsonb) from public,anon;
revoke all on function public.compute_validation_match_errors(uuid) from public,anon;
revoke all on function public.recompute_validation_accuracy(uuid) from public,anon;
revoke all on function public.get_validation_workspace(uuid) from public,anon;

grant execute on function public.get_researcher_validation_scopes() to authenticated;
grant execute on function public.get_confidence_review_queue(uuid,uuid,text,text,text,integer,integer) to authenticated;
grant execute on function public.upsert_confidence_review_flag(jsonb) to authenticated;
grant execute on function public.create_researcher_validation_session(jsonb) to authenticated;
grant execute on function public.create_researcher_ground_truth_record(jsonb) to authenticated;
grant execute on function public.save_researcher_validation_decision(jsonb) to authenticated;
grant execute on function public.compute_validation_match_errors(uuid) to authenticated;
grant execute on function public.recompute_validation_accuracy(uuid) to authenticated;
grant execute on function public.get_validation_workspace(uuid) to authenticated;
