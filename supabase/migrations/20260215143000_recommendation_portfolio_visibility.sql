-- Recommendation/portfolio support

alter table if exists public.service_requests
  add column if not exists is_public boolean not null default false;

alter table if exists public.service_requests
  add column if not exists public_summary text;

create index if not exists idx_service_requests_provider_public_completed
  on public.service_requests (provider_id, is_public, updated_at desc);

create index if not exists idx_service_requests_status_public
  on public.service_requests (status, is_public);

-- Optional RLS policies (safe if table has RLS enabled)
do $$
begin
  if exists (
    select 1
    from pg_tables
    where schemaname = 'public'
      and tablename = 'service_requests'
  ) then
    begin
      create policy service_requests_public_portfolio_select
        on public.service_requests
        for select
        to authenticated
        using (
          is_public = true
          and status in ('completed', 'paid', 'reviewed')
        );
    exception when duplicate_object then
      null;
    end;

    begin
      create policy service_requests_provider_update_public_visibility
        on public.service_requests
        for update
        to authenticated
        using (provider_id = auth.uid())
        with check (provider_id = auth.uid());
    exception when duplicate_object then
      null;
    end;
  end if;
end
$$;
