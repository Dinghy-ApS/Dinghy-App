// supabase/functions/send-service-request-completed-email/index.ts
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type WebhookPayload<T> = {
  type: "INSERT" | "UPDATE" | "DELETE";
  table: string;
  schema: string;
  record: T;
  old_record: T | null;
};

type ServiceRequestRow = {
  id: string;
  owner_id: string;
  status: string;
  title: string | null;
  completed_at: string | null;

  completion_email_sent_at: string | null;
  completion_email_message_id: string | null;
};

serve(async (req) => {
  try {
    // CORS preflight (ikke strengt nødvendigt for DB-webhooks, men harmless)
    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }

    if (req.method !== "POST") {
      return json(405, { ok: false, error: "Kun POST er tilladt." });
    }

    // ✅ Webhook Secret check (shared secret header)
    const WEBHOOK_SECRET = Deno.env.get("DB_WEBHOOK_SECRET") ?? "";
    const gotSecret = req.headers.get("x-webhook-secret") ?? "";

    if (!WEBHOOK_SECRET) {
      return json(500, { ok: false, error: "Mangler env: DB_WEBHOOK_SECRET" });
    }

    if (gotSecret !== WEBHOOK_SECRET) {
      return json(401, { ok: false, error: "Unauthorized webhook." });
    }

    // ✅ Env (fallbacks)
    const SUPABASE_URL =
      Deno.env.get("HARBORHUB_SUPABASE_URL") ??
      Deno.env.get("SUPABASE_URL") ??
      "";

    const SERVICE_ROLE_KEY =
      Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ??
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
      "";

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
    const RESEND_FROM =
      Deno.env.get("RESEND_FROM") ?? "HarborHub <support@harborhub.me>";

    if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !RESEND_API_KEY) {
      return json(500, {
        ok: false,
        error:
          "Mangler env: (HARBORHUB_SUPABASE_URL eller SUPABASE_URL) + (HARBORHUB_SUPABASE_SERVICE_ROLE_KEY eller SUPABASE_SERVICE_ROLE_KEY) + RESEND_API_KEY",
      });
    }

    // ✅ Admin client (bypasser RLS)
    const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      global: {
        headers: {
          apikey: SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    // Parse payload
    let payload: WebhookPayload<ServiceRequestRow>;
    try {
      payload = (await req.json()) as WebhookPayload<ServiceRequestRow>;
    } catch {
      return json(400, { ok: false, error: "Invalid JSON body." });
    }

    // Kun UPDATE giver mening her
    if (payload.type !== "UPDATE") {
      return json(200, { ok: true, ignored: "Not an UPDATE event." });
    }

    const sr = payload.record;
    const old = payload.old_record;

    if (!sr?.id) {
      return json(400, { ok: false, error: "Missing record.id in payload." });
    }

    // ✅ Kun transition: NOT completed -> completed
    const becameCompleted =
      sr.status === "completed" && old?.status !== "completed";

    if (!becameCompleted) {
      return json(200, {
        ok: true,
        ignored: "Status did not transition to completed.",
      });
    }

    // ✅ Never send twice (idempotency)
    if (sr.completion_email_sent_at) {
      return json(200, { ok: true, ignored: "Already emailed." });
    }

    // ------------------------------------------------------------
    // ✅ SUPER robust: atomisk “claim” (så kun 1 webhook sender mail)
    // Vi sætter completion_email_sent_at = now() først.
    // Hvis send fejler, nulstiller vi den igen.
    // ------------------------------------------------------------
    const nowIso = new Date().toISOString();

    const { data: claimed, error: claimErr } = await supabaseAdmin
      .from("service_requests")
      .update({ completion_email_sent_at: nowIso })
      .eq("id", sr.id)
      .is("completion_email_sent_at", null)
      .select("id")
      .maybeSingle();

    if (claimErr) {
      return json(500, {
        ok: false,
        error: "Could not claim email send lock.",
        claimErr,
      });
    }

    if (!claimed?.id) {
      return json(200, {
        ok: true,
        ignored: "Already claimed by another worker.",
      });
    }

    // Find owner info
    const { data: owner, error: ownerErr } = await supabaseAdmin
      .from("profiles")
      .select("email, full_name")
      .eq("id", sr.owner_id)
      .single();

    if (ownerErr || !owner?.email) {
      // rollback claim
      await supabaseAdmin
        .from("service_requests")
        .update({ completion_email_sent_at: null })
        .eq("id", sr.id);

      return json(500, {
        ok: false,
        error: "Owner email not found in profiles.",
        ownerErr,
      });
    }

    // Send mail via Resend
    const subject = "Din opgave er afsluttet ✅";
    const safeName = owner.full_name?.trim() || "😊";

    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.5">
        <h2>Hej ${safeName}</h2>
        <p>Din opgave er nu markeret som <b>afsluttet</b>.</p>
        ${sr.title ? `<p><b>Titel:</b> ${sr.title}</p>` : ""}
        <p><b>Service request ID:</b> ${sr.id}</p>
        <p>Tak fordi du bruger os!</p>
      </div>
    `;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: RESEND_FROM, // ✅ VERIFIED: HarborHub <support@harborhub.me>
        to: [owner.email],
        subject,
        html,
      }),
    });

    const resendBody = await resendRes.json().catch(() => ({}));

    if (!resendRes.ok) {
      // rollback claim (så den kan prøves igen)
      await supabaseAdmin
        .from("service_requests")
        .update({ completion_email_sent_at: null })
        .eq("id", sr.id);

      return json(502, {
        ok: false,
        error: "Resend failed",
        resendBody,
      });
    }

    // Gem message-id hvis Resend returnerer den (typisk: { id: "..." })
    const messageId = resendBody?.id ?? null;

    const { error: finalUpdErr } = await supabaseAdmin
      .from("service_requests")
      .update({ completion_email_message_id: messageId })
      .eq("id", sr.id);

    if (finalUpdErr) {
      // Mail er sendt, så vi failer ikke hårdt – men returnerer warning
      return json(200, {
        ok: true,
        sent: true,
        warning: "Mail sent, but could not store message_id.",
        messageId,
        finalUpdErr,
      });
    }

    return json(200, {
      ok: true,
      sent: true,
      to: owner.email,
      messageId,
    });
  } catch (e) {
    return json(500, { ok: false, error: String(e?.message || e) });
  }
});
