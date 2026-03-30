create or replace function public.get_provider_public_summaries(p_profile_ids uuid[])
returns table (
  profile_id uuid,
  company_name text,
  full_name text,
  avatar_path text,
  avg_rating numeric,
  rating_count integer
)
language sql
security definer
set search_path to 'public'
as $function$
  select
    p.profile_id,
    p.company_name,
    pr.full_name,
    p.avatar_path,
    case
      when coalesce(p.rating_count, 0) > 0
        then round((p.rating_sum::numeric / nullif(p.rating_count, 0))::numeric, 1)
      when p.rating is not null
        then round(p.rating::numeric, 1)
      else 0::numeric
    end as avg_rating,
    coalesce(p.rating_count, 0) as rating_count
  from public.providers p
  left join public.profiles pr on pr.id = p.profile_id
  where p.profile_id = any(p_profile_ids);
$function$;

revoke all on function public.get_provider_public_summaries(uuid[]) from public;
grant execute on function public.get_provider_public_summaries(uuid[]) to authenticated;
