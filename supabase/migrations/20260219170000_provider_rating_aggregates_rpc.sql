create or replace function public.get_provider_rating_aggregates(p_provider_ids uuid[])
returns table (
  provider_id uuid,
  avg_rating numeric,
  rating_count integer
)
language sql
security definer
set search_path = public
as $$
  select
    r.provider_id,
    avg(r.rating)::numeric(10,2) as avg_rating,
    count(*)::integer as rating_count
  from public.reviews r
  where r.provider_id = any(coalesce(p_provider_ids, '{}'::uuid[]))
  group by r.provider_id;
$$;

revoke all on function public.get_provider_rating_aggregates(uuid[]) from public;
grant execute on function public.get_provider_rating_aggregates(uuid[]) to authenticated;
