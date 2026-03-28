// supabase/functions/detect-bypass/index.ts
// Trigges via DB webhook på conversation_messages INSERT.
// Checker beskedens tekst for bypass-keywords, logger i bypass_alerts
// og sender notifikationsmail til support.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  buildEmailHtml,
  sectionHeading,
  receiptTable,
  infoBox,
  divider,
  bodyText,
  sendEmail,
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
  type?: "INSERT" | "UPDATE" | "DELETE";
  record?: T;
  old_record?: T | null;
};

type MessageRow = {
  id?: string;
  conversation_id?: string;
  sender_id?: string;
  text?: string | null;
  created_at?: string | null;
};

// ─── Bypass-keyword logik (spejler constants/bypassKeywords.js) ───────────────
const BYPASS_KEYWORDS = [
  "mobilepay", "mobile pay", " mp ",
  "bankoverførsel", "bank overførsel",
  "kontonummer", "konto nr", "kontonr",
  "swipp", "swipe",
  "cash", "kontant", "kontanter",
  "faktura", "send faktura", "sender faktura",
  "gå udenom", "uden om appen", "uden om dinghy",
  "uden om platformen", "ikke via appen",
  "betal mig direkte", "betal direkte",
  "send pengene", "overfør pengene",
  "mit nummer er", "ring til mig",
  "skriv til mig på", "kontakt mig på",
];

function getMatchedKeywords(text: string): string[] {
  const lower = text.toLowerCase();
  return BYPASS_KEYWORDS.filter((kw) => lower.includes(kw));
}

// ─── Udtrækker tekstindhold fra besked-payload (JSON eller plain string) ──────
function extractText(raw: string): string {
  if (!raw) return "";
  const s = raw.trim();
  if (s.startsWith("{") && s.endsWith("}")) {
    try {
      const parsed = JSON.parse(s);
      return typeof parsed?.text === "string" ? parsed.text : "";
    } catch {
      // ikke valid JSON — brug raw
    }
  }
  return s;
}

// ─── Dansk tidspunkt ──────────────────────────────────────────────────────────
function formatDanishTime(isoString: string): string {
  return new Intl.DateTimeFormat("da-DK", {
    timeZone: "Europe/Copenhagen",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoString));
}

// ─── Mail-body ────────────────────────────────────────────────────────────────
function buildAlertEmail(opts: {
  senderName: string;
  senderId: string;
  message: string;
  matched: string[];
  requestId: string | null;
  conversationId: string;
  createdAt: string;
}): string {
  const body = [
    sectionHeading("⚠️ Mulig omgåelse detekteret", "En bruger har sendt en besked med mistænkelige ord"),
    infoBox(`"${opts.message}"`, "red"),
    receiptTable(
      [
        { label: "Afsender", value: `${opts.senderName} (${opts.senderId})` },
        { label: "Matchede ord", value: opts.matched.join(", ") },
        { label: "Samtale ID", value: opts.conversationId },
        { label: "Opgave ID", value: opts.requestId ?? "–" },
        { label: "Tidspunkt", value: formatDanishTime(opts.createdAt) },
      ],
      "Detaljer"
    ),
    divider(),
    bodyText(
      `<a href="https://dinghy.dk/admin" style="color:#0a84ff;font-weight:700;">Åbn admin panel →</a>`
    ),
  ].join("");

  return buildEmailHtml({
    previewText: `Mulig omgåelse: "${opts.message.slice(0, 60)}"`,
    body,
  });
}

// ─── Handler ──────────────────────────────────────────────────────────────────
serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return json(405, { ok: false, error: "Kun POST er tilladt." });

    const webhookSecret = Deno.env.get("DB_WEBHOOK_SECRET") ?? "";
    const gotSecret = req.headers.get("x-webhook-secret") ?? "";
    if (!webhookSecret) return json(500, { ok: false, error: "Mangler env: DB_WEBHOOK_SECRET" });
    if (gotSecret !== webhookSecret) return json(401, { ok: false, error: "Unauthorized webhook." });

    const supabaseUrl =
      Deno.env.get("HARBORHUB_SUPABASE_URL") ?? Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey =
      Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ??
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
      "";
    const resendApiKey = Deno.env.get("RESEND_API_KEY") ?? "";

    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, { ok: false, error: "Mangler env-variabler." });
    }

    const payload = (await req.json().catch(() => ({}))) as WebhookPayload<MessageRow> | MessageRow;

    // DB webhook sender { type: "INSERT", table: "...", record: {...}, ... }
    const record = payload?.record ?? payload;

    const messageId: string = record?.id;
    const conversationId: string = record?.conversation_id;
    const senderId: string = record?.sender_id;
    const rawText: string = record?.text ?? "";
    const createdAt: string = record?.created_at ?? new Date().toISOString();

    if (!messageId || !conversationId || !senderId) {
      return json(200, { skipped: "missing fields" });
    }

    const messageText = extractText(rawText);
    const matched = getMatchedKeywords(messageText);

    if (matched.length === 0) {
      return json(200, { ok: true, bypass: false });
    }

    // ── Supabase service-role client ───────────────────────────────────────────
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: existingAlert } = await supabase
      .from("bypass_alerts")
      .select("id")
      .eq("message_id", messageId)
      .maybeSingle();

    if (existingAlert?.id) {
      return json(200, { ok: true, bypass: true, duplicate: true, matched });
    }

    // ── Find conversation → service_request_id og sendernavn ──────────────────
    const [{ data: conv }, { data: profile }, { data: provider }, { data: owner }] =
      await Promise.all([
        supabase.from("conversations").select("service_request_id").eq("id", conversationId).maybeSingle(),
        supabase.from("profiles").select("full_name").eq("id", senderId).maybeSingle(),
        supabase.from("providers").select("company_name").eq("profile_id", senderId).maybeSingle(),
        supabase.from("owners").select("org_name").eq("profile_id", senderId).maybeSingle(),
      ]);

    const requestId: string | null = conv?.service_request_id ?? null;
    const senderName: string =
      String(profile?.full_name || provider?.company_name || owner?.org_name || senderId).trim() || senderId;

    // ── Log i bypass_alerts ───────────────────────────────────────────────────
    const { error: insertErr } = await supabase.from("bypass_alerts").insert({
      message_id: messageId,
      conversation_id: conversationId,
      request_id: requestId,
      sender_id: senderId,
      message_content: messageText,
      matched_keywords: matched,
    });

    if (insertErr) {
      console.error("[detect-bypass] insert error:", insertErr.message);
    }

    // ── Send notifikationsmail ─────────────────────────────────────────────────
    if (resendApiKey) {
      const html = buildAlertEmail({
        senderName,
        senderId,
        message: messageText,
        matched,
        requestId,
        conversationId,
        createdAt,
      });

      const { ok, error: mailErr } = await sendEmail({
        to: "support.dinghy@gmail.com",
        subject: "⚠️ Mulig omgåelse detekteret — Dinghy",
        html,
        resendApiKey,
      });

      if (!ok) {
        console.error("[detect-bypass] mail error:", mailErr);
      }
    } else {
      console.warn("[detect-bypass] RESEND_API_KEY ikke sat — mail ikke sendt");
    }

    return json(200, { ok: true, bypass: true, matched });
  } catch (e) {
    console.error("[detect-bypass] unhandled error:", e);
    return json(500, { error: String(e) });
  }
});
