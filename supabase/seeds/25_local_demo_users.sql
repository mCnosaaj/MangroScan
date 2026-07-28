-- Local-development identities only. Password: MangroScan-Dev-2026!
-- Never apply this seed to a production project.
insert into auth.users (
  instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at
) values
('00000000-0000-0000-0000-000000000000','21000000-0000-4000-8000-000000000001','authenticated','authenticated','seed.admin@example.test',extensions.crypt('MangroScan-Dev-2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"name":"Seed Development Administrator","development_account":true}',now(),now()),
('00000000-0000-0000-0000-000000000000','21000000-0000-4000-8000-000000000002','authenticated','authenticated','seed.researcher@example.test',extensions.crypt('MangroScan-Dev-2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"name":"Seed Development Researcher","development_account":true}',now(),now()),
('00000000-0000-0000-0000-000000000000','21000000-0000-4000-8000-000000000003','authenticated','authenticated','seed.specialist@example.test',extensions.crypt('MangroScan-Dev-2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"name":"Seed Development Environmental Specialist","development_account":true}',now(),now())
on conflict(id) do update set encrypted_password=excluded.encrypted_password, updated_at=now();

insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
select id,id,email,jsonb_build_object('sub',id::text,'email',email),'email',now(),now(),now()
from auth.users where id in (
 '21000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000003'
) on conflict(provider_id,provider) do nothing;

update public.users set organization_id='20000000-0000-4000-8000-000000000001'
where user_id in ('21000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000003');
insert into public.user_roles(user_id,role_id)
select u.user_id,r.role_id from (values
 ('21000000-0000-4000-8000-000000000001'::uuid,'system_administrator'),
 ('21000000-0000-4000-8000-000000000002'::uuid,'researcher'),
 ('21000000-0000-4000-8000-000000000003'::uuid,'environmental_specialist')
) u(user_id,role_code) join public.roles r on r.code=u.role_code
on conflict(user_id) do update set role_id=excluded.role_id;
