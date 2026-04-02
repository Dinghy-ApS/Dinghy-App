-- Durable log of every Stripe webhook event received.
-- Serves dual purpose:
--   1. Idempotency: unique index on stripe_event_id prevents double-processing
--   2. Audit trail: inspect payload/status for any event Stripe ever sent us
create table if not exists public.webhook_logs (
  id              uuid        primary key default gen_random_uuid(),
  stripe_event_id text        not null,
  event_type      text        not null,
  payload         jsonb       not null default '{}',
  -- processed | skipped | error
  status          text        not null default 'processed',
  error_message   text,
  processed_at    timestamptz not null default now()
);

-- Primary idempotency constraint
create unique index if not exists webhook_logs_stripe_event_id_idx
  on public.webhook_logs (stripe_event_id);

-- Useful for filtering by event type in admin queries
create index if not exists webhook_logs_event_type_idx
  on public.webhook_logs (event_type);

-- Useful for time-range queries / housekeeping
create index if not exists webhook_logs_processed_at_idx
  on public.webhook_logs (processed_at desc);

alter table public.webhook_logs enable row level security;

-- Only the service_role (Edge Functions) may read or write this table.
-- No direct client access.
create policy "service_role_only" on public.webhook_logs
  using (false)
  with check (false);

-- ── Dispute flags on service_requests ────────────────────────────────────────
-- Set when Stripe fires charge.dispute.created.
-- Flags the job for manual admin review without blocking the normal status flow.
alter table if exists public.service_requests
  add column if not exists dispute_flagged_at  timestamptz,
  add column if not exists dispute_stripe_id   text;
