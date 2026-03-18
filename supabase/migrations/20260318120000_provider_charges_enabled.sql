-- Add charges_enabled column to providers table
-- Tracks whether a mechanic has completed Stripe Connect onboarding
-- and is allowed to receive payments and accept jobs

ALTER TABLE providers
  ADD COLUMN IF NOT EXISTS charges_enabled boolean NOT NULL DEFAULT false;
