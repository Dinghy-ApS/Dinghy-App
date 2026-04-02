alter table if exists public.reviews enable row level security;

create or replace function public.review_insert_allowed(
  p_service_request_id uuid,
  p_owner_id uuid,
  p_provider_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select
    auth.uid() is not null
    and auth.uid() = p_owner_id
    and p_owner_id is not null
    and p_provider_id is not null
    and p_owner_id is distinct from p_provider_id
    and exists (
      select 1
      from public.service_requests sr
      where sr.id = p_service_request_id
        and sr.owner_id = p_owner_id
        and coalesce(sr.accepted_provider_id, sr.provider_id) = p_provider_id
        and (
          sr.status in ('paid', 'reviewed')
          or sr.paid_at is not null
          or nullif(coalesce(sr.payment->>'succeededAt', sr.payment->>'succeeded_at', ''), '') is not null
          or exists (
            select 1
            from public.payments pay
            where pay.service_request_id = sr.id
              and pay.status = 'succeeded'
          )
        )
    )
    and not exists (
      select 1
      from public.reviews r
      where r.service_request_id = p_service_request_id
        and r.owner_id = p_owner_id
        and r.provider_id = p_provider_id
    );
$$;

revoke all on function public.review_insert_allowed(uuid, uuid, uuid) from public;
grant execute on function public.review_insert_allowed(uuid, uuid, uuid) to authenticated;

do $$
declare
  policy_record record;
begin
  for policy_record in
    select pol.policyname
    from pg_policies pol
    where pol.schemaname = 'public'
      and pol.tablename = 'reviews'
  loop
    execute format('drop policy if exists %I on public.reviews', policy_record.policyname);
  end loop;
end
$$;

create policy reviews_read_authenticated
  on public.reviews
  for select
  to authenticated
  using (true);

create policy reviews_insert_own_paid_request
  on public.reviews
  for insert
  to authenticated
  with check (
    public.review_insert_allowed(service_request_id, owner_id, provider_id)
  );
