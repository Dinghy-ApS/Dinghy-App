-- ============================================================
-- Migration: Unified service category catalog
-- Run this in Supabase SQL editor
-- ============================================================

-- 1. Update app_meta with the new unified catalog
-- ============================================================
UPDATE app_meta
SET value = '{
  "source": "v2_unified",
  "catalog": [
    {"id": "engine",    "name": "Motor",             "icon": "speedometer-outline", "children": [
      {"id": "engine.oil_filter",   "name": "Olie- & filterskift"},
      {"id": "engine.impeller",     "name": "Impeller"},
      {"id": "engine.cooling",      "name": "Køling"},
      {"id": "engine.battery",      "name": "Batterier & ladning"},
      {"id": "engine.fuel_system",  "name": "Brændstof & filtre"},
      {"id": "engine.anodes",       "name": "Anoder (motor)"},
      {"id": "engine.service",      "name": "Motorservice (generel)"},
      {"id": "engine.troubleshoot", "name": "Fejlsøgning & reparation"}
    ]},
    {"id": "hull",      "name": "Skrog",             "icon": "boat-outline", "children": [
      {"id": "hull.antifoul",  "name": "Bundmaling"},
      {"id": "hull.polish",    "name": "Polering & voks"},
      {"id": "hull.repair",    "name": "Skrogreparation"},
      {"id": "hull.propeller", "name": "Propel & aksel"},
      {"id": "hull.anodes",    "name": "Anoder (skrog)"}
    ]},
    {"id": "electrical","name": "El",                "icon": "flash-outline", "children": [
      {"id": "electrical.battery",      "name": "Batterier & opladning"},
      {"id": "electrical.lights",       "name": "Navigation-/lanterner"},
      {"id": "electrical.install",      "name": "Elinstallation"},
      {"id": "electrical.troubleshoot", "name": "Fejlsøgning (el)"}
    ]},
    {"id": "nav",       "name": "Elektronik",        "icon": "navigate-outline", "children": [
      {"id": "nav.plotter", "name": "Plotter/ekkolod/autopilot"},
      {"id": "nav.nmea",    "name": "NMEA/Netværk"},
      {"id": "nav.vhf",     "name": "VHF/AIS"}
    ]},
    {"id": "rigging",   "name": "Rig & sejl",        "icon": "git-branch-outline", "children": [
      {"id": "rigging.service", "name": "Riggerservice"},
      {"id": "rigging.sails",   "name": "Sejlreparation"},
      {"id": "rigging.mast",    "name": "Mast & vant"}
    ]},
    {"id": "plumbing",  "name": "Vand & gas",        "icon": "water-outline", "children": [
      {"id": "plumbing.fresh",  "name": "Ferskvandssystem"},
      {"id": "plumbing.waste",  "name": "Toilet/holding tank"},
      {"id": "plumbing.bilge",  "name": "Lænseanlæg"},
      {"id": "plumbing.gas",    "name": "Gasinstallation"}
    ]},
    {"id": "winter",    "name": "Sæsonklargøring",   "icon": "snow-outline", "children": [
      {"id": "winter.layup",      "name": "Klargøring til vinter"},
      {"id": "winter.commission", "name": "Ibrugtagning forår"},
      {"id": "winter.storage",    "name": "Opbevaring"}
    ]},
    {"id": "cleaning",  "name": "Rengøring",         "icon": "sparkles-outline", "children": [
      {"id": "cleaning.interior", "name": "Indvendig rengøring"},
      {"id": "cleaning.exterior", "name": "Udvendig vask"},
      {"id": "cleaning.polish",   "name": "Polering (let)"}
    ]},
    {"id": "safety",    "name": "Sikkerhed",         "icon": "shield-checkmark-outline", "children": [
      {"id": "safety.equipment", "name": "Sikkerhedsudstyr"},
      {"id": "safety.survey",    "name": "Syn & inspektion"},
      {"id": "safety.fire",      "name": "Brandslukker"}
    ]},
    {"id": "misc",      "name": "Diverse",           "icon": "construct-outline", "children": [
      {"id": "misc.transport", "name": "Transport & søsætning"},
      {"id": "misc.repair",    "name": "Reparationer (andet)"},
      {"id": "misc.custom",    "name": "Andet — beskriv selv"}
    ]}
  ]
}'::jsonb
WHERE key = 'service_catalog';


-- 2. Populate service_categories table to match
--    (used as FK target for category_key on service_entries and service_requests)
-- ============================================================
-- Temporarily drop FK constraints, repopulate, then restore
ALTER TABLE service_entries  DROP CONSTRAINT IF EXISTS service_entries_category_key_fkey;
ALTER TABLE service_requests DROP CONSTRAINT IF EXISTS service_requests_category_key_fkey;

TRUNCATE service_categories;

