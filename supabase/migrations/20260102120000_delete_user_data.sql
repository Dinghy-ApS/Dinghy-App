-- supabase/migrations/20260102120000_delete_user_data.sql

-- Helper: findes tabel?
create or replace function public._table_exists(p_table text)
returns boolean
language sql
stable
as $$
  select to_regclass('public.' || p_table) is not null;
$$;

-- Helper: findes kolonne?
create or replace function public._col_exists(p_table text, p_col text)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = p_table
      and column_name = p_col
  );
$$;

-- Main: slet brugerdata (kører i én transaction)
create or replace function public.delete_user_data(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  counts jsonb := '{}'::jsonb;
  n bigint;
  request_ids uuid[] := '{}'::uuid[];
begin
  -- service_requests / requests (tilpas tabelnavn hvis dit er anderledes)
  if public._table_exists('service_requests') then
    -- collect request ids (til evt. storage cleanup senere)
    if public._col_exists('service_requests','owner_id') then
      select coalesce(array_agg(id), '{}'::uuid[]) into request_ids
      from public.service_requests
      where owner_id = p_uid;
    elsif public._col_exists('service_requests','ownerId') then
      select coalesce(array_agg(id), '{}'::uuid[]) into request_ids
      from public.service_requests
      where "ownerId" = p_uid;
    end if;
  end if;

  -- bids
  if public._table_exists('bids') then
    if public._col_exists('bids','mechanic_id') then
      execute 'delete from public.bids where mechanic_id = $1' using p_uid;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object('bids_by_mechanic', n);
    elsif public._col_exists('bids','mechanicId') then
      execute 'delete from public.bids where "mechanicId" = $1' using p_uid;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object('bids_by_mechanic', n);
    end if;

    if public._col_exists('bids','owner_id') then
      execute 'delete from public.bids where owner_id = $1' using p_uid;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object('bids_by_owner', n);
    elsif public._col_exists('bids','ownerId') then
      execute 'delete from public.bids where "ownerId" = $1' using p_uid;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object('bids_by_owner', n);
    end if;
  end if;

  -- boats
  if public._table_exists('boats') then
    if public._col_exists('boats','owner_id') then
      execute 'delete from public.boats where owner_id = $1' using p_uid;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object('boats', n);
    elsif public._col_exists('boats','ownerId') then
      execute 'delete from public.boats where "ownerId" = $1' using p_uid;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object('boats', n);
    end if;
  end if;

  -- service_requests
  if public._table_exists('service_requests') then
    if public._col_exists('service_requests','owner_id') then
      execute 'delete from public.service_requests where owner_id = $1' using p_uid;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object('service_requests', n);
    elsif public._col_exists('service_requests','ownerId') then
      execute 'delete from public.service_requests where "ownerId" = $1' using p_uid;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object('service_requests', n);
    end if;
  end if;

  -- reviews (hvis du har)
  if public._table_exists('reviews') then
    if public._col_exists('reviews','owner_id') then
      execute 'delete from public.reviews where owner_id = $1' using p_uid;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object('reviews_owner', n);
    end if;

    if public._col_exists('reviews','provider_id') then
      execute 'delete from public.reviews where provider_id = $1' using p_uid;
      get diagnostics n = row_count;
      counts := counts || jsonb_build_object('reviews_provider', n);
    end if;
  end if;

  -- profiles/owners/providers/users (tilpas efter din DB)
  if public._table_exists('profiles') and public._col_exists('profiles','id') then
    execute 'delete from public.profiles where id = $1' using p_uid;
    get diagnostics n = row_count;
    counts := counts || jsonb_build_object('profiles', n);
  end if;

  if public._table_exists('owners') and public._col_exists('owners','id') then
    execute 'delete from public.owners where id = $1' using p_uid;
    get diagnostics n = row_count;
    counts := counts || jsonb_build_object('owners', n);
  end if;

  if public._table_exists('providers') and public._col_exists('providers','id') then
    execute 'delete from public.providers where id = $1' using p_uid;
    get diagnostics n = row_count;
    counts := counts || jsonb_build_object('providers', n);
  end if;

  if public._table_exists('users') and public._col_exists('users','id') then
    execute 'delete from public.users where id = $1' using p_uid;
    get diagnostics n = row_count;
    counts := counts || jsonb_build_object('users', n);
  end if;

  return jsonb_build_object(
    'uid', p_uid,
    'counts', counts,
    'request_ids', request_ids
  );
end;
$$;

-- IMPORTANT:
-- Sørg for at kun server-side kalder den. Edge function bruger service role, så det er fint.
revoke all on function public.delete_user_data(uuid) from public;
