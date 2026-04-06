begin;

with catalog(key, parent_key, level, label_da, label_en, icon, sort_order, is_active, allow_free_text) as (
  values
    ('engine', null, 0, 'Motor', 'Engine', 'speedometer-outline', 100, true, false),
    ('engine.oil_filter', 'engine', 1, 'Olie- & filterskift', 'Oil & filters', 'speedometer-outline', 110, true, false),
    ('engine.impeller', 'engine', 1, 'Impeller', 'Impeller', 'speedometer-outline', 120, true, false),
    ('engine.cooling', 'engine', 1, 'Køling', 'Cooling', 'speedometer-outline', 130, true, false),
    ('engine.battery', 'engine', 1, 'Batterier & ladning', 'Batteries & charging', 'speedometer-outline', 140, true, false),
    ('engine.fuel_system', 'engine', 1, 'Brændstof & filtre', 'Fuel system & filters', 'speedometer-outline', 150, true, false),
    ('engine.anodes', 'engine', 1, 'Anoder (motor)', 'Engine anodes', 'speedometer-outline', 160, true, false),
    ('engine.service', 'engine', 1, 'Motorservice (generel)', 'General engine service', 'speedometer-outline', 170, true, false),
    ('engine.troubleshoot', 'engine', 1, 'Fejlsøgning & reparation', 'Troubleshooting & repair', 'speedometer-outline', 180, true, false),

    ('hull', null, 0, 'Skrog', 'Hull', 'boat-outline', 200, true, false),
    ('hull.antifoul', 'hull', 1, 'Bundmaling', 'Antifouling', 'boat-outline', 210, true, false),
    ('hull.polish', 'hull', 1, 'Polering & voks', 'Polish & wax', 'boat-outline', 220, true, false),
    ('hull.repair', 'hull', 1, 'Skrogreparation', 'Hull repair', 'boat-outline', 230, true, false),
    ('hull.propeller', 'hull', 1, 'Propel & aksel', 'Propeller & shaft', 'boat-outline', 240, true, false),
    ('hull.anodes', 'hull', 1, 'Anoder (skrog)', 'Hull anodes', 'boat-outline', 250, true, false),

    ('electrical', null, 0, 'El', 'Electrical', 'flash-outline', 300, true, false),
    ('electrical.battery', 'electrical', 1, 'Batterier & opladning', 'Batteries & charging', 'flash-outline', 310, true, false),
    ('electrical.lights', 'electrical', 1, 'Navigation-/lanterner', 'Navigation lights', 'flash-outline', 320, true, false),
    ('electrical.install', 'electrical', 1, 'Elinstallation', 'Electrical installation', 'flash-outline', 330, true, false),
    ('electrical.troubleshoot', 'electrical', 1, 'Fejlsøgning (el)', 'Electrical troubleshooting', 'flash-outline', 340, true, false),

    ('nav', null, 0, 'Elektronik', 'Navigation electronics', 'navigate-outline', 400, true, false),
    ('nav.plotter', 'nav', 1, 'Plotter/ekkolod/autopilot', 'Chartplotter / fishfinder / autopilot', 'navigate-outline', 410, true, false),
    ('nav.nmea', 'nav', 1, 'NMEA/Netværk', 'NMEA / network', 'navigate-outline', 420, true, false),
    ('nav.vhf', 'nav', 1, 'VHF/AIS', 'VHF / AIS', 'navigate-outline', 430, true, false),

    ('rigging', null, 0, 'Rig & sejl', 'Rigging & sails', 'git-branch-outline', 500, true, false),
    ('rigging.service', 'rigging', 1, 'Riggerservice', 'Rigging service', 'git-branch-outline', 510, true, false),
    ('rigging.sails', 'rigging', 1, 'Sejlreparation', 'Sail repair', 'git-branch-outline', 520, true, false),
    ('rigging.mast', 'rigging', 1, 'Mast & vant', 'Mast & stays', 'git-branch-outline', 530, true, false),

    ('plumbing', null, 0, 'Vand & gas', 'Water & gas', 'water-outline', 600, true, false),
    ('plumbing.fresh', 'plumbing', 1, 'Ferskvandssystem', 'Fresh water system', 'water-outline', 610, true, false),
    ('plumbing.waste', 'plumbing', 1, 'Toilet/holding tank', 'Toilet / holding tank', 'water-outline', 620, true, false),
    ('plumbing.bilge', 'plumbing', 1, 'Lænseanlæg', 'Bilge system', 'water-outline', 630, true, false),
    ('plumbing.gas', 'plumbing', 1, 'Gasinstallation', 'Gas installation', 'water-outline', 640, true, false),

    ('winter', null, 0, 'Sæsonklargøring', 'Season prep', 'snow-outline', 700, true, false),
    ('winter.layup', 'winter', 1, 'Klargøring til vinter', 'Winter layup', 'snow-outline', 710, true, false),
    ('winter.commission', 'winter', 1, 'Ibrugtagning forår', 'Spring commissioning', 'snow-outline', 720, true, false),
    ('winter.storage', 'winter', 1, 'Opbevaring', 'Storage', 'snow-outline', 730, true, false),

    ('cleaning', null, 0, 'Rengøring', 'Cleaning', 'sparkles-outline', 800, true, false),
    ('cleaning.interior', 'cleaning', 1, 'Indvendig rengøring', 'Interior cleaning', 'sparkles-outline', 810, true, false),
    ('cleaning.exterior', 'cleaning', 1, 'Udvendig vask', 'Exterior wash', 'sparkles-outline', 820, true, false),
    ('cleaning.polish', 'cleaning', 1, 'Polering (let)', 'Light polish', 'sparkles-outline', 830, true, false),

    ('safety', null, 0, 'Sikkerhed', 'Safety', 'shield-checkmark-outline', 900, true, false),
    ('safety.equipment', 'safety', 1, 'Sikkerhedsudstyr', 'Safety equipment', 'shield-checkmark-outline', 910, true, false),
    ('safety.survey', 'safety', 1, 'Syn & inspektion', 'Survey & inspection', 'shield-checkmark-outline', 920, true, false),
    ('safety.fire', 'safety', 1, 'Brandslukker', 'Fire safety', 'shield-checkmark-outline', 930, true, false),

    ('misc', null, 0, 'Diverse', 'Miscellaneous', 'construct-outline', 1000, true, false),
    ('misc.transport', 'misc', 1, 'Transport & søsætning', 'Transport & launch', 'construct-outline', 1010, true, false),
    ('misc.repair', 'misc', 1, 'Reparationer (andet)', 'General repairs', 'construct-outline', 1020, true, false),
    ('misc.custom', 'misc', 1, 'Andet - beskriv selv', 'Other - describe it', 'add-circle-outline', 1030, true, true)
)
insert into public.service_categories (
  key,
  parent_key,
  level,
  label_da,
  label_en,
  icon,
  sort_order,
  is_active,
  allow_free_text
)
select
  key,
  parent_key,
  level,
  label_da,
  label_en,
  icon,
  sort_order,
  is_active,
  allow_free_text
