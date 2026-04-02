// supabase/functions/create-payment-intent/index.ts
import { Stripe } from "https://esm.sh/stripe@14.25.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3.23.8";
import { enforceUserRateLimit } from "../_shared/rate-limit.ts";

// Validates the computed payment amounts before they are sent to Stripe.
// Stripe's minimum charge for DKK is 50 øre.
const PaymentAmountsSchema = z.object({
  amountMinor: z.number().int("Beløb skal være et heltal i øre").min(50, "Beløb skal mindst være 50 øre (Stripes minimum)"),
  serviceFeeMinor: z.number().int("Servicegebyr skal være et heltal i øre").min(0),
  jobPriceMinor: z.number().int("Jobpris skal være et heltal i øre").positive("Jobpris skal være positiv"),
  currency: z.literal("dkk"),
  stripeAccountId: z.string().regex(/^acct_/, "Ugyldig Stripe Connect-konto (skal starte med acct_)"),
});

const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const SUPABASE_URL      = Deno.env.get("HARBORHUB_SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY  = Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? "";

/**
 * Prismodel:
 *  - jobPriceMinor    = accepted_price × 100           (hvad provider modtager, 100%)
 *  - serviceFeeMinor  = jobPriceMinor × 0.01           (1% platformsgebyr — betales af bådejer)
 *  - amountMinor      = jobPriceMinor + serviceFeeMinor (hvad bådejer opkræves i alt)
 *
 * Stripe destination-charge:
 *  - amount                 = amountMinor       (kunden betaler dette)
 *  - application_fee_amount = serviceFeeMinor   (Dinghy beholder dette)
 *  - transfer_data.destination = stripe_account_id → provider modtager amountMinor - serviceFeeMinor = jobPriceMinor
 */
const SERVICE_FEE_RATE = 0.01;

const stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" });

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

    if (!STRIPE_SECRET_KEY) return json({ error: "Missing STRIPE_SECRET_KEY" }, 500);
    if (!SUPABASE_URL)       return json({ error: "Missing HARBORHUB_SUPABASE_URL" }, 500);
    if (!SERVICE_ROLE_KEY)   return json({ error: "Missing HARBORHUB_SUPABASE_SERVICE_ROLE_KEY" }, 500);

    const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return json({ error: "Missing Authorization Bearer token" }, 401);
    }
    const token = authHeader.slice(7).trim();

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Verify user
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    const user = userData?.user;
    if (userErr || !user) {
      return json({ error: `Unauthorized: ${userErr?.message || "no user"}` }, 401);
    }

    const rateLimitResponse = await enforceUserRateLimit({
      admin: supabase,
      userId: user.id,
      functionName: "create-payment-intent",
      maxPerMinute: 5,
    });
    if (rateLimitResponse) return rateLimitResponse;

    const body = await req.json().catch(() => ({}));
    const service_request_id = body?.service_request_id ?? null;
    if (!service_request_id) return json({ error: "Missing service_request_id" }, 400);

    // Load service request
    const { data: sr, error: srErr } = await supabase
      .from("service_requests")
      .select("id, owner_id, accepted_provider_id, accepted_price, status, flow_step")
      .eq("id", service_request_id)
      .maybeSingle();

    if (srErr) return json({ error: `Service request lookup failed: ${srErr.message}` }, 500);
    if (!sr)   return json({ error: "Service request not found" }, 404);

    if (String(sr.owner_id) !== String(user.id)) {
      return json({ error: "Forbidden (not owner of this service request)" }, 403);
    }

    const paymentAllowed =
      sr.status === "completed" ||
      sr.flow_step === "awaiting_payment";

    if (!paymentAllowed) {
      return json({ error: `Payment allowed only when status is 'completed' or flow_step is 'awaiting_payment'. Current: status=${sr.status}, flow_step=${sr.flow_step}` }, 400);
    }

    if (!sr.accepted_provider_id) return json({ error: "No accepted provider" }, 400);

    // ── Beregn beløb ────────────────────────────────────────────────────────────
    const jobPriceMajor   = Number(sr.accepted_price);
    if (!Number.isFinite(jobPriceMajor) || jobPriceMajor <= 0) {
      return json({ error: "Invalid accepted_price (expected DKK major number > 0)" }, 400);
    }
    const jobPriceMinor   = Math.round(jobPriceMajor * 100);
    const serviceFeeMinor = Math.round(jobPriceMinor * SERVICE_FEE_RATE);
    const amountMinor     = jobPriceMinor + serviceFeeMinor;

    // Breakdown til response (DKK)
    const breakdown = {
      jobPriceDKK:  jobPriceMajor,
      serviceFeeDKK: serviceFeeMinor / 100,
      totalDKK:     amountMinor / 100,
    };

    // ── FK safety ────────────────────────────────────────────────────────────────
    const { data: ownerProfile } = await supabase
      .from("profiles").select("id").eq("id", sr.owner_id).maybeSingle();
    if (!ownerProfile?.id) {
      return json({ error: "Owner profile missing in profiles table" }, 400);
    }

    const { data: payeeProfile } = await supabase
      .from("profiles").select("id").eq("id", sr.accepted_provider_id).maybeSingle();
    if (!payeeProfile?.id) {
      return json({ error: "Provider profile missing in profiles table" }, 400);
    }

    // ── Provider + Stripe-konto ───────────────────────────────────────────────
    const { data: provider, error: pErr } = await supabase
      .from("providers")
      .select("profile_id, stripe_account_id")
      .eq("profile_id", sr.accepted_provider_id)
      .maybeSingle();

    if (pErr)                         return json({ error: `Provider lookup failed: ${pErr.message}` }, 500);
    if (!provider?.stripe_account_id) return json({ error: "Provider not onboarded (missing stripe_account_id)" }, 400);

    // Tjek at connected account er aktiveret
    try {
      const acct = await stripe.accounts.retrieve(provider.stripe_account_id);
      if (!acct.charges_enabled) {
        return json({
          error:
            "Mekanikerens Stripe-konto er ikke aktiveret (charges_enabled=false). " +
            "Gå ind i Stripe Connect → Connected accounts og færdiggør onboarding.",
        }, 400);
      }
    } catch (e: any) {
      return json({ error: `Stripe account retrieve failed: ${e?.message || String(e)}` }, 400);
    }

    // ── Idempotens: tjek om der allerede er en PI med korrekt beløb ──────────────
    const { data: existingRows, error: exErr } = await supabase
      .from("payments")
      .select("id, status, external_id, amount, created_at")
      .eq("service_request_id", sr.id)
      .eq("provider", "stripe")
      .in("status", ["requires_payment_method", "requires_confirmation", "requires_action", "processing"])
      .order("created_at", { ascending: false })
      .limit(1);

    if (exErr) return json({ error: `Payments lookup failed: ${exErr.message}` }, 500);

    // Allerede betalt?
    const { data: paidRow } = await supabase
      .from("payments")
      .select("id")
      .eq("service_request_id", sr.id)
      .eq("provider", "stripe")
      .eq("status", "succeeded")
      .maybeSingle();
    if (paidRow?.id) return json({ error: "Already paid." }, 409);

    const existing = existingRows?.[0] ?? null;

    if (existing) {
      // Genbrug kun PI hvis beløbet matcher det nuværende (undgå at genbruge gammel PI med forkert beløb)
      if (Number(existing.amount) === amountMinor) {
        try {
          const piExisting = await stripe.paymentIntents.retrieve(existing.external_id);
          if (piExisting?.client_secret && piExisting.status !== "canceled") {
            return json({ clientSecret: piExisting.client_secret, ...breakdown });
          }
        } catch {
          // PI ikke tilgængeligt — opret ny
        }
      } else {
        // Beløbet er ændret (f.eks. ny gebyrstruktur) — annullér gammel PI
        try {
          await stripe.paymentIntents.cancel(existing.external_id);
        } catch {
          // Ignorer fejl ved annullering
        }
        // Opdater DB-rækken til canceled
        await supabase
          .from("payments")
          .update({ status: "canceled", updated_at: new Date().toISOString() })
          .eq("id", existing.id);
      }
    }

    // ── Validate computed amounts before sending to Stripe ────────────────────
    const amountValidation = PaymentAmountsSchema.safeParse({
      amountMinor,
      serviceFeeMinor,
      jobPriceMinor,
      currency: "dkk",
      stripeAccountId: provider.stripe_account_id,
    });
    if (!amountValidation.success) {
      const msg = amountValidation.error.issues[0]?.message ?? "Ugyldigt beløb";
      return json({ error: `Payment validation failed: ${msg}` }, 400);
    }

    // ── Opret nyt PaymentIntent ───────────────────────────────────────────────
    let pi: Stripe.PaymentIntent;
    try {
      pi = await stripe.paymentIntents.create({
        amount:   amountMinor,          // hvad kunden betaler (job + 1%)
        currency: "dkk",
        automatic_payment_methods: { enabled: true },

        // Dinghy beholder 1% som application_fee — provider modtager resten
        application_fee_amount: serviceFeeMinor,
        transfer_data: { destination: provider.stripe_account_id },

        metadata: {
          service_request_id:  String(sr.id),
          payer_id:            String(sr.owner_id),
          payee_id:            String(sr.accepted_provider_id),
          job_price_minor:     String(jobPriceMinor),
          service_fee_minor:   String(serviceFeeMinor),
        },
      });
    } catch (e: any) {
      return json({ error: `Stripe error: ${e?.message || String(e)}` }, 500);
    }

    if (!pi?.client_secret) return json({ error: "Stripe returned no client_secret" }, 500);

    // ── Gem payment-række ────────────────────────────────────────────────────
    const { error: insErr } = await supabase.from("payments").insert({
      service_request_id: sr.id,
      payer_id:           sr.owner_id,
      payee_id:           sr.accepted_provider_id,
      provider:           "stripe",
      external_id:        pi.id,
      amount:             amountMinor,       // total kunden betaler
      fee_amount:         serviceFeeMinor,   // Dinghy's 1%
      net_amount:         jobPriceMinor,     // provider modtager
      currency:           "dkk",
      status:             pi.status,
      stripe_account_id:  provider.stripe_account_id,
      created_at:         new Date().toISOString(),
      updated_at:         new Date().toISOString(),
    });

    if (insErr) {
      return json({ error: `Failed to insert payments row: ${insErr.message}` }, 500);
    }

    return json({ clientSecret: pi.client_secret, ...breakdown });

  } catch (e: any) {
    console.error("CREATE-PI UNHANDLED:", e?.message || e, e?.stack);
    return json({ error: `Unhandled error: ${e?.message || String(e)}` }, 500);
  }
});
