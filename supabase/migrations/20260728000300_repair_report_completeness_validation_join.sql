-- Repair the already-deployed report-completeness function while keeping the
-- preceding migration correct for clean rebuilds.
do $$
declare
  function_definition text;
begin
  select pg_get_functiondef(
    'public.check_report_completeness(uuid,uuid)'::regprocedure
  ) into function_definition;

  function_definition := replace(
    function_definition,
    'am.validation_session_id = vs.session_id',
    'am.validation_session_id = vs.validation_session_id'
  );

  execute function_definition;
end;
$$;
