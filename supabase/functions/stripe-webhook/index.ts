// supabase/functions/stripe-webhook/index.ts
import { Stripe } from "https://esm.sh/stripe@14.25.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const STRIPE_SECRET_KEY      = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const STRIPE_WEBHOOK_SECRET  = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
const SUPABASE_URL           = Deno.env.get("HARBORHUB_SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY       = Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? "";
const EXPO_PUSH_URL          = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK         = 100;

const stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" });

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, stripe-signature",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
  });
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function formatAmount(amountMinor: unknown, currency: unknown): string {
  const n = Number(amountMinor);
  const c = String(currency || "dkk").toUpperCase();
  if (!Number.isFinite(n) || n <= 0) return "betalingen";
  if (c === "DKK") return `${new Intl.NumberFormat("da-DK").format(Math.round(n / 100))} kr.`;
  return `${(n / 100).toFixed(2)} ${c}`;
}

// ── Push helper (unchanged from original) ────────────────────────────────────
async function sendPushForNotification(
  supabase: ReturnType<typeof createClient>,
  {
    notificationId,
    userId,
    title,
    body,
    data,
  }: {
    notificationId: string;
    userId: string;
    title: string;
    body: string;
    data: Record<string, unknown>;
  }
) {
  const sentAt = new Date().toISOString();

  const { data: tokenRows, error: tokenErr } = await supabase
    .from("push_tokens")
    .select("token")
    .eq("user_id", userId)
    .eq("enabled", true);

  if (tokenErr) {
    await supabase
      .from("notifications")
      .update({ status: "failed", error: tokenErr.message, sent_at: sentAt })
      .eq("id", notificationId);
    return;
  }

  const tokens = (tokenRows || [])
    .map((r: any) => String(r?.token || "").trim())
    .filter((t: string) => t.startsWith("ExponentPushToken"));

  if (!tokens.length) {
    await supabase
      .from("notifications")
      .update({ status: "failed", error: "No push tokens", sent_at: sentAt })
      .eq("id", notificationId);
    return;
  }

  const messages = tokens.map((to) => ({ to, sound: "default", title, body, data }));

  let okCount = 0;
  let failCount = 0;
  const failures: unknown[] = [];

  for (const batch of chunk(messages, EXPO_MAX_CHUNK)) {
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
      },
      body: JSON.stringify(batch),
    });

    const resJson = await res.json().catch(() => ({}));
    const dataArr: any[] = resJson?.data ?? [];

    for (const item of dataArr) {
      if (item?.status === "ok") okCount++;
      else { failCount++; failures.push(item); }
    }
    if (!res.ok) failCount += Math.max(0, batch.length - dataArr.length);
  }

  const statusOut = failCount === 0 ? "sent" : okCount > 0 ? "partial" : "failed";

  await supabase
    .from("notifications")
    .update({
      status: statusOut,
      error: failCount > 0 ? JSON.stringify(failures.slice(0, 5)) : null,
      sent_at: sentAt,
    })
    .eq("id", notificationId);
}

// ── Notification helper ───────────────────────────────────────────────────────
async function insertAndPush(
  supabase: ReturnType<typeof createClient>,
  {
    userId,
    type,
    title,
    body,
    data,
    dedupeKey,
  }: {
    userId: string;
    type: string;
    title: string;
    body: string;
    data: Record<string, unknown>;
    dedupeKey?: string; // e.g. payment_intent_id value — skip insert if already exists
  }
) {
  if (dedupeKey) {
    const { data: existing } = await supabase
      .from("notifications")
      .select("id")
      .eq("user_id", userId)
      .eq("type", type)
      .eq("data->>dedupe_key", dedupeKey)
      .limit(1)
      .maybeSingle();
    if (existing?.id) return;
  }

  const { data: row, error } = await supabase
    .from("notifications")
    .insert({ user_id: userId, type, title, body, data: { ...data, dedupe_key: dedupeKey } })
    .select("id")
    .single();

  if (error || !row?.id) {
    console.warn("[stripe-webhook] notification insert failed:", error?.message);
    return;
  }

  await sendPushForNotification(supabase, {
    notificationId: row.id,
    userId,
    title,
    body,
    data,
  });
}

