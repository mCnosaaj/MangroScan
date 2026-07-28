-- Repair functions from migration 016 on projects where tree_observations and
-- survey_missions both expose site_id before survey_sites is joined.
do $$
declare
  v_function regprocedure;
  v_definition text;
  v_repaired text;
begin
  foreach v_function in array array[
    'public.get_researcher_analysis_payload(text,uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,integer,integer)'::regprocedure,
    'public.get_tree_result_detail(uuid)'::regprocedure
  ] loop
    select pg_get_functiondef(v_function) into v_definition;
    v_repaired:=replace(
      v_definition,
      'join public.survey_sites s using(site_id)',
      'join public.survey_sites s on s.site_id=m.site_id'
    );
    if v_repaired=v_definition then
      v_repaired:=replace(
        v_definition,
        'JOIN public.survey_sites s USING (site_id)',
        'JOIN public.survey_sites s ON s.site_id=m.site_id'
      );
    end if;
    execute v_repaired;
  end loop;
end
$$;
