import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type ReqBody = { job_id: string };

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK = 100;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

serve(async (req) => {
  try {
    if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Missing Bearer token" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const authedClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await authedClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    const callerUserId = userData.user.id;

    const body = (await req.json().catch(() => ({}))) as ReqBody;
    const jobId = String(body?.job_id || "").trim();
    if (!jobId) {
      return new Response(JSON.stringify({ error: "job_id is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const { data: job, error: jobErr } = await admin
      .from("service_requests")
      .select(
        "id, owner_id, provider_id, accepted_provider_id, accepted_bid_id, service_name, title, status, completed_at"
      )
      .eq("id", jobId)
      .single();

    if (jobErr || !job?.id || !job?.owner_id) {
      return new Response(JSON.stringify({ error: "Service request not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    let assignedProviderId = job.accepted_provider_id ?? job.provider_id ?? null;
    let callerAllowed =
      !!assignedProviderId && String(assignedProviderId) === String(callerUserId);

    // Fallback: nogle ældre rækker har provider-id'er i service_requests,
    // men accepted_bid peger stadig på auth-user provider_id i bids.
    if (!callerAllowed && job.accepted_bid_id) {
      const { data: acceptedBid } = await admin
        .from("bids")
        .select("id, provider_id")
        .eq("id", job.accepted_bid_id)
        .maybeSingle();

      if (
        acceptedBid?.provider_id &&
        String(acceptedBid.provider_id) === String(callerUserId)
      ) {
        callerAllowed = true;
        if (!assignedProviderId) assignedProviderId = acceptedBid.provider_id;
      }
    }

    if (!callerAllowed) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const completedAt = String(job.completed_at || "").trim() || "";

    const completedKey = completedAt || "completed";

    // Idempotency: samme completion-event skal kun notify en gang.
    const { data: existingNotif } = await admin
      .from("notifications")
      .select("id")
      .eq("user_id", job.owner_id)
      .eq("type", "job_completed")
      .eq("data->>job_id", String(job.id))
      .eq("data->>completed_at", completedKey)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingNotif?.id) {
      return new Response(JSON.stringify({ ok: true, notification_id: existingNotif.id, deduped: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: providerProfile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", assignedProviderId)
      .maybeSingle();

    const providerName = String(providerProfile?.full_name || "").trim() || "Mekanikeren";
    const requestTitle = String(job.service_name || job.title || "din opgave").trim();

    const notifTitle = "Din opgave er afsluttet";
    const notifBody = `${providerName} har afsluttet og dokumenteret "${requestTitle}".`;

    const { data: notifRow, error: notifErr } = await admin
      .from("notifications")
      .insert({
        user_id: job.owner_id,
        type: "job_completed",
        title: notifTitle,
        body: notifBody,
        data: {
          job_id: job.id,
          service_request_id: job.id,
          provider_id: assignedProviderId,
          completed_at: completedKey,
        },
      })
      .select("id")
      .single();

    if (notifErr || !notifRow?.id) {
      return new Response(JSON.stringify({ error: "Could not create notification" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const notificationId = notifRow.id;

    const { data: tokenRows, error: tokenErr } = await admin
      .from("push_tokens")
      .select("token")
      .eq("user_id", job.owner_id)
      .eq("enabled", true);

    if (tokenErr) {
      await admin
        .from("notifications")
        .update({
          status: "failed",
          error: tokenErr.message || "Kunne ikke hente push tokens",
          sent_at: new Date().toISOString(),
        })
        .eq("id", notificationId);

      return new Response(JSON.stringify({ ok: false, error: "Token lookup failed" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const tokens = (tokenRows || [])
      .map((r: any) => String(r?.token || "").trim())
      .filter((t: string) => t.startsWith("ExponentPushToken"));

    if (!tokens.length) {
      await admin
        .from("notifications")
        .update({
          status: "failed",
          error: "No push tokens",
          sent_at: new Date().toISOString(),
        })
        .eq("id", notificationId);

      return new Response(
        JSON.stringify({ ok: true, notification_id: notificationId, push: { ok: false, reason: "No push tokens" } }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const messages = tokens.map((to) => ({
      to,
      sound: "default",
      title: notifTitle,
      body: notifBody,
      data: {
        type: "job_completed",
        job_id: job.id,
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

      const json = await res.json().catch(() => ({}));
      const dataArr: any[] = json?.data ?? [];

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

    const statusOut = failCount === 0 ? "sent" : okCount > 0 ? "partial" : "failed";
    const errMsg = failCount > 0 ? JSON.stringify(failures.slice(0, 5)) : null;

    await admin
      .from("notifications")
      .update({
        status: statusOut,
        error: errMsg,
        sent_at: new Date().toISOString(),
      })
      .eq("id", notificationId);

    return new Response(
      JSON.stringify({
        ok: true,
        notification_id: notificationId,
        push: { sent: okCount, failed: failCount, failures: failures.slice(0, 5) },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: "Unhandled error", details: String(e) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
