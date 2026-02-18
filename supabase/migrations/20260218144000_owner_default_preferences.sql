alter table if exists public.owners
  add column if not exists default_location_label text null;

alter table if exists public.owners
  add column if not exists default_location_lat numeric null;

alter table if exists public.owners
  add column if not exists default_location_lng numeric null;

alter table if exists public.owners
  add column if not exists default_transport_mode text not null default 'mechanic_comes';

alter table if exists public.owners
  add column if not exists default_delivery_distance_km integer null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'owners_default_transport_mode_check'
  ) then
    alter table public.owners
      add constraint owners_default_transport_mode_check
      check (default_transport_mode in ('mechanic_comes', 'owner_delivers'));
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'owners_default_delivery_distance_km_check'
  ) then
    alter table public.owners
      add constraint owners_default_delivery_distance_km_check
      check (default_delivery_distance_km is null or default_delivery_distance_km >= 0);
  end if;
end
$$;
