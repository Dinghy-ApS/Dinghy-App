// supabase/functions/send-service-request-completed-email/index.ts
//
// DB-webhook: service_requests UPDATE  →  status transitions to "paid"
// Sender kvitteringsmail til bådejeren efter bekræftet betaling.
//
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import {
  sendEmail,
  buildEmailHtml,
  sectionHeading,
  receiptTable,
  infoBox,
  bodyText,
  mutedText,
  divider,
  formatAmountDkk,
  formatDateDa,
} from "../_shared/email.ts";

const EXPO_PUSH_URL  = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK = 100;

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
  paid_at: string | null;
  payment: {
    grossAmount?: number | null;
    currency?: string | null;
    paymentIntentId?: string | null;
    succeededAt?: string | null;
  } | null;
  payload: Record<string, unknown> | null;

  // idempotency
  completion_email_sent_at: string | null;
  completion_email_message_id: string | null;
};

// ─── Push-notifikation ved "completed" (samme logik som før) ───

async function ensureOwnerCompletedNotification({
  supabaseAdmin,
  sr,
}: {
  supabaseAdmin: ReturnType<typeof createClient>;
  sr: ServiceRequestRow;
}) {
  const completedKey = String(sr.completed_at || sr.paid_at || "").trim() || "completed";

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

  if (existingNotif?.id) return { ok: true, deduped: true, notification_id: existingNotif.id };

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

  const notifTitle = "Din opgave er afsluttet og betalt";
  const notifBody  = `${providerName} har afsluttet "${requestTitle}" og betaling er bekræftet.`;

  const { data: notifRow, error: notifErr } = await supabaseAdmin
    .from("notifications")
    .insert({
      user_id: sr.owner_id,
      type: "job_completed",
      title: notifTitle,
      body: notifBody,
      data: { job_id: sr.id, service_request_id: sr.id, provider_id: providerId, completed_at: completedKey },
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
    await supabaseAdmin.from("notifications")
      .update({ status: "failed", error: tokenErr.message, sent_at: new Date().toISOString() })
      .eq("id", notificationId);
    return { ok: false, step: "token_lookup", notification_id: notificationId, error: tokenErr.message };
  }

  const tokens = (tokenRows || [])
    .map((r: any) => String(r?.token || "").trim())
    .filter((t: string) => t.startsWith("ExponentPushToken"));

  if (!tokens.length) {
    await supabaseAdmin.from("notifications")
      .update({ status: "failed", error: "No push tokens", sent_at: new Date().toISOString() })
      .eq("id", notificationId);
    return { ok: true, notification_id: notificationId, push: { ok: false, reason: "No push tokens" } };
  }

  const messages = tokens.map((to) => ({
    to,
    sound: "default",
    title: notifTitle,
    body: notifBody,
    data: { type: "job_completed", job_id: sr.id, notification_id: notificationId },
  }));

  let okCount = 0, failCount = 0;
  const failures: unknown[] = [];

  for (const batch of chunk(messages, EXPO_MAX_CHUNK)) {
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "Accept-Encoding": "gzip, deflate" },
      body: JSON.stringify(batch),
    });
    const data = await res.json().catch(() => ({}));
    for (const item of (data?.data ?? []) as any[]) {
      if (item?.status === "ok") okCount++;
      else { failCount++; failures.push(item); }
    }
    if (!res.ok) failCount += Math.max(0, batch.length - (data?.data?.length ?? 0));
  }

  const pushStatus = failCount === 0 ? "sent" : okCount > 0 ? "partial" : "failed";
  await supabaseAdmin.from("notifications")
    .update({ status: pushStatus, error: failCount > 0 ? JSON.stringify(failures.slice(0, 5)) : null, sent_at: new Date().toISOString() })
    .eq("id", notificationId);

  return { ok: true, notification_id: notificationId, push: { sent: okCount, failed: failCount } };
}