from catalog
on conflict (key) do update
set
  parent_key = excluded.parent_key,
  level = excluded.level,
  label_da = excluded.label_da,
  label_en = excluded.label_en,
  icon = excluded.icon,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active,
  allow_free_text = excluded.allow_free_text,
  updated_at = now();

with canonical_keys as (
  select key
  from (
    values
      ('engine'),
      ('engine.oil_filter'),
      ('engine.impeller'),
      ('engine.cooling'),
      ('engine.battery'),
      ('engine.fuel_system'),
      ('engine.anodes'),
      ('engine.service'),
      ('engine.troubleshoot'),
      ('hull'),
      ('hull.antifoul'),
      ('hull.polish'),
      ('hull.repair'),
      ('hull.propeller'),
      ('hull.anodes'),
      ('electrical'),
      ('electrical.battery'),
      ('electrical.lights'),
      ('electrical.install'),
      ('electrical.troubleshoot'),
      ('nav'),
      ('nav.plotter'),
      ('nav.nmea'),
      ('nav.vhf'),
      ('rigging'),
      ('rigging.service'),
      ('rigging.sails'),
      ('rigging.mast'),
      ('plumbing'),
      ('plumbing.fresh'),
      ('plumbing.waste'),
      ('plumbing.bilge'),
      ('plumbing.gas'),
      ('winter'),
      ('winter.layup'),
      ('winter.commission'),
      ('winter.storage'),
      ('cleaning'),
      ('cleaning.interior'),
      ('cleaning.exterior'),
      ('cleaning.polish'),
      ('safety'),
      ('safety.equipment'),
      ('safety.survey'),
      ('safety.fire'),
      ('misc'),
      ('misc.transport'),
      ('misc.repair'),
      ('misc.custom')
  ) as x(key)
)
update public.service_categories
set
  is_active = false,
  updated_at = now()
where key not in (select key from canonical_keys)
  and is_active = true;

commit;
