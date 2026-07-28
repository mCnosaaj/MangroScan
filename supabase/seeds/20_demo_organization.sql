insert into public.organizations(organization_id,name,slug) values
('20000000-0000-4000-8000-000000000001','MangroScan Capstone Laboratory','mangroscan-capstone-lab')
on conflict(slug) do nothing;
