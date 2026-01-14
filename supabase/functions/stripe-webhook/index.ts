// supabase/functions/stripe-webhook/index.ts
import { Stripe } from "https://esm.sh/stripe@14.25.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
const SUPABASE_URL = Deno.env.get("HARBORHUB_SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? "";

const stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" });

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, stripe-signature",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
  });
}

Deno.serve(async (req) => {
  // CORS preflight
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

    if (!STRIPE_SECRET_KEY) return json({ error: "Missing STRIPE_SECRET_KEY" }, 500);
    if (!STRIPE_WEBHOOK_SECRET) return json({ error: "Missing STRIPE_WEBHOOK_SECRET" }, 500);
    if (!SUPABASE_URL) return json({ error: "Missing HARBORHUB_SUPABASE_URL" }, 500);
    if (!SERVICE_ROLE_KEY) return json({ error: "Missing HARBORHUB_SUPABASE_SERVICE_ROLE_KEY" }, 500);

    const signature = req.headers.get("stripe-signature");
    if (!signature) return json({ error: "Missing stripe-signature header" }, 400);

    // Stripe kræver RAW body til signature-check
    const rawBody = await req.text();

    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(rawBody, signature, STRIPE_WEBHOOK_SECRET);
    } catch (err: any) {
      return json({ error: `Webhook Error: ${err?.message || String(err)}` }, 400);
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Dedup (du har unique på event_id)
    const { data: already } = await supabase
      .from("payments")
      .select("id")
      .eq("event_id", event.id)
      .maybeSingle();

    if (already?.id) return json({ received: true, deduped: true });

    // Håndtér primært PI events
    if (event.type === "payment_intent.succeeded" || event.type === "payment_intent.payment_failed") {
      const pi = event.data.object as Stripe.PaymentIntent;

      const srId = pi.metadata?.service_request_id ?? null;
      const payerId = pi.metadata?.payer_id ?? null;
      const payeeId = pi.metadata?.payee_id ?? null;

      const amount = (pi.amount_received ?? pi.amount) ?? null;
      const currency = pi.currency ?? "dkk";

      // ✅ Sæt status pænt
      const status =
        event.type === "payment_intent.succeeded"
          ? "succeeded"
          : event.type === "payment_intent.payment_failed"
            ? "failed"
            : (pi.status ?? "unknown");

      // Upsert på provider+external_id
      const { error: upsertErr } = await supabase
        .from("payments")
        .upsert(
          {
            service_request_id: srId,
            payer_id: payerId,
            payee_id: payeeId,
            provider: "stripe",
            external_id: pi.id,
            amount,
            currency,
            status,
            event_id: event.id,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "provider,external_id" }
        );

      if (upsertErr) return json({ error: `payments upsert failed: ${upsertErr.message}` }, 500);

      // Opdater service request ved success
      if (srId && status === "succeeded") {
        const { error: srUpdErr } = await supabase
          .from("service_requests")
          .update({
            status: "paid",
            paid_at: new Date().toISOString(),
            payment: {
              succeededAt: new Date().toISOString(),
              paymentIntentId: pi.id,
              grossAmount: amount,
              currency,
              payerId,
              payeeId,
            },
            updated_at: new Date().toISOString(),
          })
          .eq("id", srId);

        if (srUpdErr) return json({ error: `service_requests update failed: ${srUpdErr.message}` }, 500);
      }
    }

    return json({ received: true });
  } catch (e: any) {
    return json({ error: String(e?.message || e) }, 500);
  }
});
