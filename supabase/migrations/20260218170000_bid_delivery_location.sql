alter table public.bids
  add column if not exists delivery_location jsonb;

alter table public.bids
  add column if not exists delivery_location_lat double precision;

alter table public.bids
  add column if not exists delivery_location_lng double precision;

alter table public.bids
  add column if not exists delivery_location_label text;

alter table public.bids
  add column if not exists delivery_distance_km numeric null;

update public.bids
set
  delivery_location_lat = case
    when coalesce(delivery_location ->> 'lat', '') ~ '^-?[0-9]+([.][0-9]+)?$'
      then (delivery_location ->> 'lat')::double precision
    else delivery_location_lat
  end,
  delivery_location_lng = case
    when coalesce(delivery_location ->> 'lng', '') ~ '^-?[0-9]+([.][0-9]+)?$'
      then (delivery_location ->> 'lng')::double precision
    else delivery_location_lng
  end,
  delivery_location_label = coalesce(nullif(delivery_location ->> 'label', ''), delivery_location_label)
where delivery_location is not null
  and (
    delivery_location_lat is null
    or delivery_location_lng is null
    or delivery_location_label is null
  );

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'bids_delivery_distance_km_check'
  ) then
    alter table public.bids
      add constraint bids_delivery_distance_km_check
      check (delivery_distance_km is null or delivery_distance_km >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'bids_delivery_location_coords_check'
  ) then
    alter table public.bids
      add constraint bids_delivery_location_coords_check
      check (
        (delivery_location_lat is null and delivery_location_lng is null)
        or (delivery_location_lat is not null and delivery_location_lng is not null)
      );
  end if;
end $$;
