-- migration: 20260405120000_send_service_request_completed_trigger.sql
--
-- Opretter trigger-funktion + trigger til send-service-request-completed-email.
--
-- Webhook-secreten læses dynamisk fra public.app_meta (key = 'db_webhook_secret')
-- så den aldrig hardcodes her. Rotér via:
--   UPDATE public.app_meta SET value = to_jsonb('<ny>') WHERE key = 'db_webhook_secret';
--   supabase secrets set DB_WEBHOOK_SECRET=<ny> --project-ref gigzkjhzqhvxbzazkiht

-- 1. Helper: læs webhook-secret fra app_meta (oprettes kun hvis den ikke allerede findes)
CREATE OR REPLACE FUNCTION public.get_db_webhook_secret()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT value #>> '{}' FROM public.app_meta WHERE key = 'db_webhook_secret' LIMIT 1;
$$;

-- 2. Trigger-funktion
CREATE OR REPLACE FUNCTION public.trigger_send_service_request_completed_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _secret  text;
  _url     text;
  _payload jsonb;
BEGIN
  -- Kør kun ved transition til 'paid'
  IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status <> 'paid' THEN
    RETURN NEW;
  END IF;

  _secret := public.get_db_webhook_secret();
  IF _secret IS NULL OR _secret = '' THEN
    RAISE WARNING 'trigger_send_service_request_completed_email: db_webhook_secret ikke konfigureret';
    RETURN NEW;
  END IF;

  _url := 'https://gigzkjhzqhvxbzazkiht.supabase.co/functions/v1/send-service-request-completed-email';

  _payload := jsonb_build_object(
    'type',       'UPDATE',
    'table',      'service_requests',
    'schema',     'public',
    'record',     to_jsonb(NEW),
    'old_record', to_jsonb(OLD)
  );

  PERFORM net.http_post(
    url     := _url,
    headers := jsonb_build_object(
      'Content-Type',     'application/json',
      'x-webhook-secret', _secret
    ),
    body    := _payload::text
  );

  RETURN NEW;
END;
$$;

-- 3. Trigger
DROP TRIGGER IF EXISTS "SendServiceRequestCompletedEmail" ON public.service_requests;
CREATE TRIGGER "SendServiceRequestCompletedEmail"
  AFTER UPDATE ON public.service_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_send_service_request_completed_email();