// ── Main handler ──────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

    if (!STRIPE_SECRET_KEY)     return json({ error: "Missing STRIPE_SECRET_KEY" }, 500);
    if (!STRIPE_WEBHOOK_SECRET) return json({ error: "Missing STRIPE_WEBHOOK_SECRET" }, 500);
    if (!SUPABASE_URL)          return json({ error: "Missing HARBORHUB_SUPABASE_URL" }, 500);
    if (!SERVICE_ROLE_KEY)      return json({ error: "Missing HARBORHUB_SUPABASE_SERVICE_ROLE_KEY" }, 500);

    const signature = req.headers.get("stripe-signature");
    if (!signature) return json({ error: "Missing stripe-signature header" }, 400);

    // Stripe requires the raw body for signature verification
    const rawBody = await req.text();

    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(rawBody, signature, STRIPE_WEBHOOK_SECRET);
    } catch (err: any) {
      return json({ error: `Webhook signature verification failed: ${err?.message || String(err)}` }, 400);
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // ── Global idempotency: log the event, skip if already processed ──────────
    // Uses INSERT ... ON CONFLICT DO NOTHING on the unique stripe_event_id index.
    // If the row already exists the insert is a no-op and we return early.
    const { error: logInsertErr, count } = await supabase
      .from("webhook_logs")
      .insert({
        stripe_event_id: event.id,
        event_type:      event.type,
        payload:         event as unknown as Record<string, unknown>,
        status:          "processed",
      }, { count: "exact" });

    if (logInsertErr) {
      // unique constraint violation → already processed
      if (logInsertErr.code === "23505") {
        return json({ received: true, deduped: true });
      }
      // Any other DB error: log and continue (don't block Stripe's delivery)
      console.warn("[stripe-webhook] webhook_logs insert failed:", logInsertErr.message);
    } else if (count === 0) {
      // Supabase returns count=0 when ON CONFLICT suppresses the insert
      return json({ received: true, deduped: true });
    }

    // ── Route by event type ───────────────────────────────────────────────────

    if (event.type === "account.updated") {
      await handleAccountUpdated(supabase, event);
      return json({ received: true });
    }

    if (event.type === "payment_intent.succeeded") {
      await handlePaymentIntentSucceeded(supabase, event);
      return json({ received: true });
    }

    if (event.type === "payment_intent.payment_failed") {
      await handlePaymentIntentFailed(supabase, event);
      return json({ received: true });
    }

    if (event.type === "charge.dispute.created") {
      await handleDisputeCreated(supabase, event);
      return json({ received: true });
    }

    // Unknown event type — acknowledge without processing (never return 4xx for this)
    return json({ received: true, unhandled: event.type });

  } catch (e: any) {
    console.error("[stripe-webhook] unhandled exception:", e?.message || e);
    return json({ error: String(e?.message || e) }, 500);
  }
});

// ── account.updated ───────────────────────────────────────────────────────────
async function handleAccountUpdated(
  supabase: ReturnType<typeof createClient>,
  event: Stripe.Event,
) {
  const account = event.data.object as Stripe.Account;
  if (!account.id) return;

  const { error } = await supabase
    .from("providers")
    .update({ charges_enabled: account.charges_enabled ?? false })
    .eq("stripe_account_id", account.id);

  if (error) console.warn("[stripe-webhook] account.updated sync failed:", error.message);
}

