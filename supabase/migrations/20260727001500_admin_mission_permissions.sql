-- System administrators own mission lifecycle configuration and resource oversight.
with grants(permission_code) as (
  values
    ('missions.read'),
    ('missions.plan'),
    ('mission_team.manage'),
    ('mission_resources.manage'),
    ('flight_sessions.read')
)
insert into public.role_permissions(role_id,permission_id)
select r.role_id,p.permission_id
from grants g
join public.permissions p on p.code=g.permission_code
join public.roles r on r.code='system_administrator'
on conflict do nothing;
