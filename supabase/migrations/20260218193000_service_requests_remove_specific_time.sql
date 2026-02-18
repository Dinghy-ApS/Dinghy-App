alter table if exists public.service_requests
  drop column if exists specific_time;

update public.service_requests
set payload = (coalesce(payload, '{}'::jsonb) - 'specific_time' - 'specificTime')
where coalesce(payload, '{}'::jsonb) ? 'specific_time'
   or coalesce(payload, '{}'::jsonb) ? 'specificTime';
