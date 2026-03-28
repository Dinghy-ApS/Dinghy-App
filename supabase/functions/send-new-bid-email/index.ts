// supabase/functions/send-new-bid-email/index.ts
//
// DB-webhook: bids INSERT
// Sender mail til bådejeren når en mekaniker afgiver nyt bud på opgaven.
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

type BidRow = {
  id: string;
  service_request_id: string;
  provider_id: string;
  price: number | null;
  price_type?: string | null;
  message: string | null;
  status: string;
};

// ─── HTML-template ─────────────────────────────────────────────

function buildNewBidEmail({
  ownerName,
  jobTitle,
  providerName,
  price,
  priceType,
  message,
  bidId,
}: {
  ownerName: string;
  jobTitle: string;
  providerName: string;
  price: number | null;
  priceType: string | null;
  message: string | null;
  bidId: string;
}): string {
  const priceLabel = priceType === "hourly" ? "Timepris" : "Fast pris";
  // price i bids-tabellen er i hele kroner (ikke ører)
  const priceStr = price != null && Number.isFinite(price)
    ? `${new Intl.NumberFormat("da-DK").format(price)} kr.`
    : "–";

  const body = `
    ${sectionHeading("Nyt bud på din opgave 📬", `Hej ${ownerName}`)}

    ${infoBox(`<strong>${providerName}</strong> har afgivet et bud på din opgave.`, "blue")}

    ${receiptTable([
      { label: "Opgave",       value: jobTitle },
      { label: "Mekaniker",    value: providerName },
      { label: priceLabel,     value: priceStr, bold: true },
    ], "Buddetaljer")}

    ${message ? `
      ${divider()}
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#64748b;">Besked fra mekanikeren</p>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#0f172a;background:#f8fafc;border-radius:8px;padding:12px 16px;border:1px solid #e2e8f0;">${message}</p>
    ` : ""}

    ${divider()}

    ${bodyText("Log ind på Dinghy for at se hele buddet og sammenligne med andre bud.")}
    ${mutedText(`Reference: bud-ID ${bidId.slice(0, 8).toUpperCase()}`)}
  `;

  return buildEmailHtml({
    previewText: `${providerName} har afgivet et bud på "${jobTitle}"`,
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

    let payload: WebhookPayload<BidRow>;
    try {
      payload = (await req.json()) as WebhookPayload<BidRow>;
    } catch {
      return json(400, { ok: false, error: "Invalid JSON body." });
    }

    // Kun INSERT er relevant
    if (payload.type !== "INSERT") {
      return json(200, { ok: true, ignored: "Not an INSERT event." });
    }

    const bid = payload.record;
    if (!bid?.id || !bid?.service_request_id) {
      return json(400, { ok: false, error: "Missing bid.id or service_request_id." });
    }

    // Idempotens: send ikke igen for samme bud
    const { data: existingEmail } = await supabaseAdmin
      .from("notifications")
      .select("id")
      .eq("type", "new_bid_email")
      .eq("data->>bid_id", bid.id)
      .maybeSingle();

    if (existingEmail?.id) return json(200, { ok: true, ignored: "Already emailed for this bid." });

    // Hent service request + owner
    const { data: sr, error: srErr } = await supabaseAdmin
      .from("service_requests")
      .select("id, owner_id, title, service_name, status")
      .eq("id", bid.service_request_id)
      .single();

    if (srErr || !sr) return json(404, { ok: false, error: "Service request not found." });

    // Send kun på åbne opgaver
    if (sr.status !== "open") {
      return json(200, { ok: true, ignored: `Service request status is '${sr.status}', not open.` });
    }

    const { data: owner, error: ownerErr } = await supabaseAdmin
      .from("profiles")
      .select("email, full_name")
      .eq("id", sr.owner_id)
      .single();

    if (ownerErr || !owner?.email) return json(500, { ok: false, error: "Owner not found." });

    // Hent mekaniker-navn
    let providerName = "En mekaniker";
    const { data: provProfile } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", bid.provider_id)
      .maybeSingle();
    const pName = String(provProfile?.full_name || "").trim();
    if (pName) providerName = pName;

    // Hent evt. price_type fra providers/bids extended data
    const { data: bidExtended } = await supabaseAdmin
      .from("bids")
      .select("price_type, message")
      .eq("id", bid.id)
      .maybeSingle();

    const priceType = bidExtended?.price_type ?? bid.price_type ?? null;
    const message   = bidExtended?.message    ?? bid.message    ?? null;

    // Marker som emailet (idempotens-record)
    await supabaseAdmin.from("notifications").insert({
      user_id: sr.owner_id,
      type:    "new_bid_email",
      title:   "Nyt bud-email sendt",
      body:    `Bud fra ${providerName}`,
      data:    { bid_id: bid.id, service_request_id: sr.id },
    }).select("id").maybeSingle();

    const ownerName = String(owner.full_name || "").trim() || "Hej";
    const jobTitle  = sr.title || sr.service_name || "Din opgave";

    const html = buildNewBidEmail({
      ownerName,
      jobTitle,
      providerName,
      price:     bid.price,
      priceType: priceType ?? null,
      message:   message ?? null,
      bidId:     bid.id,
    });

    const result = await sendEmail({
      to:           owner.email,
      subject:      `Nyt bud på "${jobTitle}"`,
      html,
      resendApiKey: RESEND_API_KEY,
    });

    if (!result.ok) return json(502, { ok: false, error: "Resend failed", detail: result.error });

    return json(200, { ok: true, sent: true, to: owner.email, messageId: result.id });

  } catch (e) {
    return json(500, { ok: false, error: String((e as any)?.message || e) });
  }
});
