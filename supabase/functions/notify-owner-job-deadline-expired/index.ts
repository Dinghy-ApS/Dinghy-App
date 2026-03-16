import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type ReqBody = { job_id?: string; job_ids?: string[] };

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK = 100;
const COPENHAGEN_TIME_ZONE = "Europe/Copenhagen";

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function toDateSafe(value: unknown): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}

function toCopenhagenDayKey(value: unknown): string {
  const date = toDateSafe(value);
  if (!date) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: COPENHAGEN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const byType = new Map(parts.map((part) => [part.type, part.value]));
  const year = byType.get("year") || "";
  const month = byType.get("month") || "";
  const day = byType.get("day") || "";

  if (!year || !month || !day) return "";
  return `${year}-${month}-${day}`;
}

function formatDeadlineDateDa(value: unknown): string {
  const date = toDateSafe(value);
  if (!date) return "";

  try {
    return new Intl.DateTimeFormat("da-DK", {
      timeZone: COPENHAGEN_TIME_ZONE,
      dateStyle: "medium",
    }).format(date);
  } catch {
    return "";
  }
}

function isFlexibleDeadline(job: any): boolean {
  const deadlineType = (
    job?.deadline_type ||
    job?.deadlineType ||
    job?.payload?.deadline_type ||
    job?.payload?.deadlineType ||
    ""
  )
    .toString()
    .trim()
    .toLowerCase();

  return deadlineType.includes("fleks") || deadlineType === "flexible";
}

function isOpenStatus(job: any): boolean {
  const status = String(job?.status || "").trim().toLowerCase();
  return !status || ["open", "aben", "aaben"].includes(status);
}

function getDeadlineValue(job: any): string {
  return String(
    job?.deadline_at ||
      job?.deadlineAt ||
      job?.payload?.deadline_at ||
      job?.payload?.deadlineAt ||
      job?.payload?.deadline ||
      ""
  ).trim();
}

function isDeadlineExpired(job: any): boolean {
  if (!job || isFlexibleDeadline(job) || !isOpenStatus(job)) return false;

  const deadlineKey = toCopenhagenDayKey(getDeadlineValue(job));
  const todayKey = toCopenhagenDayKey(new Date());

  if (!deadlineKey || !todayKey) return false;
  return deadlineKey < todayKey;
}

