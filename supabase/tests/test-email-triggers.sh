#!/usr/bin/env bash
# supabase/tests/test-email-triggers.sh
#
# Testscript til at verificere alle fire email-webhooks manuelt i staging.
# Kræver: curl + jq + adgang til Supabase Management API
#
# Brug:
#   PAT=sbp_... REF=gigzkjhzqhvxbzazkiht bash test-email-triggers.sh [test]
#   Standardarg: all | bid | accepted | cancelled | payment
#
# VIGTIGT: Sæt TEST_OWNER_EMAIL og TEST_PROVIDER_EMAIL
# til rigtige mailadresser du kan tjekke.
# ─────────────────────────────────────────────────────────────────

set -euo pipefail

PAT="${PAT:-sbp_3810d75d0b8e6a824b34a3c015024d3973b46855}"
REF="${REF:-gigzkjhzqhvxbzazkiht}"
API="https://api.supabase.com/v1/projects/${REF}/database/query"

TEST_OWNER_EMAIL="${TEST_OWNER_EMAIL:-}"
TEST_PROVIDER_EMAIL="${TEST_PROVIDER_EMAIL:-}"
TEST="${1:-all}"

run_sql() {
  local sql="$1"
  curl -s -X POST "${API}" \
    -H "Authorization: Bearer ${PAT}" \
    -H "Content-Type: application/json" \
    -d "{\"query\": $(echo "$sql" | jq -Rs .)}" | jq .
}

echo "╔══════════════════════════════════════════════════════╗"
echo "║        Dinghy — Email Webhook Testscript             ║"
echo "╚══════════════════════════════════════════════════════╝"
echo ""

if [ -z "${TEST_OWNER_EMAIL}" ] || [ -z "${TEST_PROVIDER_EMAIL}" ]; then
  echo "⚠️  Sæt TEST_OWNER_EMAIL og TEST_PROVIDER_EMAIL:"
  echo "   TEST_OWNER_EMAIL=din@mail.dk TEST_PROVIDER_EMAIL=mekaniker@mail.dk bash $0"
  echo ""
  echo "   Fortæsætter uden mail-check (SQL-ændringer sker stadig)..."
  echo ""
fi

# ─── Helpers ─────────────────────────────────────────────────────

echo_step() { echo ""; echo "▶  $1"; echo ""; }
echo_ok()   { echo "   ✅  $1"; }
echo_warn() { echo "   ⚠️  $1"; }

# ─── Setup: Find eller opret test-profiler ───────────────────────

echo_step "Finder test-bruger-IDs..."

OWNER_ID=$(run_sql "SELECT id FROM profiles WHERE role = 'owner' LIMIT 1;" | jq -r '.[0].id // empty')
PROVIDER_ID=$(run_sql "SELECT id FROM profiles WHERE role = 'provider' LIMIT 1;" | jq -r '.[0].id // empty')

if [ -z "${OWNER_ID}" ] || [ -z "${PROVIDER_ID}" ]; then
  echo_warn "Kunne ikke finde test-profiler. Opret en owner og en provider i appen først."
  exit 1
fi

echo_ok "Owner ID: ${OWNER_ID}"
echo_ok "Provider ID: ${PROVIDER_ID}"

# ─── TEST 1: send-new-bid-email ──────────────────────────────────

