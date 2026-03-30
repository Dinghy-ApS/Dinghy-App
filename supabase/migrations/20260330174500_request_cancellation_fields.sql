alter table if exists public.service_requests
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid,
  add column if not exists cancellation_actor_role text,
  add column if not exists cancellation_reason text,
  add column if not exists cancellation_stage text,
  add column if not exists cancellation_fee_minor integer not null default 0,
  add column if not exists cancellation_requires_review boolean not null default false,
  add column if not exists cancellation_payment_status text,
  add column if not exists cancellation_penalty_type text,
  add column if not exists cancellation_penalty_minor integer not null default 0,
  add column if not exists cancellation_penalty_status text;

create index if not exists idx_service_requests_cancelled_at
  on public.service_requests (cancelled_at desc)
  where cancelled_at is not null;

create index if not exists idx_service_requests_status_cancelled_at
  on public.service_requests (status, cancelled_at desc);
