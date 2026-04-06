-- 1. service_requests that still cannot be safely mapped after backfill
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
select
  sr.id,
  sr.created_at,
  sr.title,
  sr.service_name,
  sr.service_type,
  sr.category_key,
  sr.category_root
from public.service_requests sr
left join public.service_categories sc
  on sc.key = sr.category_key
left join legacy_service_type_map map
  on map.legacy_value = sr.service_type
where sr.category_key is null
  and coalesce(sr.service_type, '') <> ''
  and map.category_key is null
order by sr.created_at desc;

-- 2. service_entries that still cannot be safely mapped after backfill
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
select
  se.id,
  se.created_at,
  se.entry_date,
  se.title,
  se.service_type,
  se.category_key,
  se.category_root
from public.service_entries se
left join public.service_categories sc
  on sc.key = se.category_key
left join legacy_service_type_map map
  on map.legacy_value = se.service_type
where se.category_key is null
  and coalesce(se.service_type, '') <> ''
  and map.category_key is null
order by se.created_at desc;

-- 3. Rows with category_root but no canonical leaf. These need manual review.
select
  'service_requests' as source_table,
  id,
  created_at,
  title,
  service_type,
  category_root
from public.service_requests
where category_key is null
  and category_root is not null

union all

select
  'service_entries' as source_table,
  id,
  created_at,
  title,
  service_type,
  category_root
from public.service_entries
where category_key is null
  and category_root is not null
order by created_at desc;

-- 4. Legacy service_type values still present after backfill, ranked by frequency
select
  service_type,
  count(*) as row_count
from (
  select service_type
  from public.service_requests
  where category_key is null
    and service_type is not null

  union all

  select service_type
  from public.service_entries
  where category_key is null
    and service_type is not null
) unresolved
group by service_type
order by row_count desc, service_type asc;

-- 5. Extract service-book milestone component keys and show unmapped values
with legacy_component_map(raw_key, category_key) as (
  values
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
),
component_values as (
  select
    se.id as entry_id,
    case
      when jsonb_typeof(elem.value) = 'string' then trim(both '"' from elem.value::text)
      else nullif(
        btrim(
          coalesce(
            elem.value->>'key',
            elem.value->>'id',
            elem.value->>'label',
            elem.value->>'name'
          )
        ),
        ''
      )
    end as raw_key
  from public.service_entries se
  cross join lateral jsonb_array_elements(coalesce(se.milestones->'components', '[]'::jsonb)) elem(value)
),
mapped_components as (
  select
    cv.entry_id,
    cv.raw_key,
    coalesce(sc.key, map.category_key) as mapped_key
  from component_values cv
  left join public.service_categories sc
    on sc.key = cv.raw_key
  left join legacy_component_map map
    on map.raw_key = cv.raw_key
)
select
  raw_key,
  count(*) as occurrences
from mapped_components
where mapped_key is null
  and coalesce(raw_key, '') <> ''
group by raw_key
order by occurrences desc, raw_key asc;

-- 6. Collision check for legacy component map definitions
with legacy_component_map(raw_key, category_key) as (
  values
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
select
  raw_key,
  array_agg(category_key order by category_key) as mapped_keys
from legacy_component_map
group by raw_key
having count(distinct category_key) > 1;
