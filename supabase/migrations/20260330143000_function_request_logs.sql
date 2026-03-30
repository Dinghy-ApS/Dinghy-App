create table if not exists public.function_request_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  function_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists function_request_logs_user_function_created_idx
  on public.function_request_logs (user_id, function_name, created_at desc);

alter table public.function_request_logs enable row level security;

drop policy if exists "service_role_only" on public.function_request_logs;

create policy "service_role_only"
on public.function_request_logs
using (false)
with check (false);
