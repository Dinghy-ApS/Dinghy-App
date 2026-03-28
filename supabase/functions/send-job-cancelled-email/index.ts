// supabase/functions/send-job-cancelled-email/index.ts
//
// DB-webhook: service_requests UPDATE
// Trigger: status skifter til "cancelled".
// Sender mail til bådejeren — og til mekanikeren hvis én var tildelt.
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

  // idempotens
  cancellation_email_sent_at: string | null;
};

// ─── HTML-templates ────────────────────────────────────────────

function buildCancelledEmailOwner({
  ownerName,
  jobTitle,
  jobId,
}: {
  ownerName: string;
  jobTitle: string;
  jobId: string;
}): string {
  const body = `
    ${sectionHeading("Opgave annulleret", `Hej ${ownerName}`)}

    ${infoBox("Din opgave er nu annulleret.", "red")}

    ${receiptTable([
      { label: "Opgave",          value: jobTitle },
      { label: "Referencenummer", value: jobId.slice(0, 8).toUpperCase() },
    ], "Detaljer")}

    ${divider()}

    ${bodyText("Du kan til enhver tid oprette en ny opgave på Dinghy.")}
    ${mutedText("Har du brug for hjælp? Svar på denne mail — vi er klar til at hjælpe.")}
  `;

  return buildEmailHtml({
    previewText: `Din opgave "${jobTitle}" er annulleret`,
    body,
  });
}

function buildCancelledEmailProvider({
  providerName,
  ownerName,
  jobTitle,
  jobId,
}: {
  providerName: string;
  ownerName: string;
  jobTitle: string;
  jobId: string;
}): string {
  const body = `
    ${sectionHeading("Opgave annulleret", `Hej ${providerName}`)}

    ${infoBox(`Opgaven fra <strong>${ownerName}</strong> er blevet annulleret.`, "red")}

    ${receiptTable([
      { label: "Opgave",          value: jobTitle },
      { label: "Bådejer",         value: ownerName },
      { label: "Referencenummer", value: jobId.slice(0, 8).toUpperCase() },
    ], "Detaljer")}

    ${divider()}

    ${bodyText("Annulleringen er ikke relateret til din indsats — find nye opgaver på Dinghy-feed'et.")}
    ${mutedText("Har du spørgsmål? Svar på denne mail.")}
  `;

  return buildEmailHtml({
    previewText: `Opgaven "${jobTitle}" fra ${ownerName} er annulleret`,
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

    // ✅ Kun ved overgang til "cancelled"
    const becameCancelled = sr.status === "cancelled" && old?.status !== "cancelled";
    if (!becameCancelled) {
      return json(200, { ok: true, ignored: "Status did not transition to cancelled." });
    }

    // ✅ Idempotens
    if (sr.cancellation_email_sent_at) {
      return json(200, { ok: true, ignored: "Already emailed." });
    }

    const nowIso = new Date().toISOString();
    const { data: claimed } = await supabaseAdmin
      .from("service_requests")
      .update({ cancellation_email_sent_at: nowIso })
      .eq("id", sr.id)
      .is("cancellation_email_sent_at", null)
      .select("id")
      .maybeSingle();

    if (!claimed?.id) return json(200, { ok: true, ignored: "Already claimed by another worker." });

    const jobTitle = sr.title || sr.service_name || "Din opgave";

    // Hent owner
    const { data: owner } = await supabaseAdmin
      .from("profiles")
      .select("email, full_name")
      .eq("id", sr.owner_id)
      .single();

    const providerId = sr.accepted_provider_id ?? sr.provider_id ?? null;

    // Hent provider (kan være null hvis ingen var tildelt)
    let providerProfile: { email: string; full_name: string | null } | null = null;
    if (providerId) {
      const { data } = await supabaseAdmin
        .from("profiles")
        .select("email, full_name")
        .eq("id", providerId)
        .maybeSingle();
      providerProfile = data ?? null;
    }

    const results: Array<{ role: string; ok: boolean; to?: string; error?: unknown }> = [];

    // Send til bådejer
    if (owner?.email) {
      const ownerName = String(owner.full_name || "").trim() || "Hej";
      const html = buildCancelledEmailOwner({ ownerName, jobTitle, jobId: sr.id });

      const res = await sendEmail({
        to:           owner.email,
        subject:      `Din opgave er annulleret — "${jobTitle}"`,
        html,
        resendApiKey: RESEND_API_KEY,
      });
      results.push({ role: "owner", ok: res.ok, to: owner.email, error: res.error });
    }

    // Send til mekaniker (kun hvis én var tildelt)
    if (providerProfile?.email) {
      const providerName = String(providerProfile.full_name || "").trim() || "Hej";
      const ownerName    = String(owner?.full_name || "Bådejeren").trim();
      const html = buildCancelledEmailProvider({ providerName, ownerName, jobTitle, jobId: sr.id });

      const res = await sendEmail({
        to:           providerProfile.email,
        subject:      `Opgave annulleret — "${jobTitle}"`,
        html,
        resendApiKey: RESEND_API_KEY,
      });
      results.push({ role: "provider", ok: res.ok, to: providerProfile.email, error: res.error });
    }

    return json(200, { ok: true, sent: true, results });

  } catch (e) {
    return json(500, { ok: false, error: String((e as any)?.message || e) });
  }
});
