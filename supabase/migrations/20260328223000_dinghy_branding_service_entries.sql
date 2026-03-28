-- migration: 20260328223000_dinghy_branding_service_entries.sql
-- Opdaterer legacy HarborHub servicebook-branding til Dinghy.

UPDATE service_entries
SET
  verified_level = CASE
    WHEN verified_level IN ('harborhub_verified', 'harborhub') THEN 'dinghy_verified'
    ELSE verified_level
  END,
  milestones = CASE
    WHEN jsonb_typeof(milestones) = 'object'
      AND COALESCE(milestones->'source'->>'type', '') IN ('harborhub_verified', 'harborhub')
    THEN jsonb_set(milestones, '{source,type}', '"dinghy_verified"', true)
    ELSE milestones
  END
WHERE verified_level IN ('harborhub_verified', 'harborhub')
   OR (
     jsonb_typeof(milestones) = 'object'
     AND COALESCE(milestones->'source'->>'type', '') IN ('harborhub_verified', 'harborhub')
   );
