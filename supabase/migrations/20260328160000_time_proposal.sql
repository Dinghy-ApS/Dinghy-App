-- Migration: Add time-proposal columns to service_requests

ALTER TABLE service_requests
  ADD COLUMN IF NOT EXISTS proposed_time     timestamptz,
  ADD COLUMN IF NOT EXISTS proposed_by       text CHECK (proposed_by IN ('mechanic', 'owner')),
  ADD COLUMN IF NOT EXISTS confirmed_time    timestamptz,
  ADD COLUMN IF NOT EXISTS time_confirmed_at timestamptz;
