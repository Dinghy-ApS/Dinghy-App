alter table if exists public.providers
  add column if not exists rating numeric(3,1),
  add column if not exists rating_sum integer not null default 0,
  add column if not exists rating_count integer not null default 0,
  add column if not exists review_count integer not null default 0;

create unique index if not exists reviews_service_request_owner_provider_uidx
  on public.reviews (service_request_id, owner_id, provider_id);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'reviews_rating_range_check'
  ) then
    alter table public.reviews
      add constraint reviews_rating_range_check
      check (rating >= 1 and rating <= 5);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'reviews_comment_length_check'
  ) then
    alter table public.reviews
      add constraint reviews_comment_length_check
      check (comment is null or char_length(comment) <= 1000);
  end if;
end
$$;

create or replace function public.sync_provider_review_stats_for(p_provider_id uuid)
returns void
language plpgsql
as $$
begin
  if p_provider_id is null then
    return;
  end if;

  update public.providers p
  set
    rating_sum = coalesce(stats.rating_sum, 0),
    rating_count = coalesce(stats.rating_count, 0),
    review_count = coalesce(stats.rating_count, 0),
    rating = case
      when coalesce(stats.rating_count, 0) > 0
        then round((stats.rating_sum::numeric / nullif(stats.rating_count, 0))::numeric, 1)
      else null
    end
  from (
    select
      r.provider_id,
      coalesce(sum(r.rating), 0)::integer as rating_sum,
      count(*)::integer as rating_count
    from public.reviews r
    where r.provider_id = p_provider_id
    group by r.provider_id
  ) stats
  where p.profile_id = p_provider_id;

  if not found then
    update public.providers
    set
      rating_sum = 0,
      rating_count = 0,
      review_count = 0,
      rating = null
    where profile_id = p_provider_id;
  end if;
end;
$$;

create or replace function public.sync_provider_review_stats_trigger()
returns trigger
language plpgsql
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.sync_provider_review_stats_for(new.provider_id);
  end if;

  if tg_op in ('DELETE', 'UPDATE') then
    perform public.sync_provider_review_stats_for(old.provider_id);
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists reviews_sync_provider_stats on public.reviews;

create trigger reviews_sync_provider_stats
after insert or update or delete on public.reviews
for each row
execute function public.sync_provider_review_stats_trigger();

update public.providers p
set
  rating_sum = coalesce(stats.rating_sum, 0),
  rating_count = coalesce(stats.rating_count, 0),
  review_count = coalesce(stats.rating_count, 0),
  rating = case
    when coalesce(stats.rating_count, 0) > 0
      then round((stats.rating_sum::numeric / nullif(stats.rating_count, 0))::numeric, 1)
    else null
  end
from (
  select
    p2.profile_id,
    coalesce(sum(r.rating), 0)::integer as rating_sum,
    count(r.id)::integer as rating_count
  from public.providers p2
  left join public.reviews r on r.provider_id = p2.profile_id
  group by p2.profile_id
) stats
where p.profile_id = stats.profile_id;
