-- Keep report-readiness checks aligned with the enterprise AI result columns.
create or replace function public.check_report_completeness(
  p_site_id uuid,
  p_mission_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_has_site_boundary boolean := false;
  v_has_approved_flights boolean := false;
  v_has_processing_jobs boolean := false;
  v_has_trees boolean := false;
  v_has_species boolean := false;
  v_has_height boolean := false;
  v_has_age boolean := false;
  v_has_validations boolean := false;
  v_has_accuracy boolean := false;
  v_open_flags integer := 0;
  v_score numeric := 100;
  v_checks jsonb := '[]'::jsonb;
begin
  if not (
    public.has_permission('reports.read')
    or public.has_permission('reports.generate')
    or public.has_permission('exports.download')
  ) then
    raise exception 'Permission denied' using errcode = '42501';
  end if;

  if p_site_id is not null then
    select exists (
      select 1
      from public.survey_sites s
      join public.site_boundaries b on b.site_id = s.site_id
      where s.site_id = p_site_id
        and s.organization_id = public.current_user_organization_id()
    ) into v_has_site_boundary;
  end if;

  if p_mission_id is not null then
    if not exists (
      select 1
      from public.survey_missions m
      where m.mission_id = p_mission_id
        and m.organization_id = public.current_user_organization_id()
        and (p_site_id is null or m.site_id = p_site_id)
    ) then
      raise exception 'Mission is unavailable' using errcode = '42501';
    end if;

    select exists (
      select 1 from public.flight_sessions
      where mission_id = p_mission_id and status in ('completed','approved')
    ) into v_has_approved_flights;
    select exists (
      select 1 from public.processing_jobs where mission_id = p_mission_id
    ) into v_has_processing_jobs;
    select exists (
      select 1 from public.tree_observations where mission_id = p_mission_id
    ) into v_has_trees;
    select exists (
      select 1
      from public.tree_observations
      where mission_id = p_mission_id
        and coalesce(accepted_species_id, predicted_species_id) is not null
    ) into v_has_species;
    select exists (
      select 1
      from public.tree_observations
      where mission_id = p_mission_id and final_height_m is not null
    ) into v_has_height;
    select exists (
      select 1
      from public.tree_observations
      where mission_id = p_mission_id and final_estimated_age_years is not null
    ) into v_has_age;
    select exists (
      select 1 from public.validation_sessions where mission_id = p_mission_id
    ) into v_has_validations;
    select exists (
      select 1
      from public.accuracy_metrics am
      join public.validation_sessions vs on am.validation_session_id = vs.validation_session_id
      where vs.mission_id = p_mission_id
    ) into v_has_accuracy;
    select count(*)
    from public.confidence_review_flags
    where mission_id = p_mission_id and status = 'open'
    into v_open_flags;
  end if;

  if not v_has_site_boundary then
    v_score := v_score - 15;
    v_checks := v_checks || jsonb_build_object('key', 'site_boundary', 'label', 'Site Boundary', 'passed', false, 'severity', 'warning', 'message', 'Survey site has no defined polygon boundary.');
  else
    v_checks := v_checks || jsonb_build_object('key', 'site_boundary', 'label', 'Site Boundary', 'passed', true, 'severity', 'info', 'message', 'Geospatial survey site boundary polygon exists.');
  end if;

  if not v_has_approved_flights then
    v_score := v_score - 15;
    v_checks := v_checks || jsonb_build_object('key', 'approved_flights', 'label', 'Approved Flights', 'passed', false, 'severity', 'critical', 'message', 'Mission has no completed/approved flight sessions.');
  else
    v_checks := v_checks || jsonb_build_object('key', 'approved_flights', 'label', 'Approved Flights', 'passed', true, 'severity', 'info', 'message', 'Flight session coverage verified.');
  end if;

  if not v_has_trees then
    v_score := v_score - 20;
    v_checks := v_checks || jsonb_build_object('key', 'tree_observations', 'label', 'Tree Detections', 'passed', false, 'severity', 'critical', 'message', 'No detected tree observations linked to mission.');
  else
    v_checks := v_checks || jsonb_build_object('key', 'tree_observations', 'label', 'Tree Detections', 'passed', true, 'severity', 'info', 'message', 'AI tree crown detections present.');
  end if;

  if not v_has_validations then
    v_score := v_score - 15;
    v_checks := v_checks || jsonb_build_object('key', 'ground_truth_validation', 'label', 'Field Validation', 'passed', false, 'severity', 'warning', 'message', 'No ground-truth field validation session conducted for mission.');
  else
    v_checks := v_checks || jsonb_build_object('key', 'ground_truth_validation', 'label', 'Field Validation', 'passed', true, 'severity', 'info', 'message', 'Field validation records linked.');
  end if;

  if v_open_flags > 0 then
    v_score := v_score - (v_open_flags * 5);
    v_checks := v_checks || jsonb_build_object('key', 'open_confidence_flags', 'label', 'Confidence Review', 'passed', false, 'severity', 'warning', 'message', format('%s low-confidence observation flag(s) remain open.', v_open_flags));
  else
    v_checks := v_checks || jsonb_build_object('key', 'open_confidence_flags', 'label', 'Confidence Review', 'passed', true, 'severity', 'info', 'message', 'All low-confidence flags reviewed or resolved.');
  end if;

  if v_score < 0 then v_score := 0; end if;

  return jsonb_build_object(
    'score', v_score,
    'checks', v_checks,
    'has_site_boundary', v_has_site_boundary,
    'has_approved_flights', v_has_approved_flights,
    'has_processing_jobs', v_has_processing_jobs,
    'has_trees', v_has_trees,
    'has_species', v_has_species,
    'has_height', v_has_height,
    'has_age', v_has_age,
    'has_validations', v_has_validations,
    'has_accuracy', v_has_accuracy,
    'open_flags', v_open_flags
  );
end;
$$;

revoke all on function public.check_report_completeness(uuid, uuid) from public;
grant execute on function public.check_report_completeness(uuid, uuid) to authenticated;
