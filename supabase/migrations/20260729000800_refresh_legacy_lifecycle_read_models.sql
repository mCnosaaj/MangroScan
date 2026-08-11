-- Keep legacy read models aligned with the operational lifecycle vocabulary.
-- These functions predate the mission/flight lifecycle migration and otherwise
-- continue to count the old review_status values after the data is migrated.
do $$
declare
  v_function record;
  v_definition text;
begin
  for v_function in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'get_role_dashboard_summary',
        'get_researcher_analysis_payload'
      )
  loop
    v_definition := pg_get_functiondef(v_function.oid);
    v_definition := replace(v_definition, '''approved_for_processing''', '''approved''');
    v_definition := replace(v_definition, '''pending_review''', '''pending_approval''');
    v_definition := replace(v_definition, '''needs_recapture''', '''changes_requested''');
    execute v_definition;
  end loop;
end
$$;