INSERT INTO service_categories (key, label_da, label_en, icon, sort_order) VALUES
  -- engine
  ('engine',              'Motor',                    'Engine',               'speedometer-outline',        10),
  ('engine.oil_filter',   'Olie- & filterskift',      'Oil & filter change',  'speedometer-outline',        11),
  ('engine.impeller',     'Impeller',                 'Impeller',             'speedometer-outline',        12),
  ('engine.cooling',      'Køling',                   'Cooling',              'thermometer-outline',        13),
  ('engine.battery',      'Batterier & ladning',      'Battery & charging',   'battery-charging-outline',   14),
  ('engine.fuel_system',  'Brændstof & filtre',       'Fuel & filters',       'speedometer-outline',        15),
  ('engine.anodes',       'Anoder (motor)',            'Anodes (engine)',      'construct-outline',          16),
  ('engine.service',      'Motorservice (generel)',   'Engine service',       'speedometer-outline',        17),
  ('engine.troubleshoot', 'Fejlsøgning & reparation', 'Troubleshoot & repair','construct-outline',         18),
  -- hull
  ('hull',                'Skrog',                    'Hull',                 'boat-outline',               20),
  ('hull.antifoul',       'Bundmaling',               'Antifouling',          'boat-outline',               21),
  ('hull.polish',         'Polering & voks',          'Polish & wax',         'sparkles-outline',           22),
  ('hull.repair',         'Skrogreparation',          'Hull repair',          'boat-outline',               23),
  ('hull.propeller',      'Propel & aksel',           'Propeller & shaft',    'boat-outline',               24),
  ('hull.anodes',         'Anoder (skrog)',            'Anodes (hull)',        'construct-outline',          25),
  -- electrical
  ('electrical',              'El',                    'Electrical',          'flash-outline',              30),
  ('electrical.battery',      'Batterier & opladning', 'Battery & charging',  'battery-charging-outline',   31),
  ('electrical.lights',       'Navigation-/lanterner', 'Nav lights',          'bulb-outline',               32),
  ('electrical.install',      'Elinstallation',        'Electrical install',  'flash-outline',              33),
  ('electrical.troubleshoot', 'Fejlsøgning (el)',      'Troubleshoot (elec)', 'flash-outline',              34),
  -- nav
  ('nav',            'Elektronik',               'Electronics',          'navigate-outline',           40),
  ('nav.plotter',    'Plotter/ekkolod/autopilot','Plotter/sonar/pilot',  'navigate-outline',           41),
  ('nav.nmea',       'NMEA/Netværk',             'NMEA/Network',         'git-network-outline',        42),
  ('nav.vhf',        'VHF/AIS',                  'VHF/AIS',              'radio-outline',              43),
  -- rigging
  ('rigging',         'Rig & sejl',      'Rigging & sails',   'git-branch-outline',         50),
  ('rigging.service', 'Riggerservice',   'Rigging service',   'git-branch-outline',         51),
  ('rigging.sails',   'Sejlreparation',  'Sail repair',       'git-branch-outline',         52),
  ('rigging.mast',    'Mast & vant',     'Mast & shrouds',    'git-branch-outline',         53),
  -- plumbing
  ('plumbing',        'Vand & gas',      'Water & gas',       'water-outline',              60),
  ('plumbing.fresh',  'Ferskvandssystem','Fresh water system','water-outline',              61),
  ('plumbing.waste',  'Toilet/holding tank','Toilet/holding',  'water-outline',             62),
  ('plumbing.bilge',  'Lænseanlæg',      'Bilge system',      'water-outline',              63),
  ('plumbing.gas',    'Gasinstallation', 'Gas installation',  'flame-outline',              64),
  -- winter
  ('winter',            'Sæsonklargøring',     'Seasonal prep',      'snow-outline',               70),
  ('winter.layup',      'Klargøring til vinter','Winter layup',       'snow-outline',               71),
  ('winter.commission', 'Ibrugtagning forår',  'Spring commission',  'sunny-outline',              72),
  ('winter.storage',    'Opbevaring',          'Storage',            'snow-outline',               73),
  -- cleaning
  ('cleaning',          'Rengøring',           'Cleaning',           'sparkles-outline',           80),
  ('cleaning.interior', 'Indvendig rengøring', 'Interior cleaning',  'sparkles-outline',           81),
  ('cleaning.exterior', 'Udvendig vask',       'Exterior wash',      'sparkles-outline',           82),
  ('cleaning.polish',   'Polering (let)',       'Light polish',       'sparkles-outline',           83),
  -- safety
  ('safety',            'Sikkerhed',           'Safety',             'shield-checkmark-outline',   90),
  ('safety.equipment',  'Sikkerhedsudstyr',    'Safety equipment',   'shield-checkmark-outline',   91),
  ('safety.survey',     'Syn & inspektion',    'Survey & inspection','search-outline',             92),
  ('safety.fire',       'Brandslukker',        'Fire extinguisher',  'flame-outline',              93),
  -- misc
  ('misc',          'Diverse',               'Miscellaneous',     'construct-outline',          100),
  ('misc.transport','Transport & søsætning', 'Transport & launch','car-outline',               101),
  ('misc.repair',   'Reparationer (andet)',  'Other repairs',     'construct-outline',          102),
  ('misc.custom',   'Andet — beskriv selv',  'Other — custom',    'add-circle-outline',         103);


-- 3. Backfill: map old category_root values that already exist
--    No data loss — just ensure category_key is consistent with category_root
-- ============================================================
UPDATE service_entries
SET category_key = category_root
WHERE category_key IS NULL
  AND category_root IS NOT NULL
  AND category_root IN (SELECT key FROM service_categories);

UPDATE service_requests
SET category_key = service_type
WHERE category_key IS NULL
  AND service_type IS NOT NULL
  AND service_type IN (SELECT key FROM service_categories);


-- 4. Re-add FK constraints
-- ============================================================
ALTER TABLE service_entries
  ADD CONSTRAINT service_entries_category_key_fkey
  FOREIGN KEY (category_key) REFERENCES service_categories (key) ON DELETE SET NULL;

ALTER TABLE service_requests
  ADD CONSTRAINT service_requests_category_key_fkey
  FOREIGN KEY (category_key) REFERENCES service_categories (key) ON DELETE SET NULL;
