-- migration: 20260328120000_email_idempotency_columns.sql
-- Tilføjer idempotens-kolonner til service_requests til de nye mail-functions.

ALTER TABLE service_requests
  ADD COLUMN IF NOT EXISTS bid_accepted_email_sent_at  timestamptz,
  ADD COLUMN IF NOT EXISTS cancellation_email_sent_at  timestamptz;
