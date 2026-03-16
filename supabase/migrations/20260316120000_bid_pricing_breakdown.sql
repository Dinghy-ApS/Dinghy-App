-- 20260316120000_bid_pricing_breakdown.sql
-- Mekanikere kan nu byde med fast pris ELLER timepris,
-- plus valgfrie tillæg for transport og materialer.
-- "price"-kolonnen forbliver som samlet estimat (til sortering).

ALTER TABLE bids
  ADD COLUMN IF NOT EXISTS price_type      text    NOT NULL DEFAULT 'fixed'
    CONSTRAINT bids_price_type_check CHECK (price_type IN ('fixed', 'hourly')),
  ADD COLUMN IF NOT EXISTS hourly_rate     integer,         -- DKK pr. time (kun ved timepris)
  ADD COLUMN IF NOT EXISTS estimated_hours numeric(8,2),    -- estimeret antal timer (kun ved timepris)
  ADD COLUMN IF NOT EXISTS transport_cost  integer NOT NULL DEFAULT 0,  -- DKK transport-tillæg
  ADD COLUMN IF NOT EXISTS materials_cost  integer NOT NULL DEFAULT 0;  -- DKK materialer-tillæg
