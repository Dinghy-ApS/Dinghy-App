// supabase/functions/connect-account-link/index.ts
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


    const body = await req.json().catch(() => ({}));
    const { return_url, refresh_url } = body || {};

    if (!return_url || !refresh_url) {
      return json({ error: "Missing return_url or refresh_url" }, 400);
    }

    const providerId = user.id;

    const { data: provider, error: pErr } = await supabase
      .from("providers")
      .select("stripe_account_id")
      .eq("profile_id", providerId)
      .maybeSingle();

    if (pErr) return json({ error: `Provider lookup failed: ${pErr.message}` }, 500);

    if (!provider?.stripe_account_id) {
      return json(
        { error: "Provider missing stripe_account_id. Call connect-create-account first." },
        400
      );
    }

    const link = await stripe.accountLinks.create({
      account: provider.stripe_account_id,
      refresh_url,
      return_url,
      type: "account_onboarding",
    });

    return json({ url: link.url });
  } catch (e: any) {
    return json({ error: String(e?.message || e) }, 500);
  }
});
