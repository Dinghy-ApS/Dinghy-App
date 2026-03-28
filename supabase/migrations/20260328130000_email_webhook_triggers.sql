-- migration: 20260328130000_email_webhook_triggers.sql
-- Opretter DB-webhook triggers til de tre nye mail-Edge Functions.
-- Samme mønster som den eksisterende SendServiceRequestEmail-trigger.

-- 1. send-new-bid-email  —  bids INSERT
DROP TRIGGER IF EXISTS "SendNewBidEmail" ON "public"."bids";
CREATE TRIGGER "SendNewBidEmail"
  AFTER INSERT ON "public"."bids"
  FOR EACH ROW
  EXECUTE FUNCTION supabase_functions.http_request(
    'https://gigzkjhzqhvxbzazkiht.supabase.co/functions/v1/send-new-bid-email',
    'POST',
    '{"Content-type":"application/json","x-webhook-secret":"sr_webhook_3de411494fd4e8fcd194277e933097f15472b4eacb654db96aa8611e44cdb946"}',
    '{}',
    '5000'
  );

-- 2. send-bid-accepted-email  —  service_requests UPDATE
DROP TRIGGER IF EXISTS "SendBidAcceptedEmail" ON "public"."service_requests";
CREATE TRIGGER "SendBidAcceptedEmail"
  AFTER UPDATE ON "public"."service_requests"
  FOR EACH ROW
  EXECUTE FUNCTION supabase_functions.http_request(
    'https://gigzkjhzqhvxbzazkiht.supabase.co/functions/v1/send-bid-accepted-email',
    'POST',
    '{"Content-type":"application/json","x-webhook-secret":"sr_webhook_3de411494fd4e8fcd194277e933097f15472b4eacb654db96aa8611e44cdb946"}',
    '{}',
    '5000'
  );

-- 3. send-job-cancelled-email  —  service_requests UPDATE
DROP TRIGGER IF EXISTS "SendJobCancelledEmail" ON "public"."service_requests";
CREATE TRIGGER "SendJobCancelledEmail"
  AFTER UPDATE ON "public"."service_requests"
  FOR EACH ROW
  EXECUTE FUNCTION supabase_functions.http_request(
    'https://gigzkjhzqhvxbzazkiht.supabase.co/functions/v1/send-job-cancelled-email',
    'POST',
    '{"Content-type":"application/json","x-webhook-secret":"sr_webhook_3de411494fd4e8fcd194277e933097f15472b4eacb654db96aa8611e44cdb946"}',
    '{}',
    '5000'
  );
