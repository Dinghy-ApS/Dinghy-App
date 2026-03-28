// supabase/functions/send-bid-accepted-email/index.ts
//
// DB-webhook: service_requests UPDATE
// Trigger: accepted_provider_id skifter fra null til en værdi (bud accepteret).
// Sender mail til mekanikeren om at hans bud er valgt.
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
  formatDateDa,
} from "../_shared/email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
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
  record: T;
  old_record: T | null;
};

type ServiceRequestRow = {
  id: string;
  owner_id: string;
  accepted_provider_id: string | null;
  provider_id: string | null;
  title: string | null;
  service_name: string | null;
  status: string;
  deadline_at: string | null;
  location: { label?: string } | null;
  payload: Record<string, unknown> | null;

  // idempotens
  bid_accepted_email_sent_at: string | null;
};

// ─── HTML-template ─────────────────────────────────────────────

function buildBidAcceptedEmail({
  providerName,
  ownerName,
  jobTitle,
  deadlineAt,
  locationLabel,
  jobId,
  services,
}: {
  providerName: string;
  ownerName: string;
  jobTitle: string;
  deadlineAt: string | null;
  locationLabel: string | null;
  jobId: string;
  services: string[];
}): string {
  const deadlineStr  = formatDateDa(deadlineAt);
  const servicesStr  = services.length > 0 ? services.join(", ") : "–";
  const refNumber    = jobId.slice(0, 8).toUpperCase();

  const body = `
    ${sectionHeading("Dit bud er valgt! 🎉", `Tillykke ${providerName}`)}

    ${infoBox(`<strong>${ownerName}</strong> har valgt dit bud og tildelt dig opgaven.`, "green")}

    ${receiptTable([
      { label: "Opgave",        value: jobTitle },
      { label: "Bådejer",       value: ownerName },
      { label: "Ydelser",       value: servicesStr },
      ...(deadlineAt ? [{ label: "Frist", value: deadlineStr }] : []),
      ...(locationLabel ? [{ label: "Lokation", value: locationLabel }] : []),
    ], "Opgavedetaljer")}

    ${divider()}

    ${bodyText("Log ind på Dinghy for at se alle detaljer, chatte med bådejeren og koordinere arbejdet.")}
    ${mutedText(`Referencenummer: ${refNumber}`)}
  `;

  return buildEmailHtml({
    previewText: `Dit bud er valgt — "${jobTitle}" er din!`,
    body,
  });
}

// ─── Handler ───────────────────────────────────────────────────

serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return json(405, { ok: false, error: "Kun POST er tilladt." });

    const WEBHOOK_SECRET = Deno.env.get("DB_WEBHOOK_SECRET") ?? "";
    const gotSecret      = req.headers.get("x-webhook-secret") ?? "";
    if (!WEBHOOK_SECRET) return json(500, { ok: false, error: "Mangler env: DB_WEBHOOK_SECRET" });
    if (gotSecret !== WEBHOOK_SECRET) return json(401, { ok: false, error: "Unauthorized webhook." });

    const SUPABASE_URL     = Deno.env.get("HARBORHUB_SUPABASE_URL") ?? Deno.env.get("SUPABASE_URL") ?? "";
    const SERVICE_ROLE_KEY = Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const RESEND_API_KEY   = Deno.env.get("RESEND_API_KEY") ?? "";

    if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !RESEND_API_KEY) {
      return json(500, { ok: false, error: "Mangler env-variabler." });
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      global: { headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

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

    if (!sr?.id) return json(400, { ok: false, error: "Missing record.id." });

    // ✅ Kun ved transition: null → accepteret provider
    const providerId = sr.accepted_provider_id ?? sr.provider_id ?? null;
    const wasAccepted =
      !!providerId &&
      !old?.accepted_provider_id &&
      !old?.provider_id;

    if (!wasAccepted) {
      return json(200, { ok: true, ignored: "No accepted_provider_id transition." });
    }

    // ✅ Idempotens
    if (sr.bid_accepted_email_sent_at) {
      return json(200, { ok: true, ignored: "Already emailed." });
    }

    const nowIso = new Date().toISOString();
    const { data: claimed } = await supabaseAdmin
      .from("service_requests")
      .update({ bid_accepted_email_sent_at: nowIso })
      .eq("id", sr.id)
      .is("bid_accepted_email_sent_at", null)
      .select("id")
      .maybeSingle();

    if (!claimed?.id) return json(200, { ok: true, ignored: "Already claimed by another worker." });

    // Hent provider-email
    const { data: provider, error: provErr } = await supabaseAdmin
      .from("profiles")
      .select("email, full_name")
      .eq("id", providerId)
      .single();

    if (provErr || !provider?.email) {
      await supabaseAdmin.from("service_requests").update({ bid_accepted_email_sent_at: null }).eq("id", sr.id);
      return json(500, { ok: false, error: "Provider email not found." });
    }

    // Hent owner-navn
    let ownerName = "Bådejeren";
    const { data: ownerProfile } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", sr.owner_id)
      .maybeSingle();
    const on = String(ownerProfile?.full_name || "").trim();
    if (on) ownerName = on;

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

    // Lokation
    const locationLabel = String(sr.location?.label || (sr.payload as any)?.location?.label || "").trim() || null;

    const providerName = String(provider.full_name || "").trim() || "Hej";
    const jobTitle     = sr.title || sr.service_name || "En opgave";

    const html = buildBidAcceptedEmail({
      providerName,
      ownerName,
      jobTitle,
      deadlineAt:    sr.deadline_at ?? null,
      locationLabel,
      jobId:         sr.id,
      services,
    });

    const result = await sendEmail({
      to:           provider.email,
      subject:      `Dit bud er valgt — "${jobTitle}"`,
      html,
      resendApiKey: RESEND_API_KEY,
    });

    if (!result.ok) {
      await supabaseAdmin.from("service_requests").update({ bid_accepted_email_sent_at: null }).eq("id", sr.id);
      return json(502, { ok: false, error: "Resend failed", detail: result.error });
    }

    return json(200, { ok: true, sent: true, to: provider.email, messageId: result.id });

  } catch (e) {
    return json(500, { ok: false, error: String((e as any)?.message || e) });
  }
});
