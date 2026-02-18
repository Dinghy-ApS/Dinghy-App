alter table if exists public.service_requests
  add column if not exists owner_delivers_boat boolean not null default false;

alter table if exists public.service_requests
  add column if not exists owner_delivery_distance_km integer null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'service_requests_owner_delivery_distance_km_check'
  ) then
    alter table public.service_requests
      add constraint service_requests_owner_delivery_distance_km_check
      check (owner_delivery_distance_km is null or owner_delivery_distance_km >= 0);
  end if;
end
$$;
