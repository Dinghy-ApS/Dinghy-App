// supabase/functions/create-payment-intent/index.ts
import { Stripe } from "https://esm.sh/stripe@14.25.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("HARBORHUB_SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? "";

const FEE_RATE = 0.10;

const stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" });

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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

    // miljø-check (giver 500 men med læsbar fejl)
    if (!STRIPE_SECRET_KEY) return json({ error: "Missing STRIPE_SECRET_KEY" }, 500);
    if (!SUPABASE_URL) return json({ error: "Missing HARBORHUB_SUPABASE_URL" }, 500);
    if (!SERVICE_ROLE_KEY) return json({ error: "Missing HARBORHUB_SUPABASE_SERVICE_ROLE_KEY" }, 500);

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return json({ error: "Missing Authorization Bearer token" }, 401);
    }
    const token = authHeader.slice(7).trim();

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Verificér user som du gør i de andre funktioner
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    const user = userData?.user;
    if (userErr || !user) {
      return json({ error: `Unauthorized: ${userErr?.message || "no user"}` }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const service_request_id = body?.service_request_id;
    if (!service_request_id) return json({ error: "Missing service_request_id" }, 400);

    const { data: sr, error: srErr } = await supabase
      .from("service_requests")
      .select("id, owner_id, accepted_provider_id, accepted_price, status")
      .eq("id", service_request_id)
      .maybeSingle();

    if (srErr) return json({ error: `Service request lookup failed: ${srErr.message}` }, 500);
    if (!sr) return json({ error: "Service request not found" }, 404);

    if (String(sr.owner_id) !== String(user.id)) return json({ error: "Forbidden" }, 403);
    if (sr.status !== "completed") return json({ error: "Payment allowed only when status is 'completed'." }, 400);
    if (!sr.accepted_provider_id) return json({ error: "No accepted provider" }, 400);

    // DB: accepted_price er DKK major
    const amountMajor = Number(sr.accepted_price);
    if (!Number.isFinite(amountMajor) || amountMajor <= 0) {
      return json({ error: "Invalid accepted_price (expected DKK major number > 0)" }, 400);
    }
    const amountMinor = Math.round(amountMajor * 100);

    // provider skal findes på profile_id (som du gør i connect-create-account)
    const { data: provider, error: pErr } = await supabase
      .from("providers")
      .select("profile_id, stripe_account_id")
      .eq("profile_id", sr.accepted_provider_id)
      .maybeSingle();

    if (pErr) return json({ error: `Provider lookup failed: ${pErr.message}` }, 500);
    if (!provider?.stripe_account_id) {
      return json({ error: "Provider not onboarded (missing stripe_account_id)" }, 400);
    }

    // retry-friendly: hvis der findes en aktiv PI, returnér dens secret
    const { data: existing, error: exErr } = await supabase
      .from("payments")
      .select("id, status, external_id")
      .eq("service_request_id", sr.id)
      .eq("provider", "stripe")
      .in("status", ["requires_payment_method", "requires_confirmation", "requires_action", "processing", "succeeded"])
      .order("created_at", { ascending: false })
      .limit(1);

    if (exErr) return json({ error: `Payments lookup failed: ${exErr.message}` }, 500);

    if (existing?.length) {
      if (existing[0].status === "succeeded") return json({ error: "Already paid." }, 409);

      try {
        const piExisting = await stripe.paymentIntents.retrieve(existing[0].external_id);
        return json({ clientSecret: piExisting.client_secret });
      } catch (e: any) {
        // hvis den gamle PI er slettet/ugyldig, fortsætter vi og laver en ny
        console.warn("Could not retrieve existing PI:", e?.message);
      }
    }

    const fee = Math.round(amountMinor * FEE_RATE);
    const net = amountMinor - fee;

    let pi;
    try {
      pi = await stripe.paymentIntents.create({
        amount: amountMinor,
        currency: "dkk",
        automatic_payment_methods: { enabled: true },
        application_fee_amount: fee,
        transfer_data: { destination: provider.stripe_account_id },
        metadata: {
          service_request_id: sr.id,
          payer_id: sr.owner_id,
          payee_id: sr.accepted_provider_id,
        },
      });
    } catch (e: any) {
      return json({ error: `Stripe error: ${e?.message || String(e)}` }, 500);
    }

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
    });

    if (insErr) {
      return json({ error: `Failed to insert payments row: ${insErr.message}` }, 500);
    }

    return json({ clientSecret: pi.client_secret });
  } catch (e: any) {
    return json({ error: `Unhandled error: ${e?.message || String(e)}` }, 500);
  }
});
