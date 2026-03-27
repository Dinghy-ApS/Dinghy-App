// supabase/functions/send-service-request-completed-email/index.ts
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK = 100;
const COMPLETION_EMAIL_FROM = "Dinghy <support@dinghy.dk>";
const COMPLETION_EMAIL_REPLY_TO = "support.dinghy@gmail.com";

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

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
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
  provider_id: string | null;
  accepted_provider_id: string | null;
  service_name: string | null;
  status: string;
  title: string | null;
  completed_at: string | null;

  completion_email_sent_at: string | null;
  completion_email_message_id: string | null;
};

async function ensureOwnerCompletedNotification({
  supabaseAdmin,
  sr,
}: {
  supabaseAdmin: ReturnType<typeof createClient>;
  sr: ServiceRequestRow;
}) {
  const completedKey = String(sr.completed_at || "").trim() || "completed";

  const { data: existingNotif } = await supabaseAdmin
    .from("notifications")
    .select("id")
    .eq("user_id", sr.owner_id)
    .eq("type", "job_completed")
    .eq("data->>job_id", String(sr.id))
    .eq("data->>completed_at", completedKey)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingNotif?.id) {
    return { ok: true, deduped: true, notification_id: existingNotif.id };
  }

  const providerId = sr.accepted_provider_id ?? sr.provider_id ?? null;
  const requestTitle = String(sr.service_name || sr.title || "din opgave").trim();

  let providerName = "Mekanikeren";
  if (providerId) {
    const { data: providerProfile } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", providerId)
      .maybeSingle();
    const fromProfile = String(providerProfile?.full_name || "").trim();
    if (fromProfile) providerName = fromProfile;
  }

  const notifTitle = "Din opgave er afsluttet";
  const notifBody = `${providerName} har afsluttet og dokumenteret "${requestTitle}".`;

  const { data: notifRow, error: notifErr } = await supabaseAdmin
    .from("notifications")
    .insert({
      user_id: sr.owner_id,
      type: "job_completed",
      title: notifTitle,
      body: notifBody,
      data: {
        job_id: sr.id,
        service_request_id: sr.id,
        provider_id: providerId,
        completed_at: completedKey,
      },
    })
    .select("id")
    .single();

  if (notifErr || !notifRow?.id) {
    return { ok: false, step: "insert_notification", error: notifErr?.message || "Notification insert failed" };
  }

  const notificationId = notifRow.id;

  const { data: tokenRows, error: tokenErr } = await supabaseAdmin
    .from("push_tokens")
    .select("token")
    .eq("user_id", sr.owner_id)
    .eq("enabled", true);

  if (tokenErr) {
    await supabaseAdmin
      .from("notifications")
      .update({
        status: "failed",
        error: tokenErr.message || "Kunne ikke hente push tokens",
        sent_at: new Date().toISOString(),
      })
      .eq("id", notificationId);

    return { ok: false, step: "token_lookup", notification_id: notificationId, error: tokenErr.message };
  }

  const tokens = (tokenRows || [])
    .map((r: any) => String(r?.token || "").trim())
    .filter((t: string) => t.startsWith("ExponentPushToken"));

  if (!tokens.length) {
    await supabaseAdmin
      .from("notifications")
      .update({
        status: "failed",
        error: "No push tokens",
        sent_at: new Date().toISOString(),
      })
      .eq("id", notificationId);

    return { ok: true, notification_id: notificationId, push: { ok: false, reason: "No push tokens" } };
  }

  const messages = tokens.map((to) => ({
    to,
    sound: "default",
    title: notifTitle,
    body: notifBody,
    data: {
      type: "job_completed",
      job_id: sr.id,
      notification_id: notificationId,
    },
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

    const data = await res.json().catch(() => ({}));
    const dataArr: any[] = data?.data ?? [];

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

  const status = failCount === 0 ? "sent" : okCount > 0 ? "partial" : "failed";
  const errMsg = failCount > 0 ? JSON.stringify(failures.slice(0, 5)) : null;

  await supabaseAdmin
    .from("notifications")
    .update({
      status,
      error: errMsg,
      sent_at: new Date().toISOString(),
    })
    .eq("id", notificationId);

  return {
    ok: true,
    notification_id: notificationId,
    push: { sent: okCount, failed: failCount, failures: failures.slice(0, 5) },
  };
}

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

    // Opret owner-notifikation ved completed (best-effort, må ikke blokere email-flow).
    let notificationResult: unknown = null;
    try {
      notificationResult = await ensureOwnerCompletedNotification({
        supabaseAdmin,
        sr,
      });
    } catch (e) {
      notificationResult = { ok: false, step: "notification_unhandled", error: String(e) };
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
        from: COMPLETION_EMAIL_FROM,
        to: [owner.email],
        subject,
        html,
        replyTo: COMPLETION_EMAIL_REPLY_TO,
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
      notification: notificationResult,
    });
  } catch (e) {
    return json(500, { ok: false, error: String(e?.message || e) });
  }
});
