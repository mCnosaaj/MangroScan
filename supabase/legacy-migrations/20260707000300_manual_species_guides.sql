-- LEGACY ONLY. Superseded by the enterprise clean baseline.
-- Research-backed manual identification guides for MangroScan species labels.
-- Run after the annotation workflow tables exist. This is safe to rerun.

begin;

alter table public.species_references
  add column if not exists label_class text,
  add column if not exists class_index integer,
  add column if not exists identifying_marks text[] not null default '{}',
  add column if not exists target_count integer not null default 400;

insert into public.species_references
  (scientific_name, common_name, local_name, label_class, class_index, identifying_marks, target_count, description, active)
values
  (
    'Avicennia marina',
    'Grey mangrove',
    'Bungalon / Api-api / Miapi',
    'Avicennia marina',
    0,
    array[
      'Pencil-like pneumatophores / breathing roots around the trunk, not stilt roots',
      'Opposite, thick leaves: glossy green above and pale, silvery, or greyish underneath',
      'Smooth light-grey to whitish bark that may flake in thin brittle pieces',
      'Small white, cream, or golden-yellow flowers in small clusters',
      'Open grey-green crown; often a pioneer on muddy intertidal flats',
      'Best evidence: root field plus close-up of the pale leaf underside'
    ],
    400,
    'Salt-tolerant pioneer species common on seaward margins.',
    true
  ),
  (
    'Bruguiera gymnorhiza',
    'Large-leafed orange mangrove',
    'Pototan / Busain',
    'Bruguiera gymnorhiza',
    1,
    array[
      'Knee-like or looped breathing roots; short prop roots rather than tall stilt roots',
      'Large glossy elliptic to obovate leaves, often 5-15 cm long',
      'Solitary hanging flowers with pinkish-green to reddish-brown calyx and pale petals that brown with age',
      'Turbinate fruit and straight spindle or cigar-shaped hypocotyl/propagule',
      'Reddish-brown, light-brown, or grey-brown bark',
      'Usually middle or inner mangrove zones, often on less exposed intertidal mud-flats or estuaries'
    ],
    400,
    'Back-mangrove species found in less frequently inundated plots.',
    true
  ),
  (
    'Rhizophora apiculata',
    'Tall-stilt mangrove',
    'Bakhaw lalaki',
    'Rhizophora apiculata',
    2,
    array[
      'Prominent stilt roots and aerial prop roots descending from trunk or branches',
      'Opposite leathery leaves; close-ups should capture the leaf tip and leaf base',
      'Long, pointed, cylindrical propagules / hypocotyls',
      'Dark grey to brown bark on mature trunks',
      'Common on wet muddy or silty tidal mangrove zones and channel edges',
      'Can be confused with other Rhizophora; roots plus propagules are the strongest evidence'
    ],
    400,
    'Dominant stilt-root species in protected tidal channels.',
    true
  ),
  (
    'Sonneratia alba',
    'Mangrove apple',
    'Pagatpat',
    'Sonneratia alba',
    3,
    array[
      'Thick blunt or finger-like pneumatophores, usually stouter than Avicennia pencil roots',
      'Rounded to obovate leaves on a seaward or creek-side crown',
      'White flowers with many stamens, often with pinkish color at the base',
      'Round, flattened, dark-green fruit that may reach about 5 cm long',
      'Cracked to fissured brownish bark that can turn grey below the tidal mark',
      'Common on sheltered sandy seashores, tidal creeks, and seaward mangrove edges'
    ],
    400,
    'Fast-growing seaward species with pneumatophores.',
    true
  )
on conflict (scientific_name) do update set
  common_name = excluded.common_name,
  local_name = excluded.local_name,
  label_class = excluded.label_class,
  class_index = excluded.class_index,
  identifying_marks = excluded.identifying_marks,
  target_count = excluded.target_count,
  description = excluded.description,
  active = excluded.active;

commit;