// ── payment_intent.succeeded ──────────────────────────────────────────────────
async function handlePaymentIntentSucceeded(
  supabase: ReturnType<typeof createClient>,
  event: Stripe.Event,
) {
  const pi      = event.data.object as Stripe.PaymentIntent;
  const srId    = pi.metadata?.service_request_id ?? null;
  const payerId = pi.metadata?.payer_id ?? null;
  const payeeId = pi.metadata?.payee_id ?? null;
  const amount  = (pi.amount_received ?? pi.amount) ?? null;
  const currency = pi.currency ?? "dkk";
  const feeMinor = pi.application_fee_amount ?? null;
  const netMinor = (feeMinor != null && amount != null) ? (amount as number) - feeMinor : null;
  const paidAt  = new Date().toISOString();

  // Upsert payments row
  const { error: upsertErr } = await supabase
    .from("payments")
    .upsert(
      {
        service_request_id: srId,
        payer_id:    payerId,
        payee_id:    payeeId,
        provider:    "stripe",
        external_id: pi.id,
        amount,
        ...(feeMinor != null ? { fee_amount: feeMinor } : {}),
        ...(netMinor != null ? { net_amount: netMinor } : {}),
        currency,
        status:      "succeeded",
        event_id:    event.id,
        updated_at:  paidAt,
      },
      { onConflict: "provider,external_id" },
    );

  if (upsertErr) {
    console.error("[stripe-webhook] payments upsert failed:", upsertErr.message);
    throw new Error(`payments upsert failed: ${upsertErr.message}`);
  }

  if (!srId) return;

  // Update service_request
  const { error: srErr } = await supabase
    .from("service_requests")
    .update({
      status:    "paid",
      paid_at:   paidAt,
      flow_step: "completed",
      payment: {
        succeededAt:     paidAt,
        paymentIntentId: pi.id,
        grossAmount:     amount,
        currency,
        payerId,
        payeeId,
      },
      documentation_locked:       false,
      documentation_released_at:  paidAt,
      payment_completed_at:       paidAt,
      updated_at:                 paidAt,
    })
    .eq("id", srId);

  if (srErr) {
    console.error("[stripe-webhook] service_requests update failed:", srErr.message);
    throw new Error(`service_requests update failed: ${srErr.message}`);
  }

  // Verify service_entries (best-effort)
  try {
    const { data: entries } = await supabase
      .from("service_entries")
      .select("id")
      .eq("source_request_id", srId);

    const ids = (entries || []).map((e: any) => String(e?.id || "")).filter(Boolean);
    if (ids.length) {
      await supabase
        .from("service_entries")
        .update({ verified_level: "dinghy_verified", verified_at: paidAt, entry_state: "paid", updated_at: paidAt })
        .in("id", ids);
    }
  } catch (e) {
    console.warn("[stripe-webhook] service_entries verify failed:", e);
  }

  // Notify provider (best-effort)
  try {
    const { data: sr } = await supabase
      .from("service_requests")
      .select("owner_id, accepted_provider_id, provider_id, service_name, title")
      .eq("id", srId)
      .maybeSingle();

    const providerUserId = String(payeeId || sr?.accepted_provider_id || sr?.provider_id || "").trim() || null;
    if (!providerUserId) return;

    const ownerUserId = String(payerId || sr?.owner_id || "").trim() || null;
    let ownerName = "En bådejer";
    if (ownerUserId) {
      const { data: p } = await supabase.from("profiles").select("full_name").eq("id", ownerUserId).maybeSingle();
      if (p?.full_name) ownerName = String(p.full_name).trim();
    }

    const title  = String(sr?.service_name || sr?.title || "din opgave").trim();
    const amountText = formatAmount(amount, currency);

    await insertAndPush(supabase, {
      userId:     providerUserId,
      type:       "payment_received",
      title:      "Betaling modtaget",
      body:       `${ownerName} har betalt ${amountText} for "${title}".`,
      data: { type: "payment_received", job_id: srId, service_request_id: srId, payment_intent_id: pi.id, owner_id: ownerUserId, provider_id: providerUserId, amount_minor: amount, currency },
      dedupeKey:  pi.id,
    });
  } catch (e) {
    console.warn("[stripe-webhook] provider payment notification failed:", e);
  }
}

// ── payment_intent.payment_failed ─────────────────────────────────────────────
async function handlePaymentIntentFailed(
  supabase: ReturnType<typeof createClient>,
  event: Stripe.Event,
) {
  const pi      = event.data.object as Stripe.PaymentIntent;
  const srId    = pi.metadata?.service_request_id ?? null;
  const payerId = pi.metadata?.payer_id ?? null;
  const payeeId = pi.metadata?.payee_id ?? null;
  const amount  = pi.amount ?? null;
  const currency = pi.currency ?? "dkk";
  const feeMinor = pi.application_fee_amount ?? null;
  const netMinor = (feeMinor != null && amount != null) ? (amount as number) - feeMinor : null;
  const now     = new Date().toISOString();

  // Upsert payments row with failed status
  const { error: upsertErr } = await supabase
    .from("payments")
    .upsert(
      {
        service_request_id: srId,
        payer_id:    payerId,
        payee_id:    payeeId,
        provider:    "stripe",
        external_id: pi.id,
        amount,
        ...(feeMinor != null ? { fee_amount: feeMinor } : {}),
        ...(netMinor != null ? { net_amount: netMinor } : {}),
        currency,
        status:      "failed",
        event_id:    event.id,
        updated_at:  now,
      },
      { onConflict: "provider,external_id" },
    );

  if (upsertErr) {
    console.error("[stripe-webhook] payments upsert (failed) error:", upsertErr.message);
    throw new Error(`payments upsert failed: ${upsertErr.message}`);
  }

  if (!srId) return;

  // Update service_request status to payment_failed
  // Keep flow_step=awaiting_payment so owner can retry
  const { error: srErr } = await supabase
    .from("service_requests")
    .update({ status: "payment_failed", updated_at: now })
    .eq("id", srId)
    .in("status", ["completed", "payment_failed"]); // guard: only update if in a payable state

  if (srErr) console.warn("[stripe-webhook] service_requests payment_failed update:", srErr.message);

  // Notify the owner about the failure (best-effort)
  try {
    const { data: sr } = await supabase
      .from("service_requests")
      .select("owner_id, accepted_provider_id, service_name, title")
      .eq("id", srId)
      .maybeSingle();

    const ownerUserId = String(payerId || sr?.owner_id || "").trim() || null;
    if (!ownerUserId) return;

    const jobTitle = String(sr?.service_name || sr?.title || "din opgave").trim();
    const failReason = pi.last_payment_error?.message ?? "Betalingen blev afvist af banken.";

    await insertAndPush(supabase, {
      userId:    ownerUserId,
      type:      "payment_failed",
      title:     "Betaling mislykkedes",
      body:      `Din betaling for "${jobTitle}" kunne ikke gennemføres. ${failReason} Prøv venligst igen.`,
      data: { type: "payment_failed", job_id: srId, service_request_id: srId, payment_intent_id: pi.id },
      dedupeKey: pi.id,
    });
  } catch (e) {
    console.warn("[stripe-webhook] owner payment_failed notification failed:", e);
  }
}

