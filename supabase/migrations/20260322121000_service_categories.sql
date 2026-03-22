-- 20260322121000_service_categories.sql
-- Create service_categories lookup table + seed data
-- Add category_key FK column to service_requests and service_entries

CREATE TABLE IF NOT EXISTS service_categories (
  id         uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
  key        text    UNIQUE NOT NULL,
  label_da   text    NOT NULL,
  label_en   text    NOT NULL,
  icon       text,
  sort_order integer DEFAULT 0
);

INSERT INTO service_categories (key, label_da, label_en, icon, sort_order) VALUES
  ('engine_service',         'Motorservice',           'Engine Service',           'build-outline',         1),
  ('hull_antifouling',       'Skrog & bundmaling',     'Hull & Antifouling',       'boat-outline',          2),
  ('rigging_sails',          'Rig & sejl',             'Rigging & Sails',          'flag-outline',          3),
  ('electrical_electronics', 'Elektrisk & elektronik', 'Electrical & Electronics', 'flash-outline',         4),
  ('winterization',          'Vinterklargøring',       'Winterization',            'snow-outline',          5),
  ('plumbing_cooling',       'VVS & køling',           'Plumbing & Cooling',       'water-outline',         6),
  ('steering_rudder',        'Styretøj & ror',         'Steering & Rudder',        'navigate-outline',      7),
  ('safety_equipment',       'Sikkerhedsudstyr',       'Safety Equipment',         'shield-outline',        8),
  ('painting_cosmetic',      'Maling & kosmetik',      'Painting & Cosmetic',      'color-palette-outline', 9),
  ('trailer_transport',      'Trailer & transport',    'Trailer & Transport',      'car-outline',           10),
  ('other',                  'Andet',                  'Other',                    'ellipsis-horizontal',   11)
ON CONFLICT (key) DO NOTHING;

-- Add category_key FK to service_requests
ALTER TABLE service_requests
  ADD COLUMN IF NOT EXISTS category_key text REFERENCES service_categories(key) ON DELETE SET NULL;

-- Add category_key FK to service_entries
ALTER TABLE service_entries
  ADD COLUMN IF NOT EXISTS category_key text REFERENCES service_categories(key) ON DELETE SET NULL;
