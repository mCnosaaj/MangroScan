-- Retire the earlier broad inference grant. Environmental Specialists retain
-- source/result read access but processing is a Researcher responsibility.
delete from public.role_permissions rp
using public.roles r, public.permissions p
where rp.role_id=r.role_id
  and rp.permission_id=p.permission_id
  and r.code='environmental_specialist'
  and p.code='processing_jobs.create';
