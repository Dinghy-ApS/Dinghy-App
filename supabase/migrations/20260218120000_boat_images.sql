-- Boat image support (table + storage bucket/policies)

alter table if exists public.boats
  add column if not exists image_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'boats',
  'boats',
  true,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  begin
    create policy boats_images_public_read
      on storage.objects
      for select
      to public
      using (bucket_id = 'boats');
  exception when duplicate_object then
    null;
  end;

  begin
    create policy boats_images_owner_insert
      on storage.objects
      for insert
      to authenticated
      with check (
        bucket_id = 'boats'
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  exception when duplicate_object then
    null;
  end;

  begin
    create policy boats_images_owner_update
      on storage.objects
      for update
      to authenticated
      using (
        bucket_id = 'boats'
        and (storage.foldername(name))[1] = auth.uid()::text
      )
      with check (
        bucket_id = 'boats'
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  exception when duplicate_object then
    null;
  end;

  begin
    create policy boats_images_owner_delete
      on storage.objects
      for delete
      to authenticated
      using (
        bucket_id = 'boats'
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  exception when duplicate_object then
    null;
  end;
end
$$;
