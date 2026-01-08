// supabase/functions/connect-create-account/index.ts
import { Stripe } from "https://esm.sh/stripe@14.25.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("HARBORHUB_SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? "";

const stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" });

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

    if (!STRIPE_SECRET_KEY) return json({ error: "Missing STRIPE_SECRET_KEY" }, 500);
    if (!SUPABASE_URL) return json({ error: "Missing HARBORHUB_SUPABASE_URL" }, 500);
    if (!SERVICE_ROLE_KEY) return json({ error: "Missing HARBORHUB_SUPABASE_SERVICE_ROLE_KEY" }, 500);

    const authHeader = req.headers.get("Authorization") || "";

if (!authHeader.toLowerCase().startsWith("bearer ")) {
  return json({ error: "Missing Authorization Bearer token" }, 401);
}

const token = authHeader.slice(7).trim(); // ✅ kun JWT, uden "Bearer "

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const { data: userData, error: userErr } = await supabase.auth.getUser(token);
const user = userData?.user;


if (userErr || !user) {
  return json({ error: `Unauthorized: ${userErr?.message || "no user"}` }, 401);
}

    const providerId = user.id;

    // find provider row (maybe)
    let { data: provider, error: pErr } = await supabase
      .from("providers")
      .select("profile_id, stripe_account_id")
      .eq("profile_id", providerId)
      .maybeSingle();

    if (pErr) return json({ error: `Provider lookup failed: ${pErr.message}` }, 500);

    // create provider row if missing
    if (!provider) {
      const { data: inserted, error: insErr } = await supabase
        .from("providers")
        .insert({ profile_id: providerId, active: false })
        .select("profile_id, stripe_account_id")
        .single();

      if (insErr) return json({ error: `Provider could not be created: ${insErr.message}` }, 500);
      provider = inserted;
    }

    if (provider.stripe_account_id) {
      return json({ stripe_account_id: provider.stripe_account_id, already_exists: true });
    }

    const account = await stripe.accounts.create({
      type: "express",
      country: "DK",
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      metadata: { provider_id: provider.profile_id },
    });

    const { error: upErr } = await supabase
      .from("providers")
      .update({ stripe_account_id: account.id })
      .eq("profile_id", provider.profile_id);

    if (upErr) return json({ error: `Failed to save stripe_account_id: ${upErr.message}` }, 500);

    return json({ stripe_account_id: account.id });
  } catch (e: any) {
    return json({ error: String(e?.message || e) }, 500);
  }
});
