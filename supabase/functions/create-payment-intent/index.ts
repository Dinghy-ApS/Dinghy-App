// supabase/functions/create-payment-intent/index.ts
import { Stripe } from "https://esm.sh/stripe@14.25.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("HARBORHUB_SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? "";

const SERVICE_FEE_RATE = 0.01; // 1% servicegebyr betales af bådejeren oveni jobprisen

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
    if (!SUPABASE_URL) return json({ error: "Missing HARBORHUB_SUPABASE_URL" }, 500);
    if (!SERVICE_ROLE_KEY) return json({ error: "Missing HARBORHUB_SUPABASE_SERVICE_ROLE_KEY" }, 500);

    // ✅ verify_jwt=false => vi checker selv JWT manuelt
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

    const body = await req.json().catch(() => ({}));
    const service_request_id = body?.service_request_id ?? null;
    if (!service_request_id) return json({ error: "Missing service_request_id" }, 400);

    // Load service request
    const { data: sr, error: srErr } = await supabase
      .from("service_requests")
      .select("id, owner_id, accepted_provider_id, accepted_price, status")
      .eq("id", service_request_id)
      .maybeSingle();

    if (srErr) return json({ error: `Service request lookup failed: ${srErr.message}` }, 500);
    if (!sr) return json({ error: "Service request not found" }, 404);

    // Owner-only
    if (String(sr.owner_id) !== String(user.id)) {
      return json({ error: "Forbidden (not owner of this service request)" }, 403);
    }

    // ✅ Her vælger du selv hvornår betaling må ske
    // Hvis du i virkeligheden betaler ved "accepted" -> så ændr her
    if (sr.status !== "completed") {
      return json({ error: `Payment allowed only when status is 'completed'. Current: ${sr.status}` }, 400);
    }

    if (!sr.accepted_provider_id) return json({ error: "No accepted provider" }, 400);

    // Amount
    const amountMajor = Number(sr.accepted_price);
    if (!Number.isFinite(amountMajor) || amountMajor <= 0) {
      return json({ error: "Invalid accepted_price (expected DKK major number > 0)" }, 400);
    }
    const jobPriceMinor = Math.round(amountMajor * 100);      // hvad provider modtager (100%)
    const serviceFeeMinor = Math.round(jobPriceMinor * SERVICE_FEE_RATE); // 1% betales af bådejer
    const amountMinor = jobPriceMinor + serviceFeeMinor;       // total bådejer opkræves

    // ✅ FK safety: undgå 500 ved profiles mismatch
    const { data: ownerProfile } = await supabase.from("profiles").select("id").eq("id", sr.owner_id).maybeSingle();
    if (!ownerProfile?.id) {
      return json({ error: "Owner profile missing in profiles table (FK would fail)" }, 400);
    }

    const { data: payeeProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", sr.accepted_provider_id)
      .maybeSingle();

    if (!payeeProfile?.id) {
      return json({ error: "Provider profile missing in profiles table (FK would fail)" }, 400);
    }

    // Provider + stripe account id
    const { data: provider, error: pErr } = await supabase
      .from("providers")
      .select("profile_id, stripe_account_id")
      .eq("profile_id", sr.accepted_provider_id)
      .maybeSingle();

    if (pErr) return json({ error: `Provider lookup failed: ${pErr.message}` }, 500);
    if (!provider?.stripe_account_id) {
      return json({ error: "Provider not onboarded (missing stripe_account_id)" }, 400);
    }

    // ✅ STOP 500: hvis connected account er restricted / charges not enabled
    try {
      const acct = await stripe.accounts.retrieve(provider.stripe_account_id);

      if (!acct.charges_enabled) {
        return json(
          {
            error:
              "Mekanikerens Stripe-konto er ikke aktiveret (charges_enabled=false). " +
              "Gå ind i Stripe Connect → Connected accounts og færdiggør onboarding.",
          },
          400
        );
      }
    } catch (e: any) {
      return json({ error: `Stripe account retrieve failed: ${e?.message || String(e)}` }, 400);
    }

    // Existing PI (retry-friendly)
    const { data: existingRows, error: exErr } = await supabase
      .from("payments")
      .select("id, status, external_id, created_at")
      .eq("service_request_id", sr.id)
      .eq("provider", "stripe")
      .in("status", ["requires_payment_method", "requires_confirmation", "requires_action", "processing", "succeeded"])
      .order("created_at", { ascending: false })
      .limit(1);

    if (exErr) return json({ error: `Payments lookup failed: ${exErr.message}` }, 500);

    const existing = existingRows?.[0] ?? null;

    if (existing) {
      if (existing.status === "succeeded") return json({ error: "Already paid." }, 409);

      try {
        const piExisting = await stripe.paymentIntents.retrieve(existing.external_id);
        if (piExisting?.client_secret) return json({ clientSecret: piExisting.client_secret });
      } catch {
        // ignore and create new PI
      }
    }

    const fee = serviceFeeMinor;   // HarborHub beholder 1% af jobpris
    const net = jobPriceMinor;     // provider modtager 100% af jobpris

    // Create PI (destination charge)
    let pi: Stripe.PaymentIntent;
    try {
      pi = await stripe.paymentIntents.create({
        amount: amountMinor,
        currency: "dkk",
        automatic_payment_methods: { enabled: true },

        application_fee_amount: fee,
        transfer_data: { destination: provider.stripe_account_id },

        metadata: {
          service_request_id: String(sr.id),
          payer_id: String(sr.owner_id),
          payee_id: String(sr.accepted_provider_id),
        },
      });
    } catch (e: any) {
      return json({ error: `Stripe error: ${e?.message || String(e)}` }, 500);
    }

    if (!pi?.client_secret) return json({ error: "Stripe returned no client_secret" }, 500);

    // Insert payment row
    const { error: insErr } = await supabase.from("payments").insert({
      service_request_id: sr.id,
      payer_id: sr.owner_id,
      payee_id: sr.accepted_provider_id,
      provider: "stripe",
      external_id: pi.id,
      amount: amountMinor,
      fee_amount: fee,
      net_amount: net,
      currency: "dkk",
      status: pi.status,
      stripe_account_id: provider.stripe_account_id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    if (insErr) {
      return json({ error: `Failed to insert payments row: ${insErr.message}` }, 500);
    }

    return json({
      clientSecret: pi.client_secret,
      jobPriceDKK: amountMajor,
      serviceFeeDKK: serviceFeeMinor / 100,
      totalDKK: amountMinor / 100,
    });
  } catch (e: any) {
    console.error("CREATE-PI UNHANDLED:", e?.message || e, e?.stack);
    return json({ error: `Unhandled error: ${e?.message || String(e)}` }, 500);
  }
});
