begin;

with valid_leaf_categories as (
  select key
  from public.service_categories
  where is_active = true
    and position('.' in key) > 0
),
legacy_service_type_map(legacy_value, category_key) as (
  values
    ('engine_service', 'engine.service'),
    ('hull_antifouling', 'hull.antifoul'),
    ('safety_equipment', 'safety.equipment'),
    ('trailer_transport', 'misc.transport'),
    ('other', 'misc.custom'),
    ('engine', 'engine.service'),
    ('battery', 'engine.battery'),
    ('bottom_paint', 'hull.antifoul'),
    ('impeller', 'engine.impeller'),
    ('oil', 'engine.oil_filter'),
    ('anodes', 'hull.anodes'),
    ('pump', 'plumbing.bilge'),
    ('electrical', 'electrical.install'),
    ('navigation', 'nav.plotter'),
    ('hull', 'hull.repair'),
    ('propeller', 'hull.propeller'),
    ('rigging', 'rigging.service'),
    ('toilet_plumbing', 'plumbing.waste'),
    ('fuel', 'engine.fuel_system'),
    ('filters', 'engine.fuel_system'),
    ('cooling', 'engine.cooling')
)
update public.service_requests sr
set category_key = sr.service_type
from valid_leaf_categories vlc
where sr.category_key is null
  and sr.service_type = vlc.key;

with legacy_service_type_map(legacy_value, category_key) as (
  values
    ('engine_service', 'engine.service'),
    ('hull_antifouling', 'hull.antifoul'),
    ('safety_equipment', 'safety.equipment'),
    ('trailer_transport', 'misc.transport'),
    ('other', 'misc.custom'),
    ('engine', 'engine.service'),
    ('battery', 'engine.battery'),
    ('bottom_paint', 'hull.antifoul'),
    ('impeller', 'engine.impeller'),
    ('oil', 'engine.oil_filter'),
    ('anodes', 'hull.anodes'),
    ('pump', 'plumbing.bilge'),
    ('electrical', 'electrical.install'),
    ('navigation', 'nav.plotter'),
    ('hull', 'hull.repair'),
    ('propeller', 'hull.propeller'),
    ('rigging', 'rigging.service'),
    ('toilet_plumbing', 'plumbing.waste'),
    ('fuel', 'engine.fuel_system'),
    ('filters', 'engine.fuel_system'),
    ('cooling', 'engine.cooling')
)
update public.service_requests sr
set category_key = map.category_key
from legacy_service_type_map map
where sr.category_key is null
  and sr.service_type = map.legacy_value;

update public.service_requests
set category_root = split_part(category_key, '.', 1)
where category_key is not null
  and category_root is distinct from split_part(category_key, '.', 1);

update public.service_requests
set service_type = category_key
where category_key is not null
  and (service_type is null or btrim(service_type) = '');

with valid_leaf_categories as (
  select key
  from public.service_categories
  where is_active = true
    and position('.' in key) > 0
)
update public.service_entries se
set category_key = se.service_type
from valid_leaf_categories vlc
where se.category_key is null
  and se.service_type = vlc.key;

with legacy_service_type_map(legacy_value, category_key) as (
  values
    ('engine_service', 'engine.service'),
    ('hull_antifouling', 'hull.antifoul'),
    ('safety_equipment', 'safety.equipment'),
    ('trailer_transport', 'misc.transport'),
    ('other', 'misc.custom'),
    ('engine', 'engine.service'),
    ('battery', 'engine.battery'),
    ('bottom_paint', 'hull.antifoul'),
    ('impeller', 'engine.impeller'),
    ('oil', 'engine.oil_filter'),
    ('anodes', 'hull.anodes'),
    ('pump', 'plumbing.bilge'),
    ('electrical', 'electrical.install'),
    ('navigation', 'nav.plotter'),
    ('hull', 'hull.repair'),
    ('propeller', 'hull.propeller'),
    ('rigging', 'rigging.service'),
    ('toilet_plumbing', 'plumbing.waste'),
    ('fuel', 'engine.fuel_system'),
    ('filters', 'engine.fuel_system'),
    ('cooling', 'engine.cooling')
)
update public.service_entries se
set category_key = map.category_key
from legacy_service_type_map map
where se.category_key is null
  and se.service_type = map.legacy_value;

update public.service_entries
set category_root = split_part(category_key, '.', 1)
where category_key is not null
  and category_root is distinct from split_part(category_key, '.', 1);

update public.service_entries
set service_type = category_key
where category_key is not null
  and (service_type is null or btrim(service_type) = '');

commit;