if [ "${TEST}" = "all" ] || [ "${TEST}" = "bid" ]; then
  echo_step "TEST 1 — send-new-bid-email (nyt bud → bådejer)"
  echo "   Opretter åben service request og inserter et bud..."

  SR_ID=$(run_sql "
    INSERT INTO service_requests (owner_id, title, status, service_name)
    VALUES ('${OWNER_ID}', 'TEST nyt bud $(date +%s)', 'open', 'Motorservice')
    RETURNING id;" | jq -r '.[0].id')

  echo_ok "Service request oprettet: ${SR_ID}"

  BID_RESULT=$(run_sql "
    INSERT INTO bids (service_request_id, provider_id, price, message, status)
    VALUES ('${SR_ID}', '${PROVIDER_ID}', 1500, 'Jeg kan fikse det til aftalt pris.', 'active')
    RETURNING id;")

  BID_ID=$(echo "${BID_RESULT}" | jq -r '.[0].id // "FEJL"')
  echo_ok "Bud insertert: ${BID_ID} — webhook 'SendNewBidEmail' bør nu trigge."
  echo "   📬 Forventet: Mail til bådejer med buddetaljer."

  run_sql "DELETE FROM service_requests WHERE id = '${SR_ID}';" > /dev/null
  echo_ok "Test-data ryddet op."
fi

# ─── TEST 2: send-bid-accepted-email ─────────────────────────────

if [ "${TEST}" = "all" ] || [ "${TEST}" = "accepted" ]; then
  echo_step "TEST 2 — send-bid-accepted-email (bud accepteret → mekaniker)"
  echo "   Opretter service request og sætter accepted_provider_id..."

  SR_ID=$(run_sql "
    INSERT INTO service_requests (owner_id, title, status, service_name)
    VALUES ('${OWNER_ID}', 'TEST bud accepteret $(date +%s)', 'open', 'Sejlreparation')
    RETURNING id;" | jq -r '.[0].id')

  echo_ok "Service request oprettet: ${SR_ID}"

  run_sql "
    UPDATE service_requests
    SET accepted_provider_id = '${PROVIDER_ID}', status = 'assigned'
    WHERE id = '${SR_ID}';" > /dev/null

  echo_ok "accepted_provider_id sat — webhook 'SendBidAcceptedEmail' bør nu trigge."
  echo "   📬 Forventet: Mail til mekaniker med opgavedetaljer."

  # Ryd op (nulstil idempotens-felt + slet)
  run_sql "DELETE FROM service_requests WHERE id = '${SR_ID}';" > /dev/null
  echo_ok "Test-data ryddet op."
fi

# ─── TEST 3: send-job-cancelled-email ────────────────────────────

if [ "${TEST}" = "all" ] || [ "${TEST}" = "cancelled" ]; then
  echo_step "TEST 3 — send-job-cancelled-email (annullering → begge parter)"
  echo "   Opretter tildelt service request og annullerer den..."

  SR_ID=$(run_sql "
    INSERT INTO service_requests (owner_id, title, status, service_name, accepted_provider_id)
    VALUES ('${OWNER_ID}', 'TEST annulleret $(date +%s)', 'assigned', 'Skrogcheck', '${PROVIDER_ID}')
    RETURNING id;" | jq -r '.[0].id')

  echo_ok "Service request oprettet: ${SR_ID}"

  run_sql "
    UPDATE service_requests
    SET status = 'cancelled'
    WHERE id = '${SR_ID}';" > /dev/null

  echo_ok "Status sat til 'cancelled' — webhook 'SendJobCancelledEmail' bør nu trigge."
  echo "   📬 Forventet: Mail til bådejer + mekaniker."

  run_sql "DELETE FROM service_requests WHERE id = '${SR_ID}';" > /dev/null
  echo_ok "Test-data ryddet op."
fi

# ─── TEST 4: send-service-request-completed-email (kvittering) ───

if [ "${TEST}" = "all" ] || [ "${TEST}" = "payment" ]; then
  echo_step "TEST 4 — send-service-request-completed-email (betaling → kvittering til bådejer)"
  echo "   Opretter 'completed' service request og sætter status = 'paid'..."

  SR_ID=$(run_sql "
    INSERT INTO service_requests (
      owner_id, title, status, service_name, accepted_provider_id,
      completed_at, payment
    )
    VALUES (
      '${OWNER_ID}',
      'TEST kvittering $(date +%s)',
      'completed',
      'Motorservice',
      '${PROVIDER_ID}',
      NOW(),
      '{\"grossAmount\": 250000, \"currency\": \"dkk\", \"succeededAt\": \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}'::jsonb
    )
    RETURNING id;" | jq -r '.[0].id')

  echo_ok "Service request oprettet: ${SR_ID}"

  run_sql "
    UPDATE service_requests
    SET status = 'paid', paid_at = NOW()
    WHERE id = '${SR_ID}';" > /dev/null

  echo_ok "Status sat til 'paid' — webhook 'SendServiceRequestEmail' bør nu trigge."
  echo "   📬 Forventet: Kvitteringsmail til bådejer (2.500 kr., mekaniker-navn, dato)."

  run_sql "DELETE FROM service_requests WHERE id = '${SR_ID}';" > /dev/null
  echo_ok "Test-data ryddet op."
fi

# ─── Idempotens-test ─────────────────────────────────────────────

if [ "${TEST}" = "all" ] || [ "${TEST}" = "idempotency" ]; then
  echo_step "IDEMPOTENS-TEST — webhook trigges to gange, mail sendes kun én gang"

  SR_ID=$(run_sql "
    INSERT INTO service_requests (owner_id, title, status)
    VALUES ('${OWNER_ID}', 'TEST idempotens $(date +%s)', 'completed')
    RETURNING id;" | jq -r '.[0].id')

  echo_ok "Service request oprettet: ${SR_ID}"

  # Første UPDATE → trigger → mail sendes
  run_sql "UPDATE service_requests SET status = 'paid', paid_at = NOW() WHERE id = '${SR_ID}';" > /dev/null
  echo_ok "Første paid-UPDATE — mail bør sendes."

  sleep 2

  # Anden UPDATE (f.eks. unrelated felt) → trigger kører igen → men mail bør IKKE sendes
  run_sql "UPDATE service_requests SET updated_at = NOW() WHERE id = '${SR_ID}';" > /dev/null
  echo_ok "Anden UPDATE — completion_email_sent_at er nu sat, mail bør IKKE sendes igen."

  SENT_AT=$(run_sql "SELECT completion_email_sent_at FROM service_requests WHERE id = '${SR_ID}';" | jq -r '.[0].completion_email_sent_at // "null"')
  echo_ok "completion_email_sent_at: ${SENT_AT} (skal ikke være null)"

  run_sql "DELETE FROM service_requests WHERE id = '${SR_ID}';" > /dev/null
  echo_ok "Test-data ryddet op."
fi

echo ""
echo "╔══════════════════════════════════════════════════════╗"
echo "║  Alle tests afviklet. Tjek indbakken for mails.      ║"
echo "╚══════════════════════════════════════════════════════╝"
