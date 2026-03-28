-- migration: 20260328170000_bypass_alerts
-- Tabel til logging af bypass-forsøg detekteret i chat

CREATE TABLE IF NOT EXISTS bypass_alerts (
  id                uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  message_id        uuid REFERENCES conversation_messages(id) ON DELETE CASCADE,
  conversation_id   uuid NOT NULL,
  request_id        uuid REFERENCES service_requests(id),
  sender_id         uuid NOT NULL REFERENCES auth.users(id),
  message_content   text NOT NULL,
  matched_keywords  text[] NOT NULL,
  notified_at       timestamptz DEFAULT now(),
  reviewed          boolean DEFAULT false,
  reviewed_at       timestamptz,
  reviewed_by       uuid REFERENCES auth.users(id)
);

-- Index for hurtig lookup
CREATE INDEX IF NOT EXISTS bypass_alerts_sender_idx
  ON bypass_alerts(sender_id);

CREATE INDEX IF NOT EXISTS bypass_alerts_request_idx
  ON bypass_alerts(request_id);

CREATE INDEX IF NOT EXISTS bypass_alerts_reviewed_idx
  ON bypass_alerts(reviewed) WHERE reviewed = false;

-- RLS — kun service role må læse/skrive
ALTER TABLE bypass_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_only"
  ON bypass_alerts
  USING (false)
  WITH CHECK (false);
