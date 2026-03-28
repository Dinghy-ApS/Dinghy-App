-- migration: 20260328140000_transport_mode_4_flows.sql
-- Udvider transport_mode fra 2 værdier til 4 flows:
--   pickup  — Mekanikeren henter båden
--   onsite  — Mekanikeren kommer ud til stedet
--   dropoff — Bådejeren afleverer
--   sailing — Bådejeren sejler

-- ── 1. service_requests: tilføj transport_mode kolonne ─────────────
ALTER TABLE service_requests
  ADD COLUMN IF NOT EXISTS transport_mode
  TEXT CHECK (transport_mode IN ('pickup', 'onsite', 'dropoff', 'sailing'));

-- ── 2. Migrer eksisterende service_requests data ───────────────────
-- owner_delivers_boat = true  → 'dropoff'
-- owner_delivers_boat = false → 'pickup'
UPDATE service_requests
  SET transport_mode = CASE
    WHEN owner_delivers_boat = true THEN 'dropoff'
    ELSE 'pickup'
  END
  WHERE transport_mode IS NULL;

-- ── 3. owners tabel: drop gammel 2-værdi constraint ────────────────
ALTER TABLE owners
  DROP CONSTRAINT IF EXISTS owners_default_transport_mode_check;

-- ── 4. Migrer eksisterende owner defaults FØR ny constraint ────────
UPDATE owners
  SET default_transport_mode = CASE
    WHEN default_transport_mode = 'mechanic_comes' THEN 'pickup'
    WHEN default_transport_mode = 'owner_delivers' THEN 'dropoff'
    ELSE default_transport_mode
  END;

-- ── 5. owners tabel: tilføj ny 4-værdi constraint ──────────────────
ALTER TABLE owners
  ADD CONSTRAINT owners_default_transport_mode_check
  CHECK (default_transport_mode IN ('pickup', 'onsite', 'dropoff', 'sailing'));
