-- Disambiguate provenance joins after combining candidate and observation rows.
do $$
declare
  v_definition text;
begin
  select pg_get_functiondef(
    'public.get_confidence_review_queue(uuid,uuid,text,text,text,integer,integer)'::regprocedure
  ) into v_definition;
  v_definition:=replace(
    v_definition,
    'left join public.model_runs mr using(model_run_id)',
    'left join public.model_runs mr on mr.model_run_id=c.model_run_id'
  );
  v_definition:=replace(
    v_definition,
    'left join public.ai_model_versions mv using(model_version_id)',
    'left join public.ai_model_versions mv on mv.version_id=mr.model_version_id'
  );
  execute v_definition;
end
$$;
