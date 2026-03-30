// supabase/functions/send-payment-reminders/index.ts
// Kaldes af pg_cron hvert 4. time — sender betalingspåmindelser til bådeejere
// der ikke har betalt for en afsluttet opgave.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  buildEmailHtml,
  sectionHeading,
  bodyText,
  infoBox,
  sendEmail,
} from "../_shared/email.ts";

const SUPABASE_URL     = Deno.env.get("HARBORHUB_SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("HARBORHUB_SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND_API_KEY   = Deno.env.get("RESEND_API_KEY") ?? "";
const EXPO_PUSH_URL    = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK   = 100;

// Stop sending after MAX_REMINDERS
const MAX_REMINDERS = 3;

// Wait at least MIN_HOURS_BETWEEN_REMINDERS between each reminder
const MIN_HOURS_BETWEEN_REMINDERS = 4;

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
  });
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function formatAmountDkk(amountMinor: number | null | undefined): string {
  if (amountMinor == null || !Number.isFinite(amountMinor)) return "";
  return new Intl.NumberFormat("da-DK", {
    style: "currency",
    currency: "DKK",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(amountMinor / 100));
}

async function sendPushTokens(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, unknown>
): Promise<void> {
  if (!tokens.length) return;
  const messages = tokens.map((to) => ({ to, sound: "default", title, body, data }));
  for (const batch of chunk(messages, EXPO_MAX_CHUNK)) {
    await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
      },
      body: JSON.stringify(batch),
    }).catch(() => null);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    if (!SUPABASE_URL)     return json({ error: "Missing HARBORHUB_SUPABASE_URL" }, 500);
    if (!SERVICE_ROLE_KEY) return json({ error: "Missing HARBORHUB_SUPABASE_SERVICE_ROLE_KEY" }, 500);

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const cutoff = new Date(Date.now() - MIN_HOURS_BETWEEN_REMINDERS * 60 * 60 * 1000).toISOString();

    // Find alle service_requests der afventer betaling og er klar til en påmindelse
    const { data: pendingRequests, error: fetchErr } = await supabase
      .from("service_requests")
      .select(
        "id, owner_id, accepted_provider_id, accepted_price, service_name, title, " +
        "payment_reminder_count, last_reminder_sent_at, flow_step, status"
      )
      .eq("flow_step", "awaiting_payment")
      .neq("status", "paid")
      .lt("payment_reminder_count", MAX_REMINDERS)
      .or(`last_reminder_sent_at.is.null,last_reminder_sent_at.lt.${cutoff}`);

    if (fetchErr) {
      return json({ error: `Fetch failed: ${fetchErr.message}` }, 500);
    }

    const requests = pendingRequests ?? [];
    if (!requests.length) {
      return json({ processed: 0, message: "Ingen opgaver afventer påmindelse" });
    }

    let successCount = 0;
    let failCount = 0;

    for (const sr of requests) {
      try {
        const ownerId = String(sr.owner_id ?? "").trim();
        if (!ownerId) continue;

        const reminderNum = (Number(sr.payment_reminder_count) || 0) + 1;
        const jobTitle = String(sr.service_name || sr.title || "din opgave").trim();
        const amountText = sr.accepted_price
          ? formatAmountDkk(Math.round(Number(sr.accepted_price) * 100))
          : "";

        const pushTitle = "Husk at betale";
        const pushBody = amountText
          ? `Din opgave "${jobTitle}" afventer betaling på ${amountText}. Betal nu for at frigive dokumentation.`
          : `Din opgave "${jobTitle}" afventer betaling. Betal nu for at frigive dokumentation.`;

        // ── Push notification ────────────────────────────────────
        const { data: tokenRows } = await supabase
          .from("push_tokens")
          .select("token")
          .eq("user_id", ownerId)
          .eq("enabled", true);

        const tokens = (tokenRows ?? [])
          .map((r: any) => String(r?.token ?? "").trim())
          .filter((t: string) => t.startsWith("ExponentPushToken"));

        if (tokens.length) {
          await sendPushTokens(tokens, pushTitle, pushBody, {
            type: "payment_reminder",
            job_id: sr.id,
            service_request_id: sr.id,
            reminder_number: reminderNum,
          });
        }

        // ── Notifikation i DB ────────────────────────────────────
        await supabase.from("notifications").insert({
          user_id: ownerId,
          type: "payment_reminder",
          title: pushTitle,
          body: pushBody,
          data: {
            type: "payment_reminder",
            job_id: sr.id,
            service_request_id: sr.id,
            reminder_number: reminderNum,
          },
        }).then(() => null).catch(() => null);

        // ── Email via Resend ─────────────────────────────────────
        if (RESEND_API_KEY) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("full_name, email")
            .eq("id", ownerId)
            .maybeSingle();

          const ownerEmail = String(profile?.email ?? "").trim();
          const ownerName = String(profile?.full_name ?? "Bådejer").trim();

          if (ownerEmail && ownerEmail.includes("@")) {
            const emailHtml = buildEmailHtml({
              previewText: `Husk at betale for "${jobTitle}"`,
              body:
                sectionHeading("Husk at betale", `Din opgave "${jobTitle}" venter på betaling`) +
                bodyText(`Hej ${ownerName},`) +
                bodyText(
                  `Mekanikeren har afsluttet arbejdet på <strong>"${jobTitle}"</strong>${amountText ? ` til <strong>${amountText}</strong>` : ""}. ` +
                  `Betalingen frigiver dokumentationen fra mekanikeren.`
                ) +
                infoBox("Åbn Dinghy-appen og betal for at afslutte opgaven og se dokumentationen.", "blue") +
                bodyText(`Har du spørgsmål? Skriv til os på support.dinghy@gmail.dk.`),
            });

            await sendEmail({
              to: ownerEmail,
              subject: `Husk at betale for "${jobTitle}"`,
              html: emailHtml,
              resendApiKey: RESEND_API_KEY,
            }).catch(() => null);
          }
        }

        // ── Opdatér reminder-tæller ──────────────────────────────
        const now = new Date().toISOString();
        await supabase
          .from("service_requests")
          .update({
            payment_reminder_count: reminderNum,
            last_reminder_sent_at: now,
            updated_at: now,
          })
          .eq("id", sr.id);

        successCount++;
      } catch (err) {
        console.warn("[send-payment-reminders] Error processing sr", sr.id, err);
        failCount++;
      }
    }

    return json({
      processed: requests.length,
      success: successCount,
      failed: failCount,
    });
  } catch (e: any) {
    console.error("[send-payment-reminders] Unhandled:", e?.message || e);
    return json({ error: String(e?.message || e) }, 500);
  }
});
