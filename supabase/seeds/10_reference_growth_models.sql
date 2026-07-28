insert into public.species_growth_models(growth_model_id,species_id,model_name,formula_type,coefficients,min_height_m,max_height_m,source_reference)
values('11000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Capstone linear reference','linear','{"slope":0.48,"intercept":0}',0,30,'Fictional validation model')
on conflict(species_id,model_name) do nothing;
insert into public.species_growth_models(growth_model_id,species_id,model_name,formula_type,coefficients,min_height_m,max_height_m,source_reference,confidence_notes)
select ('11000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 'Synthetic height-to-age approximation','linear',
 jsonb_build_object('years_per_meter',2.2+(n*.08),'intercept',1.0),0,35,
 'Synthetic development relationship; not a published biological model.',
 'Approximation only; environmental conditions and individual growth vary.'
from generate_series(2,9) n on conflict(species_id,model_name) do update set confidence_notes=excluded.confidence_notes;
