-- The planning-options RPC performs an authorization assertion before reading.
-- Mark it volatile so PostgreSQL does not optimize around that security check.
alter function public.get_researcher_mission_planning_options(uuid) volatile;
