-- Repair the deployed validation RPCs to use the authoritative users.display_name column.
do $$
declare
  v_signature regprocedure;
  v_definition text;
begin
  foreach v_signature in array array[
    'public.get_researcher_validation_scopes()'::regprocedure,
    'public.get_confidence_review_queue(uuid,uuid,text,text,text,integer,integer)'::regprocedure,
    'public.get_validation_workspace(uuid)'::regprocedure
  ] loop
    select pg_get_functiondef(v_signature) into v_definition;
    execute replace(v_definition,'u.full_name','u.display_name');
  end loop;
end
$$;
