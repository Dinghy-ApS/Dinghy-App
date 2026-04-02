// supabase/functions/connect-account-status/index.ts
// Retrieves the Stripe Connect account status for the authenticated mechanic
// and syncs charges_enabled to the providers table.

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

    const token = authHeader.slice(7).trim();
    const supabase = createClient(env.supabaseUrl, env.supabaseServiceRoleKey);

    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    const user = userData?.user;

    if (userErr || !user) {
      return json({ error: `Unauthorized: ${userErr?.message || "no user"}` }, 401);
    }

    const providerId = user.id;

    const { data: provider, error: pErr } = await supabase
      .from("providers")
      .select("profile_id, stripe_account_id")
      .eq("profile_id", providerId)
      .maybeSingle();

    if (pErr) return json({ error: `Provider lookup failed: ${pErr.message}` }, 500);

    if (!provider?.stripe_account_id) {
      return json({ charges_enabled: false, stripe_account_id: null });
    }

    const account = await stripe.accounts.retrieve(provider.stripe_account_id);
    const charges_enabled = account.charges_enabled ?? false;

    const { error: upErr } = await supabase
      .from("providers")
      .update({ charges_enabled })
      .eq("profile_id", providerId);

    if (upErr) {
      console.warn("Failed to sync charges_enabled:", upErr.message);
    }

    return json({ charges_enabled, stripe_account_id: provider.stripe_account_id });
  } catch (e: any) {
    return json({ error: String(e?.message || e) }, 500);
  }
});
