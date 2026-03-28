import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type ReqBody = {
  request_id?: string;
  action?: string;
};

type NotificationDraft = {
  userId: string;
  type: "time_proposed" | "time_confirmed";
  title: string;
  body: string;
  data: Record<string, unknown>;
};

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK = 100;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function normalizeAction(value: unknown): "proposed" | "confirmed" | null {
  const action = String(value || "").trim().toLowerCase();
  if (action === "proposed") return "proposed";
  if (action === "confirmed") return "confirmed";
  return null;
}

function capitalize(value: string): string {
  if (!value) return value;
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

function formatAppointmentDateTime(value: unknown): string {
  const date = new Date(String(value || ""));
  if (Number.isNaN(date.getTime())) return "et nyt tidspunkt";

  const parts = new Intl.DateTimeFormat("da-DK", {
    timeZone: "Europe/Copenhagen",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);

  const getPart = (type: string) => parts.find((part) => part.type === type)?.value || "";

  const weekday = capitalize(getPart("weekday"));
  const day = getPart("day");
  const month = getPart("month");
  const hour = getPart("hour");
  const minute = getPart("minute");

  return `${weekday} d. ${day}. ${month} kl. ${hour}:${minute}`;
}

function getAssignedProviderId(job: any): string {
  return String(job?.accepted_provider_id || job?.provider_id || "").trim();
}

async function getDisplayName(admin: any, userId: string, role: "owner" | "mechanic") {
  const [profileRes, providerRes] = await Promise.all([
    admin.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    role === "mechanic"
      ? admin.from("providers").select("company_name").eq("profile_id", userId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const fullName = String(profileRes?.data?.full_name || "").trim();
  const companyName = String(providerRes?.data?.company_name || "").trim();

  if (fullName) return fullName;
  if (companyName) return companyName;
  return role === "mechanic" ? "Mekanikeren" : "Bådejeren";
}

async function createNotification(
  admin: any,
  requestId: string,
  draft: NotificationDraft
) {
  const dedupeQuery = admin
    .from("notifications")
    .select("id")
    .eq("user_id", draft.userId)
    .eq("type", draft.type)
    .eq("data->>request_id", requestId);

  if (draft.type === "time_proposed") {
    dedupeQuery
      .eq("data->>proposed_time", String(draft.data.proposed_time || ""))
      .eq("data->>proposed_by", String(draft.data.proposed_by || ""));
  } else {
    dedupeQuery.eq("data->>confirmed_time", String(draft.data.confirmed_time || ""));
  }

  const { data: existing } = await dedupeQuery.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existing?.id) {
    return { notificationId: String(existing.id), deduped: true };
  }

  const { data, error } = await admin
    .from("notifications")
    .insert({
      user_id: draft.userId,
      type: draft.type,
      title: draft.title,
      body: draft.body,
      data: draft.data,
    })
    .select("id")
    .single();

  if (error || !data?.id) {
    throw new Error(error?.message || "Could not create notification");
  }

  return { notificationId: String(data.id), deduped: false };
}

async function pushNotification(admin: any, notificationId: string, userId: string, title: string, body: string, data: Record<string, unknown>) {
  const { data: tokenRows, error: tokenErr } = await admin
    .from("push_tokens")
    .select("token")
    .eq("user_id", userId)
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

    return { ok: false, reason: "token_lookup_failed" };
  }

  const tokens = (tokenRows || [])
    .map((row: any) => String(row?.token || "").trim())
    .filter((token: string) => token.startsWith("ExponentPushToken"));

  if (!tokens.length) {
    await admin
      .from("notifications")
      .update({
        status: "failed",
        error: "No push tokens",
        sent_at: new Date().toISOString(),
      })
      .eq("id", notificationId);

    return { ok: true, reason: "no_push_tokens" };
  }

  const messages = tokens.map((to) => ({
    to,
    sound: "default",
    title,
    body,
    data,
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
    const results: any[] = Array.isArray(json?.data) ? json.data : [];

    for (const item of results) {
      if (item?.status === "ok") okCount += 1;
      else {
        failCount += 1;
        failures.push(item);
      }
    }

    if (!res.ok) {
      failCount += Math.max(0, batch.length - results.length);
    }
  }

  const status = failCount === 0 ? "sent" : okCount > 0 ? "partial" : "failed";
  const error = failCount > 0 ? JSON.stringify(failures.slice(0, 5)) : null;

  await admin
    .from("notifications")
    .update({
      status,
      error,
      sent_at: new Date().toISOString(),
    })
    .eq("id", notificationId);

  return { ok: okCount > 0, sent: okCount, failed: failCount };
}

serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405 });
    }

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

    const callerUserId = String(userData.user.id || "").trim();
    const body = (await req.json().catch(() => ({}))) as ReqBody;
    const requestId = String(body?.request_id || "").trim();
    const action = normalizeAction(body?.action);

    if (!requestId || !action) {
      return new Response(JSON.stringify({ error: "request_id and a valid action are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const { data: job, error: jobErr } = await admin
      .from("service_requests")
      .select(
        "id, owner_id, provider_id, accepted_provider_id, service_name, title, proposed_time, proposed_by, confirmed_time, time_confirmed_at"
      )
      .eq("id", requestId)
      .maybeSingle();

    if (jobErr || !job?.id || !job?.owner_id) {
      return new Response(JSON.stringify({ error: "Service request not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const ownerId = String(job.owner_id || "").trim();
    const providerId = getAssignedProviderId(job);

    if (!providerId) {
      return new Response(JSON.stringify({ error: "Assigned provider not found" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const callerRole =
      callerUserId === ownerId ? "owner" : callerUserId === providerId ? "mechanic" : null;

    if (!callerRole) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const drafts: NotificationDraft[] = [];

    if (action === "proposed") {
      const proposedTime = String(job.proposed_time || "").trim();
      const proposedBy = String(job.proposed_by || "").trim().toLowerCase();

      if (!proposedTime || !["owner", "mechanic"].includes(proposedBy)) {
        return new Response(JSON.stringify({ error: "No proposal is currently stored" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (callerRole !== proposedBy) {
        return new Response(JSON.stringify({ error: "Only the proposer can send this notification" }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        });
      }

      const recipientUserId = proposedBy === "mechanic" ? ownerId : providerId;
      const senderName = await getDisplayName(admin, callerUserId, callerRole);
      const formattedTime = formatAppointmentDateTime(proposedTime);

      drafts.push({
        userId: recipientUserId,
        type: "time_proposed",
        title: "Nyt tidspunkt foreslået",
        body: `${senderName} foreslår ${formattedTime}`,
        data: {
          action,
          actor_user_id: callerUserId,
          job_id: requestId,
          request_id: requestId,
          service_request_id: requestId,
          proposed_time: proposedTime,
          proposed_by: proposedBy,
        },
      });
    }

    if (action === "confirmed") {
      const confirmedTime = String(job.confirmed_time || "").trim();
      if (!confirmedTime) {
        return new Response(JSON.stringify({ error: "No confirmed time is currently stored" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const formattedTime = formatAppointmentDateTime(confirmedTime);
      const recipientIds = Array.from(new Set([ownerId, providerId].filter(Boolean)));

      for (const userId of recipientIds) {
        drafts.push({
          userId,
          type: "time_confirmed",
          title: "Tidspunkt bekræftet",
          body: `Opgaven starter ${formattedTime}`,
          data: {
            action,
            actor_user_id: callerUserId,
            job_id: requestId,
            request_id: requestId,
            service_request_id: requestId,
            confirmed_time: confirmedTime,
            time_confirmed_at: String(job.time_confirmed_at || "").trim() || null,
          },
        });
      }
    }

    const created: Array<{ notificationId: string; draft: NotificationDraft }> = [];
    let dedupedCount = 0;

    for (const draft of drafts) {
      const result = await createNotification(admin, requestId, draft);
      if (result.deduped) {
        dedupedCount += 1;
        continue;
      }
      created.push({ notificationId: result.notificationId, draft });
    }

    let pushSent = 0;
    let pushFailed = 0;

    for (const item of created) {
      const pushResult = await pushNotification(
        admin,
        item.notificationId,
        item.draft.userId,
        item.draft.title,
        item.draft.body,
        {
          type: item.draft.type,
          job_id: requestId,
          request_id: requestId,
          notification_id: item.notificationId,
        }
      );

      pushSent += Number(pushResult?.sent || 0);
      pushFailed += Number(pushResult?.failed || 0);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        request_id: requestId,
        action,
        created_count: created.length,
        deduped_count: dedupedCount,
        push: {
          sent: pushSent,
          failed: pushFailed,
        },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: "Unhandled error", details: String(error) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
