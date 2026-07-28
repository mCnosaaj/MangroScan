-- Representative development references; not a complete Si-it ecological inventory.
insert into public.mangrove_species(species_id,scientific_name,common_name,local_name,description,typical_growth_rate) values
('10000000-0000-4000-8000-000000000001','Avicennia marina','Grey mangrove','Api-api','Representative development reference.',0.48),
('10000000-0000-4000-8000-000000000002','Rhizophora apiculata','Tall-stilt mangrove','Bakhaw lalaki','Representative development reference.',0.62),
('10000000-0000-4000-8000-000000000003','Sonneratia alba','Mangrove apple','Pagatpat','Representative development reference.',0.71),
('10000000-0000-4000-8000-000000000004','Rhizophora mucronata','Loop-root mangrove','Bakhaw babae','Representative development reference.',null),
('10000000-0000-4000-8000-000000000005','Rhizophora stylosa','Spotted mangrove',null,'Representative development reference.',null),
('10000000-0000-4000-8000-000000000006','Avicennia alba','White mangrove',null,'Representative development reference.',null),
('10000000-0000-4000-8000-000000000007','Avicennia officinalis','Indian mangrove',null,'Representative development reference.',null),
('10000000-0000-4000-8000-000000000008','Aegiceras corniculatum','River mangrove',null,'Representative development reference.',null),
('10000000-0000-4000-8000-000000000009','Camptostemon philippinensis','Philippine camptostemon',null,'Representative development reference.',null)
on conflict(scientific_name) do update set common_name=excluded.common_name,local_name=excluded.local_name,description=excluded.description;
