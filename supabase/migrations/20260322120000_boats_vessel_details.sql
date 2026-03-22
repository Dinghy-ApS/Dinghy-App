-- 20260322120000_boats_vessel_details.sql
-- Add vessel-specific detail columns to the boats table
-- These enable smarter AI-powered service suggestions

ALTER TABLE boats
  ADD COLUMN IF NOT EXISTS call_sign     text,
  ADD COLUMN IF NOT EXISTS mmsi          text,
  ADD COLUMN IF NOT EXISTS engine_type   text,
  ADD COLUMN IF NOT EXISTS engine_brand  text,
  ADD COLUMN IF NOT EXISTS engine_year   integer,
  ADD COLUMN IF NOT EXISTS engine_hours  integer,
  ADD COLUMN IF NOT EXISTS hull_material text,
  ADD COLUMN IF NOT EXISTS fuel_type     text;
