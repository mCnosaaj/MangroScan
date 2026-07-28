-- New-file repair for reference rows added after the original seed was recorded.
insert into public.mangrove_species(species_id,scientific_name,common_name,local_name,description,typical_growth_rate) values
('10000000-0000-4000-8000-000000000004','Rhizophora mucronata','Loop-root mangrove','Bakhaw babae','Representative development reference.',null),
('10000000-0000-4000-8000-000000000005','Rhizophora stylosa','Spotted mangrove',null,'Representative development reference.',null),
('10000000-0000-4000-8000-000000000006','Avicennia alba','White mangrove',null,'Representative development reference.',null),
('10000000-0000-4000-8000-000000000007','Avicennia officinalis','Indian mangrove',null,'Representative development reference.',null),
('10000000-0000-4000-8000-000000000008','Aegiceras corniculatum','River mangrove',null,'Representative development reference.',null),
('10000000-0000-4000-8000-000000000009','Camptostemon philippinensis','Philippine camptostemon',null,'Representative development reference.',null)
on conflict(scientific_name) do update set common_name=excluded.common_name,local_name=excluded.local_name,description=excluded.description;
insert into public.species_growth_models(growth_model_id,species_id,model_name,formula_type,coefficients,min_height_m,max_height_m,source_reference,confidence_notes)
select ('11000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Synthetic height-to-age approximation','linear',
 jsonb_build_object('years_per_meter',2.2+(n*.08),'intercept',1.0),0,35,
 'Synthetic development relationship; not a published biological model.',
 'Approximation only; environmental conditions and individual growth vary.'
from generate_series(2,9)n on conflict(species_id,model_name) do update set confidence_notes=excluded.confidence_notes;
