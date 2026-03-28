// supabase/functions/stripe-webhook/index.ts
import { Stripe } from "https://esm.sh/stripe@14.25.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
const SUPABASE_URL = Deno.env.get("HARBORHUB_SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? "";
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK = 100;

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

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function formatPaidAmount(amountMinor: unknown, currency: unknown): string {
  const n = Number(amountMinor);
  const c = String(currency || "dkk").toUpperCase();

  if (!Number.isFinite(n) || n <= 0) return "betaling";
  if (c === "DKK") {
    return `${new Intl.NumberFormat("da-DK").format(Math.round(n / 100))} kr.`;
  }

  return `${(n / 100).toFixed(2)} ${c}`;
}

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
      .update({
        status: "failed",
        error: tokenErr.message || "Kunne ikke hente push tokens",
        sent_at: sentAt,
      })
      .eq("id", notificationId);
    return;
  }

  const tokens = (tokenRows || [])
    .map((r: any) => String(r?.token || "").trim())
    .filter((t: string) => t.startsWith("ExponentPushToken"));

  if (!tokens.length) {
    await supabase
      .from("notifications")
      .update({
        status: "failed",
        error: "No push tokens",
        sent_at: sentAt,
      })
      .eq("id", notificationId);
    return;
  }

  const messages = tokens.map((to) => ({
    to,
    sound: "default",
    title,
    body,
    data,
  }));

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

    const json = await res.json().catch(() => ({}));
    const dataArr: any[] = json?.data ?? [];

    for (const item of dataArr) {
      if (item?.status === "ok") okCount++;
      else {
        failCount++;
        failures.push(item);
      }
    }

    if (!res.ok) {
      failCount += Math.max(0, batch.length - dataArr.length);
    }
  }

  const statusOut = failCount === 0 ? "sent" : okCount > 0 ? "partial" : "failed";
  const errMsg = failCount > 0 ? JSON.stringify(failures.slice(0, 5)) : null;

  await supabase
    .from("notifications")
    .update({
      status: statusOut,
      error: errMsg,
      sent_at: sentAt,
    })
    .eq("id", notificationId);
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

    // ── account.updated: sync charges_enabled til providers tabel ──────────
    if (event.type === "account.updated") {
      const account = event.data.object as Stripe.Account;
      const stripeAccountId = account.id;
      const charges_enabled = account.charges_enabled ?? false;

      if (stripeAccountId) {
        const { error: upErr } = await supabase
          .from("providers")
          .update({ charges_enabled })
          .eq("stripe_account_id", stripeAccountId);

        if (upErr) {
          console.warn("[stripe-webhook] account.updated sync failed:", upErr.message);
        }
      }

      return json({ received: true });
    }

    // Dedup (du har unique på event_id) — kun for payment events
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

      // Aflæs gebyr og netto fra PI-metadata (sat af create-payment-intent)
      const feeMinor = pi.application_fee_amount ?? null;
      const netMinor = (feeMinor != null && amount != null) ? (amount as number) - feeMinor : null;

      // Upsert på provider+external_id
      // Inkludér fee_amount + net_amount så de aldrig er NULL efter webhook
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
            status,
            event_id:    event.id,
            updated_at:  new Date().toISOString(),
          },
          { onConflict: "provider,external_id" }
        );

      if (upsertErr) return json({ error: `payments upsert failed: ${upsertErr.message}` }, 500);

      // Opdater service request ved success
      if (srId && status === "succeeded") {
        const paidAt = new Date().toISOString();

        const { error: srUpdErr } = await supabase
          .from("service_requests")
          .update({
            status: "paid",
            paid_at: paidAt,
            payment: {
              succeededAt: paidAt,
              paymentIntentId: pi.id,
              grossAmount: amount,
              currency,
              payerId,
              payeeId,
            },
            flow_step: "completed",
            documentation_locked: false,
            documentation_released_at: paidAt,
            payment_completed_at: paidAt,
            updated_at: paidAt,
          })
          .eq("id", srId);

        if (srUpdErr) return json({ error: `service_requests update failed: ${srUpdErr.message}` }, 500);

        try {
          const { data: serviceEntries } = await supabase
            .from("service_entries")
            .select("id, verified_level")
            .eq("source_request_id", srId);

          const entryIds = (serviceEntries || []).map((entry: any) => String(entry?.id || "").trim()).filter(Boolean);
          if (entryIds.length) {
            const { error: serviceEntryErr } = await supabase
              .from("service_entries")
              .update({
                verified_level: "harborhub_verified",
                verified_at: paidAt,
                entry_state: "paid",
                updated_at: paidAt,
              })
              .in("id", entryIds);

            if (serviceEntryErr) {
              console.warn("[stripe-webhook] servicebook verify failed:", serviceEntryErr.message || serviceEntryErr);
            }
          }
        } catch (servicebookErr) {
          console.warn("[stripe-webhook] servicebook verify exception:", servicebookErr);
        }

        // Best-effort: notifikation til mekaniker om modtaget betaling.
        try {
          const { data: sr } = await supabase
            .from("service_requests")
            .select("id, owner_id, accepted_provider_id, provider_id, service_name, title")
            .eq("id", srId)
            .maybeSingle();

          const providerUserId =
            String(payeeId || sr?.accepted_provider_id || sr?.provider_id || "").trim() || null;

          if (providerUserId) {
            const ownerUserId = String(payerId || sr?.owner_id || "").trim() || null;

            let ownerName = "En bådejer";
            if (ownerUserId) {
              const { data: ownerProfile } = await supabase
                .from("profiles")
                .select("full_name")
                .eq("id", ownerUserId)
                .maybeSingle();
              const candidate = String(ownerProfile?.full_name || "").trim();
              if (candidate) ownerName = candidate;
            }

            const requestTitle = String(sr?.service_name || sr?.title || "din opgave").trim();
            const amountText = formatPaidAmount(amount, currency);
            const notifTitle = "Betaling modtaget";
            const notifBody = `${ownerName} har betalt ${amountText} for "${requestTitle}".`;

            const { data: existingNotif } = await supabase
              .from("notifications")
              .select("id")
              .eq("user_id", providerUserId)
              .eq("type", "payment_received")
              .eq("data->>payment_intent_id", String(pi.id))
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();

            if (!existingNotif?.id) {
              const payloadData = {
                type: "payment_received",
                job_id: srId,
                service_request_id: srId,
                payment_intent_id: pi.id,
                owner_id: ownerUserId || null,
                provider_id: providerUserId,
                amount_minor: amount,
                currency,
              };

              const { data: notifRow, error: notifErr } = await supabase
                .from("notifications")
                .insert({
                  user_id: providerUserId,
                  type: "payment_received",
                  title: notifTitle,
                  body: notifBody,
                  data: payloadData,
                })
                .select("id")
                .single();

              if (!notifErr && notifRow?.id) {
                await sendPushForNotification(supabase, {
                  notificationId: notifRow.id,
                  userId: providerUserId,
                  title: notifTitle,
                  body: notifBody,
                  data: payloadData,
                });
              }
            }
          }
        } catch (notifyErr) {
          console.warn("[stripe-webhook] provider payment notification failed:", notifyErr);
        }
      }
    }

    return json({ received: true });
  } catch (e: any) {
    return json({ error: String(e?.message || e) }, 500);
  }
});
