// supabase/functions/connect-create-account/index.ts
import { Stripe } from "https://esm.sh/stripe@14.25.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getFunctionEnv } from "../_shared/runtime-env.ts";

function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

    const env = getFunctionEnv({
      requireAppEnv: true,
      requireSupabaseServiceRoleKey: true,
      requireStripeSecretKey: true,
    });
    const stripe = new Stripe(env.stripeSecretKey, { apiVersion: "2024-06-20" });

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return json({ error: "Missing Authorization Bearer token" }, 401);
    }

    const token = authHeader.slice(7).trim(); // ✅ kun JWT, uden "Bearer "
    const supabase = createClient(env.supabaseUrl, env.supabaseServiceRoleKey);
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
