-- Disambiguate the session and mission site columns in the workspace RPC.
do $$
declare
  v_definition text;
begin
  select pg_get_functiondef('public.get_validation_workspace(uuid)'::regprocedure)
  into v_definition;
  execute replace(
    v_definition,
    'join public.survey_sites s using(site_id)',
    'join public.survey_sites s on s.site_id=m.site_id'
  );
end
$$;