function buildCopy(job: any) {
  const title = String(job?.service_name || job?.title || "din opgave").trim();
  const deadlineLabel = formatDeadlineDateDa(getDeadlineValue(job));
  const deadlineText = deadlineLabel ? `Deadline (${deadlineLabel})` : "Deadline";

  return {
    notifTitle: "Din opgave er udlobet",
    notifBody: `${deadlineText} for "${title}" er overskredet, sa opgaven ikke laengere vises for mekanikere.`,
  };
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
    const jobIds = Array.from(
      new Set(
        (Array.isArray(body?.job_ids) ? body.job_ids : [body?.job_id])
          .map((value) => String(value || "").trim())
          .filter(Boolean)
      )
    );

    if (!jobIds.length) {
      return new Response(JSON.stringify({ error: "job_id or job_ids is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const { data: jobs, error: jobsErr } = await admin
      .from("service_requests")
      .select("id, owner_id, status, service_name, title, deadline_type, deadline_at, payload")
      .in("id", jobIds);

    if (jobsErr || !Array.isArray(jobs) || jobs.length === 0) {
      return new Response(JSON.stringify({ error: "Service requests not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const forbidden = jobs.some((job: any) => String(job?.owner_id || "") !== String(callerUserId));
    if (forbidden) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const eligibleJobs = jobs.filter((job: any) => isDeadlineExpired(job));

    if (!eligibleJobs.length) {
      return new Response(JSON.stringify({ ok: true, skipped: true, reason: "no_eligible_jobs" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const createdNotifications: Array<{
      notificationId: string;
      userId: string;
      jobId: string;
      deadlineKey: string;
      title: string;
      body: string;
    }> = [];
    let dedupedCount = 0;
    const createFailures: Array<{ job_id: string; error: string }> = [];

    for (const job of eligibleJobs) {
      const jobId = String(job?.id || "").trim();
      const userId = String(job?.owner_id || "").trim();
      const deadlineKey = toCopenhagenDayKey(getDeadlineValue(job)) || getDeadlineValue(job) || "expired";

      if (!jobId || !userId || !deadlineKey) continue;

      const { data: existingNotif } = await admin
        .from("notifications")
        .select("id")
        .eq("user_id", userId)
        .eq("type", "job_deadline_expired")
        .eq("data->>job_id", jobId)
        .eq("data->>deadline_key", deadlineKey)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingNotif?.id) {
        dedupedCount += 1;
        continue;
      }

      const { notifTitle, notifBody } = buildCopy(job);

      const { data: notifRow, error: notifErr } = await admin
        .from("notifications")
        .insert({
          user_id: userId,
          type: "job_deadline_expired",
          title: notifTitle,
          body: notifBody,
          data: {
            job_id: jobId,
            service_request_id: jobId,
            deadline_at: getDeadlineValue(job) || null,
            deadline_key: deadlineKey,
          },
        })
        .select("id")
        .single();

      if (notifErr || !notifRow?.id) {
        createFailures.push({
          job_id: jobId,
          error: notifErr?.message || "Could not create notification",
        });
        continue;
      }

      createdNotifications.push({
        notificationId: String(notifRow.id),
        userId,
        jobId,
        deadlineKey,
        title: notifTitle,
        body: notifBody,
      });
    }

    const tokenCache = new Map<string, string[]>();
    let pushSent = 0;
    let pushFailed = 0;
    const pushFailures: Array<{ notification_id: string; error: string }> = [];

    for (const notif of createdNotifications) {
      let tokens = tokenCache.get(notif.userId);

      if (!tokens) {
        const { data: tokenRows, error: tokenErr } = await admin
          .from("push_tokens")
          .select("token")
          .eq("user_id", notif.userId)
          .eq("enabled", true);

        if (tokenErr) {
          await admin
            .from("notifications")
            .update({
              status: "failed",
              error: tokenErr.message || "Kunne ikke hente push tokens",
              sent_at: new Date().toISOString(),
            })
            .eq("id", notif.notificationId);

          pushFailed += 1;
          pushFailures.push({
            notification_id: notif.notificationId,
            error: tokenErr.message || "Token lookup failed",
          });
          continue;
        }

        tokens = (tokenRows || [])
          .map((row: any) => String(row?.token || "").trim())
          .filter((token: string) => token.startsWith("ExponentPushToken"));

        tokenCache.set(notif.userId, tokens);
      }

      if (!tokens.length) {
        await admin
          .from("notifications")
          .update({
            status: "failed",
            error: "No push tokens",
            sent_at: new Date().toISOString(),
          })
          .eq("id", notif.notificationId);

        pushFailed += 1;
        pushFailures.push({
          notification_id: notif.notificationId,
          error: "No push tokens",
        });
        continue;
      }

      const messages = tokens.map((to) => ({
        to,
        sound: "default",
        title: notif.title,
        body: notif.body,
        data: {
          type: "job_deadline_expired",
          job_id: notif.jobId,
          notification_id: notif.notificationId,
          deadline_key: notif.deadlineKey,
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

      const status = failCount === 0 ? "sent" : okCount > 0 ? "partial" : "failed";
      const errorMsg = failCount > 0 ? JSON.stringify(failures.slice(0, 5)) : null;

      await admin
        .from("notifications")
        .update({
          status,
          error: errorMsg,
          sent_at: new Date().toISOString(),
        })
        .eq("id", notif.notificationId);

      if (okCount > 0) pushSent += 1;
      else pushFailed += 1;

      if (failCount > 0) {
        pushFailures.push({
          notification_id: notif.notificationId,
          error: errorMsg || "Push failed",
        });
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        processed_jobs: eligibleJobs.length,
        notifications_created: createdNotifications.length,
        notifications_deduped: dedupedCount,
        create_failures: createFailures.slice(0, 10),
        push: {
          sent: pushSent,
          failed: pushFailed,
          failures: pushFailures.slice(0, 10),
        },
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
