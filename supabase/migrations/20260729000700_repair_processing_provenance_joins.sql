-- tree_observations already reaches its processing job through model_run_id.
-- Remove the temporary direct column so existing canonical result RPCs retain
-- unambiguous USING(processing_job_id) joins.
alter table public.tree_observations drop column if exists processing_job_id;

create or replace function public.get_operational_lifecycle_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
declare v_org uuid:=public.current_user_organization_id(); v_payload jsonb;
begin
  if not public.has_permission('mission_approvals.read')
    or not public.has_permission('flight_approvals.read')
    or not public.has_role('environmental_specialist') then
    raise exception 'unauthorized_transition: Environmental Specialist dashboard access required' using errcode='42501';
  end if;
  select jsonb_build_object(
    'generated_at',now(),
    'metrics',jsonb_build_object(
      'pending_mission_approvals',(select count(*) from public.survey_missions where organization_id=v_org and status='pending_approval'),
      'pending_flight_approvals',(select count(*) from public.flight_sessions f join public.survey_missions m using(mission_id) where m.organization_id=v_org and f.review_status='pending_approval'),
      'approved_upcoming_flights',(select count(*) from public.flight_sessions f join public.survey_missions m using(mission_id) where m.organization_id=v_org and f.review_status='approved' and f.status in('available_for_download','downloaded') and coalesce(f.planned_start,now())>=now()-interval '1 day'),
      'downloadable_flights',(select count(*) from public.flight_sessions f join public.survey_missions m using(mission_id) where m.organization_id=v_org and f.review_status='approved' and f.status='available_for_download'),
      'flights_in_progress',(select count(*) from public.flight_sessions f join public.survey_missions m using(mission_id) where m.organization_id=v_org and f.status='in_progress'),
      'completed_flights',(select count(*) from public.flight_sessions f join public.survey_missions m using(mission_id) where m.organization_id=v_org and f.status='completed'),
      'uploaded_assets',(select count(*) from public.media_assets a join public.flight_sessions f using(flight_session_id) join public.survey_missions m using(mission_id) where m.organization_id=v_org and a.upload_status='uploaded'),
      'assets_ready_for_processing',(select count(*) from public.media_assets a join public.flight_sessions f using(flight_session_id) join public.survey_missions m using(mission_id) where m.organization_id=v_org and a.processing_status='ready_for_processing'),
      'results_awaiting_validation',(select count(*) from public.validation_sessions where organization_id=v_org and validation_state in('pending','in_progress')),
      'recently_validated',(select count(*) from public.validation_sessions where organization_id=v_org and validation_state in('validated','correction_required') and completed_at>=now()-interval '30 days')
    ),
    'mission_approvals',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'entity_type','mission','entity_id',m.mission_id,'code',m.mission_code,
        'title',m.title,'objective',m.objective,'status',m.status,'revision',m.revision,
        'submitted_at',m.submitted_at,'submitter',coalesce(u.display_name,u.email),
        'site_name',s.name,'planned_start',m.planned_start,'planned_end',m.planned_end
      ) order by m.submitted_at),'[]'::jsonb)
      from public.survey_missions m join public.survey_sites s using(site_id)
      left join public.users u on u.user_id=m.submitted_by
      where m.organization_id=v_org and m.status='pending_approval'
    ),
    'flight_approvals',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'entity_type','flight','entity_id',f.flight_session_id,'code',f.sortie_code,
        'title',m.mission_code||' · '||f.sortie_code,'objective',f.objective,
        'status',f.review_status,'revision',f.revision,
        'submitted_at',f.submitted_for_review_at,'submitter',coalesce(submitter.display_name,submitter.email),
        'site_name',s.name,'planned_start',f.planned_start,'planned_end',m.planned_end,
        'pilot',coalesce(pilot.display_name,pilot.email),'drone',coalesce(d.asset_code||' · '||d.name,d.name)
      ) order by f.submitted_for_review_at),'[]'::jsonb)
      from public.flight_sessions f
      join public.survey_missions m using(mission_id)
      join public.survey_sites s using(site_id)
      left join public.users pilot on pilot.user_id=f.pilot_user_id
      left join public.drones d using(drone_id)
      left join lateral(
        select h.submitted_by from public.workflow_approval_history h
        where h.entity_type='flight' and h.entity_id=f.flight_session_id
          and h.event_type='submitted' and h.revision=f.revision
        order by h.created_at desc limit 1
      ) h on true
      left join public.users submitter on submitter.user_id=h.submitted_by
      where m.organization_id=v_org and f.review_status='pending_approval'
    ),
    'validation_queue',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'validation_session_id',v.validation_session_id,'validation_state',v.validation_state,
        'revision',v.revision,'assigned_to',v.assigned_to,
        'mission_id',m.mission_id,'mission_code',m.mission_code,
        'flight_session_id',f.flight_session_id,'flight_code',f.sortie_code,
        'media_id',a.media_id,'file_name',a.file_name,'storage_path',a.storage_path,
        'processing_job_id',j.processing_job_id,'capability',j.capability,
        'tree_count',(select count(*) from public.tree_observations t
          join public.model_runs mr on mr.model_run_id=t.model_run_id
          where mr.processing_job_id=j.processing_job_id),
        'species_summary',j.output_summary->'species_summary',
        'processing_time_ms',j.processing_time_ms,'processed_at',j.completed_at,
        'annotated_output_path',j.annotated_output_path,
        'low_confidence_count',(select count(*) from public.confidence_review_flags c where c.mission_id=m.mission_id and c.flight_session_id=f.flight_session_id and c.status in('open','assigned','in_review','awaiting_field_validation'))
      ) order by v.created_at),'[]'::jsonb)
      from public.validation_sessions v
      join public.survey_missions m using(mission_id)
      left join public.flight_sessions f using(flight_session_id)
      left join public.media_assets a on a.media_id=v.source_media_id
      left join public.processing_jobs j on j.processing_job_id=v.processing_job_id
      where v.organization_id=v_org and v.validation_state in('pending','in_progress')
    ),
    'recent_validations',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'validation_session_id',v.validation_session_id,'session_name',v.session_name,
        'validation_state',v.validation_state,'completed_at',v.completed_at,
        'mission_code',m.mission_code,'flight_code',f.sortie_code,
        'validator',coalesce(u.display_name,u.email)
      ) order by v.completed_at desc),'[]'::jsonb)
      from public.validation_sessions v
      join public.survey_missions m using(mission_id)
      left join public.flight_sessions f using(flight_session_id)
      left join public.users u on u.user_id=v.assigned_to
      where v.organization_id=v_org and v.validation_state in('validated','correction_required')
    )
  ) into v_payload;
  return v_payload;
end
$$;
