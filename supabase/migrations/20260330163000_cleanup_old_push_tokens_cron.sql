create or replace function public.cleanup_old_push_tokens()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer := 0;
begin
  delete from public.push_tokens
  where coalesce(last_seen_at, updated_at, created_at) < now() - interval '90 days';

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.cleanup_old_push_tokens() from public;
grant execute on function public.cleanup_old_push_tokens() to service_role;

do $$
declare
  job_exists boolean := false;
begin
  if exists (
    select 1
    from pg_extension
    where extname = 'pg_cron'
  ) then
    begin
      execute $sql$
        select exists(
          select 1
          from cron.job
          where jobname = 'cleanup-old-push-tokens'
        )
      $sql$
      into job_exists;

      if not job_exists then
        execute $sql$
          select cron.schedule(
            'cleanup-old-push-tokens',
            '17 3 * * *',
            'select public.cleanup_old_push_tokens();'
          )
        $sql$;
      end if;
    exception when others then
      raise notice 'Could not schedule cleanup-old-push-tokens automatically: %', sqlerrm;
    end;
  else
    raise notice 'pg_cron extension is not installed; schedule cleanup-old-push-tokens manually';
  end if;
end
$$;
