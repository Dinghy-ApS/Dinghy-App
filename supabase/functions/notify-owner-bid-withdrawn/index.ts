import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildEmailHtml, bodyText, infoBox, mutedText, receiptTable, sectionHeading, sendEmail } from "../_shared/email.ts";

type ReqBody = { bid_id?: string };

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function buildOwnerEmail({
  ownerName,
  providerName,
  jobTitle,
}: {
  ownerName: string;
  providerName: string;
  jobTitle: string;
}) {
  return buildEmailHtml({
    previewText: `Et bud blev trukket tilbage på "${jobTitle}"`,
    body: `
      ${sectionHeading("Bud trukket tilbage", `Hej ${ownerName}`)}
      ${infoBox(`${providerName} har trukket sit bud tilbage på "${jobTitle}".`, "red")}
      ${receiptTable(
        [
          { label: "Opgave", value: jobTitle },
          { label: "Mekaniker", value: providerName },
        ],
        "Detaljer"
      )}
      ${bodyText("Du kan stadig sammenligne øvrige bud eller vente på nye bud fra andre mekanikere.")}
      ${mutedText("Du behøver ikke gøre noget nu. Vi giver besked, hvis der kommer nye bud.")}
    `,
  });
}

serve(async (req) => {
  try {
    if (req.method !== "POST") return json(405, { error: "Method Not Allowed" });

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) return json(401, { error: "Missing Bearer token" });

    const authedClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await authedClient.auth.getUser();
    if (userErr || !userData?.user) return json(401, { error: "Unauthorized" });

    const body = (await req.json().catch(() => ({}))) as ReqBody;
    const bidId = String(body?.bid_id || "").trim();
    if (!bidId) return json(400, { error: "bid_id is required" });

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const { data: bid, error: bidErr } = await admin
      .from("bids")
      .select("id, service_request_id, provider_id, status")
      .eq("id", bidId)
      .maybeSingle();

    if (bidErr || !bid?.id) return json(404, { error: "Bid not found" });
    if (String(bid.provider_id || "") !== String(userData.user.id)) return json(403, { error: "Forbidden" });
    if (String(bid.status || "").toLowerCase() !== "withdrawn") {
      return json(200, { ok: true, skipped: true, reason: "bid_not_withdrawn" });
    }

    const { data: request, error: requestErr } = await admin
      .from("service_requests")
      .select("id, owner_id, title, service_name")
      .eq("id", bid.service_request_id)
      .maybeSingle();

    if (requestErr || !request?.id || !request?.owner_id) {
      return json(404, { error: "Service request not found" });
    }

    const { data: existingNotif } = await admin
      .from("notifications")
      .select("id")
      .eq("user_id", request.owner_id)
      .eq("type", "bid_withdrawn")
      .eq("data->>bid_id", bidId)
      .limit(1)
      .maybeSingle();

    if (existingNotif?.id) {
      return json(200, { ok: true, deduped: true, notification_id: existingNotif.id });
    }

    const { data: providerProfile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", bid.provider_id)
      .maybeSingle();

    const { data: ownerProfile } = await admin
      .from("profiles")
      .select("full_name, email")
      .eq("id", request.owner_id)
      .maybeSingle();

    const providerName = String(providerProfile?.full_name || "").trim() || "Mekanikeren";
    const ownerName = String(ownerProfile?.full_name || "").trim() || "Hej";
    const jobTitle = String(request.service_name || request.title || "din opgave").trim();

    const { data: notifRow, error: notifErr } = await admin
      .from("notifications")
      .insert({
        user_id: request.owner_id,
        type: "bid_withdrawn",
        title: "Et bud blev trukket tilbage",
        body: `${providerName} har trukket sit bud tilbage på "${jobTitle}".`,
        data: {
          bid_id: bidId,
          job_id: request.id,
          service_request_id: request.id,
          provider_id: bid.provider_id,
        },
      })
      .select("id")
      .single();

    if (notifErr || !notifRow?.id) return json(500, { error: "Could not create notification" });

    if (ownerProfile?.email && RESEND_API_KEY) {
      const html = buildOwnerEmail({ ownerName, providerName, jobTitle });
      await sendEmail({
        to: ownerProfile.email,
        subject: `Bud trukket tilbage — "${jobTitle}"`,
        html,
        resendApiKey: RESEND_API_KEY,
      });
    }

    return json(200, { ok: true, notification_id: notifRow.id });
  } catch (error) {
    return json(500, { error: String((error as Error)?.message || error) });
  }
});
