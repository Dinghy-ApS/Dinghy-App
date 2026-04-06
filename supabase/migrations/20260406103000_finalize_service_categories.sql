begin;

alter table public.service_categories
  add column if not exists parent_key text,
  add column if not exists level integer,
  add column if not exists is_active boolean not null default true,
  add column if not exists allow_free_text boolean not null default false,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'service_categories_parent_key_fkey'
      and conrelid = 'public.service_categories'::regclass
  ) then
    alter table public.service_categories
      add constraint service_categories_parent_key_fkey
      foreign key (parent_key)
      references public.service_categories(key)
      on delete cascade;
  end if;
end $$;

update public.service_categories
set
  parent_key = case
    when position('.' in key) > 0 then split_part(key, '.', 1)
    else null
  end,
  level = case
    when position('.' in key) > 0 then 1
    else 0
  end,
  is_active = coalesce(is_active, true),
  allow_free_text = case when key = 'misc.custom' then true else coalesce(allow_free_text, false) end,
  created_at = coalesce(created_at, now()),
  updated_at = coalesce(updated_at, now())
where true;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'service_categories_level_parent_consistency_chk'
      and conrelid = 'public.service_categories'::regclass
  ) then
    alter table public.service_categories
      add constraint service_categories_level_parent_consistency_chk
      check (
        (level = 0 and parent_key is null and position('.' in key) = 0)
        or
        (level = 1 and parent_key is not null and split_part(key, '.', 1) = parent_key and position('.' in key) > 0)
      );
  end if;
end $$;

create index if not exists service_categories_parent_key_idx
  on public.service_categories(parent_key);

create index if not exists service_categories_sort_active_idx
  on public.service_categories(is_active, level, sort_order, key);

create or replace function public.touch_service_categories_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_touch_service_categories_updated_at on public.service_categories;

create trigger trg_touch_service_categories_updated_at
before update on public.service_categories
for each row
execute function public.touch_service_categories_updated_at();

alter table public.service_requests
  add column if not exists category_root text;

create index if not exists service_requests_category_key_idx
  on public.service_requests(category_key);

create index if not exists service_requests_category_root_idx
  on public.service_requests(category_root);

create index if not exists service_entries_category_key_idx
  on public.service_entries(category_key);

create index if not exists service_entries_category_root_idx
  on public.service_entries(category_root);

create or replace function public.derive_service_category_root()
returns trigger
language plpgsql
as $$
begin
  new.category_key = nullif(btrim(new.category_key), '');

  if new.category_key is not null then
    new.category_root = split_part(new.category_key, '.', 1);

    if new.service_type is null or btrim(new.service_type) = '' then
      new.service_type = new.category_key;
    end if;
  else
    new.category_root = null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_service_requests_derive_category_root on public.service_requests;
create trigger trg_service_requests_derive_category_root
before insert or update of category_key on public.service_requests
for each row
execute function public.derive_service_category_root();

drop trigger if exists trg_service_entries_derive_category_root on public.service_entries;
create trigger trg_service_entries_derive_category_root
before insert or update of category_key on public.service_entries
for each row
execute function public.derive_service_category_root();

update public.service_requests
set category_root = split_part(category_key, '.', 1)
where category_key is not null
  and category_key <> ''
  and category_root is distinct from split_part(category_key, '.', 1);

update public.service_entries
set category_root = split_part(category_key, '.', 1)
where category_key is not null
  and category_key <> ''
  and category_root is distinct from split_part(category_key, '.', 1);

commit;