// ── charge.dispute.created ────────────────────────────────────────────────────
async function handleDisputeCreated(
  supabase: ReturnType<typeof createClient>,
  event: Stripe.Event,
) {
  const dispute = event.data.object as Stripe.Dispute;
  const chargeId = dispute.charge as string;
  const now = new Date().toISOString();

  // Resolve the service_request_id via the PaymentIntent linked to this charge
  let srId: string | null = null;
  let paymentIntentId: string | null = null;

  try {
    // dispute.payment_intent is only populated on newer API versions — fall back to charge lookup
    if (dispute.payment_intent) {
      paymentIntentId = typeof dispute.payment_intent === "string"
        ? dispute.payment_intent
        : (dispute.payment_intent as Stripe.PaymentIntent).id;
    } else if (chargeId) {
      const charge = await stripe.charges.retrieve(chargeId);
      paymentIntentId = typeof charge.payment_intent === "string"
        ? charge.payment_intent
        : (charge.payment_intent as Stripe.PaymentIntent)?.id ?? null;
    }
  } catch (e) {
    console.warn("[stripe-webhook] dispute charge/PI lookup failed:", e);
  }

  if (paymentIntentId) {
    const { data: payment } = await supabase
      .from("payments")
      .select("service_request_id")
      .eq("external_id", paymentIntentId)
      .maybeSingle();
    srId = payment?.service_request_id ?? null;
  }

  // Flag the service_request for admin review
  if (srId) {
    const { error } = await supabase
      .from("service_requests")
      .update({ dispute_flagged_at: now, dispute_stripe_id: dispute.id, updated_at: now })
      .eq("id", srId);

    if (error) console.warn("[stripe-webhook] dispute flag update failed:", error.message);
  }

  // Notify both parties (best-effort)
  try {
    const { data: sr } = srId
      ? await supabase
          .from("service_requests")
          .select("owner_id, accepted_provider_id, service_name, title")
          .eq("id", srId)
          .maybeSingle()
      : { data: null };

    const ownerUserId    = String(sr?.owner_id || "").trim() || null;
    const providerUserId = String(sr?.accepted_provider_id || "").trim() || null;
    const jobTitle       = String(sr?.service_name || sr?.title || "en opgave").trim();
    const disputeData    = { type: "dispute_created", job_id: srId, dispute_id: dispute.id, payment_intent_id: paymentIntentId };

    if (ownerUserId) {
      await insertAndPush(supabase, {
        userId:    ownerUserId,
        type:      "dispute_created",
        title:     "Indsigelse oprettet",
        body:      `En indsigelse er oprettet for "${jobTitle}". Vores team gennemgår sagen.`,
        data:      disputeData,
        dedupeKey: dispute.id,
      });
    }

    if (providerUserId) {
      await insertAndPush(supabase, {
        userId:    providerUserId,
        type:      "dispute_created",
        title:     "Indsigelse oprettet",
        body:      `Der er oprettet en indsigelse mod betalingen for "${jobTitle}". Vores team kontakter dig.`,
        data:      disputeData,
        dedupeKey: `${dispute.id}_provider`,
      });
    }
  } catch (e) {
    console.warn("[stripe-webhook] dispute notifications failed:", e);
  }
}