// ─── HTML-template ─────────────────────────────────────────────

function buildReceiptEmail({
  ownerName,
  jobTitle,
  providerName,
  paidAt,
  grossAmount,
  currency,
  jobId,
  services,
}: {
  ownerName: string;
  jobTitle: string;
  providerName: string;
  paidAt: string | null;
  grossAmount: number | null;
  currency: string;
  jobId: string;
  services: string[];
}): string {
  const amountStr    = formatAmountDkk(grossAmount, currency);
  const dateStr      = formatDateDa(paidAt);
  const refNumber    = jobId.slice(0, 8).toUpperCase();
  const servicesStr  = services.length > 0 ? services.join(", ") : "–";

  const body = `
    ${sectionHeading("Betaling bekræftet ✓", `Hej ${ownerName} — her er din kvittering.`)}

    ${infoBox(`Betalingen på <strong>${amountStr}</strong> er gennemført.`, "green")}

    ${receiptTable([
      { label: "Opgave",       value: jobTitle || "–" },
      { label: "Mekaniker",    value: providerName },
      { label: "Dato",         value: dateStr },
      { label: "Ydelser",      value: servicesStr },
    ], "Opgavedetaljer")}

    ${receiptTable([
      { label: "Beløb i alt",  value: amountStr, bold: true, accent: true },
    ], "Betaling")}

    ${divider()}

    ${mutedText(`Referencenummer: <strong>${refNumber}</strong>`)}
    ${mutedText("Gem denne mail som kvittering for din betaling.")}

    ${divider()}

    ${bodyText("Tak fordi du bruger Dinghy — vi håber du er tilfreds med arbejdet! 🚢")}
    ${mutedText("Har du spørgsmål til opgaven eller betalingen? Svar direkte på denne mail.")}
  `;

  return buildEmailHtml({
    previewText: `Betaling bekræftet — ${amountStr} · ${jobTitle || "Din opgave"}`,
    body,
  });
}

// ─── Handler ───────────────────────────────────────────────────

serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return json(405, { ok: false, error: "Kun POST er tilladt." });

    // Webhook-secret
    const WEBHOOK_SECRET = Deno.env.get("DB_WEBHOOK_SECRET") ?? "";
    const gotSecret      = req.headers.get("x-webhook-secret") ?? "";
    if (!WEBHOOK_SECRET) return json(500, { ok: false, error: "Mangler env: DB_WEBHOOK_SECRET" });
    if (gotSecret !== WEBHOOK_SECRET) return json(401, { ok: false, error: "Unauthorized webhook." });

    // Env
    const SUPABASE_URL       = Deno.env.get("HARBORHUB_SUPABASE_URL") ?? Deno.env.get("SUPABASE_URL") ?? "";
    const SERVICE_ROLE_KEY   = Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const RESEND_API_KEY     = Deno.env.get("RESEND_API_KEY") ?? "";

    if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !RESEND_API_KEY) {
      return json(500, { ok: false, error: "Mangler env: SUPABASE_URL + SERVICE_ROLE_KEY + RESEND_API_KEY" });
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      global: { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    // Parse payload
    let payload: WebhookPayload<ServiceRequestRow>;
    try {
      payload = (await req.json()) as WebhookPayload<ServiceRequestRow>;
    } catch {
      return json(400, { ok: false, error: "Invalid JSON body." });
    }

    if (payload.type !== "UPDATE") {
      return json(200, { ok: true, ignored: "Not an UPDATE event." });
    }

    const sr  = payload.record;
    const old = payload.old_record;

    if (!sr?.id) return json(400, { ok: false, error: "Missing record.id in payload." });

    // ✅ Trigger kun ved paid-transition (bekræftet betaling)
    const becamePaid = sr.status === "paid" && old?.status !== "paid";
    if (!becamePaid) {
      return json(200, { ok: true, ignored: "Status did not transition to paid." });
    }

    // ✅ Idempotens: send aldrig to gange
    if (sr.completion_email_sent_at) {
      return json(200, { ok: true, ignored: "Already emailed." });
    }

    // ✅ Atomisk claim (forhindrer race conditions)
    const nowIso = new Date().toISOString();
    const { data: claimed, error: claimErr } = await supabaseAdmin
      .from("service_requests")
      .update({ completion_email_sent_at: nowIso })
      .eq("id", sr.id)
      .is("completion_email_sent_at", null)
      .select("id")
      .maybeSingle();

    if (claimErr)       return json(500, { ok: false, error: "Could not claim email send lock.", claimErr });
    if (!claimed?.id)   return json(200, { ok: true, ignored: "Already claimed by another worker." });

    // Push-notifikation (best-effort)
    let notificationResult: unknown = null;
    try {
      notificationResult = await ensureOwnerCompletedNotification({ supabaseAdmin, sr });
    } catch (e) {
      notificationResult = { ok: false, step: "notification_unhandled", error: String(e) };
    }

    // Hent ejer
    const { data: owner, error: ownerErr } = await supabaseAdmin
      .from("profiles")
      .select("email, full_name")
      .eq("id", sr.owner_id)
      .single();

    if (ownerErr || !owner?.email) {
      await supabaseAdmin.from("service_requests").update({ completion_email_sent_at: null }).eq("id", sr.id);
      return json(500, { ok: false, error: "Owner email not found in profiles.", ownerErr });
    }

    // Hent mekaniker-navn
    const providerId = sr.accepted_provider_id ?? sr.provider_id ?? null;
    let providerName = "Din mekaniker";
    if (providerId) {
      const { data: provProfile } = await supabaseAdmin
        .from("profiles")
        .select("full_name")
        .eq("id", providerId)
        .maybeSingle();
      const name = String(provProfile?.full_name || "").trim();
      if (name) providerName = name;
    }

    // Hent ydelser fra payload
    const services: string[] = [];
    try {
      const payloadServices = (sr.payload as any)?.services ?? (sr.payload as any)?.selectedServices ?? [];
      if (Array.isArray(payloadServices)) {
        for (const s of payloadServices) {
          const n = String(s?.name || s || "").trim();
          if (n) services.push(n);
        }
      }
    } catch { /* ignorér */ }

    // Byg og send mail
    const ownerName  = String(owner.full_name || "").trim() || "Hej";
    const grossAmount = sr.payment?.grossAmount ?? null;
    const currency    = sr.payment?.currency ?? "dkk";
    const paidAt      = sr.paid_at ?? sr.payment?.succeededAt ?? null;

    const html = buildReceiptEmail({
      ownerName,
      jobTitle:     sr.title || sr.service_name || "Din opgave",
      providerName,
      paidAt,
      grossAmount,
      currency,
      jobId:        sr.id,
      services,
    });

    const result = await sendEmail({
      to:           owner.email,
      subject:      "Din kvittering fra Dinghy 🧾",
      html,
      resendApiKey: RESEND_API_KEY,
    });

    if (!result.ok) {
      // Rollback claim så den kan prøves igen
      await supabaseAdmin.from("service_requests").update({ completion_email_sent_at: null }).eq("id", sr.id);
      return json(502, { ok: false, error: "Resend failed", detail: result.error });
    }

    // Gem message-id
    const { error: finalUpdErr } = await supabaseAdmin
      .from("service_requests")
      .update({ completion_email_message_id: result.id ?? null })
      .eq("id", sr.id);

    if (finalUpdErr) {
      return json(200, { ok: true, sent: true, warning: "Mail sent, but could not store message_id.", messageId: result.id, finalUpdErr });
    }

    return json(200, { ok: true, sent: true, to: owner.email, messageId: result.id, notification: notificationResult });

  } catch (e) {
    return json(500, { ok: false, error: String((e as any)?.message || e) });
  }
});
