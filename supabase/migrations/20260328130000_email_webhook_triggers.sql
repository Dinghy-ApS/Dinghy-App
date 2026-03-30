-- migration: 20260328130000_email_webhook_triggers.sql
-- Opretter DB-webhook triggers til email-Edge Functions.
--
-- SIKKERHED: Webhook-secreten gemmes IKKE her.
-- Den gemmes i public.app_meta WHERE key = 'db_webhook_secret' og i Supabase Secrets.
--
-- Rotér secret:
--   1. Generer ny:  openssl rand -hex 32
--   2. Gem i DB:    UPDATE public.app_meta SET value = to_jsonb('<ny>'), updated_at = now() WHERE key = 'db_webhook_secret';
--   3. Gem i Secrets: supabase secrets set DB_WEBHOOK_SECRET=<ny> --project-ref gigzkjhzqhvxbzazkiht
--   (Ingen kode eller migrations-filer skal ændres ved rotation)

-- Trigger-funktionerne oprettes i separate migrations:
--   20260328_rotate_webhook_secret_dynamic_triggers
--   20260328_webhook_triggers_read_secret_from_app_meta

-- 1. send-new-bid-email  —  bids INSERT
DROP TRIGGER IF EXISTS "SendNewBidEmail" ON public.bids;
CREATE TRIGGER "SendNewBidEmail"
  AFTER INSERT ON public.bids
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_send_new_bid_email();

-- 2. send-bid-accepted-email  —  service_requests UPDATE
DROP TRIGGER IF EXISTS "SendBidAcceptedEmail" ON public.service_requests;
CREATE TRIGGER "SendBidAcceptedEmail"
  AFTER UPDATE ON public.service_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_send_bid_accepted_email();

-- 3. send-job-cancelled-email  —  service_requests UPDATE
DROP TRIGGER IF EXISTS "SendJobCancelledEmail" ON public.service_requests;
CREATE TRIGGER "SendJobCancelledEmail"
  AFTER UPDATE ON public.service_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_send_job_cancelled_email();
