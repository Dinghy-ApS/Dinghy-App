-- Migration: Add flow_step column to service_requests
-- Tracks the granular progress of an accepted job through its lifecycle

ALTER TABLE service_requests
  ADD COLUMN IF NOT EXISTS flow_step TEXT
  CHECK (flow_step IN (
    'awaiting_time',
    'time_confirmed',
    'mechanic_en_route',
    'mechanic_arrived',
    'awaiting_dropoff',
    'boat_received',
    'in_progress',
    'awaiting_payment',
    'completed'
  ));

-- Seed existing assigned jobs (not yet started) -> awaiting_time
UPDATE service_requests
SET flow_step = 'awaiting_time'
WHERE flow_step IS NULL
  AND status IN ('assigned', 'tildelt', 'accepted', 'booked');

-- Seed existing in-progress jobs -> in_progress
UPDATE service_requests
SET flow_step = 'in_progress'
WHERE flow_step IS NULL
  AND status IN ('in_progress', 'in-progress', 'i_gang', 'i-gang', 'igang');
