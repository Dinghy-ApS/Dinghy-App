import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type ReqBody = { bid_id?: string; bid_ids?: string[]; reason?: string };

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK = 100;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function normalizeReason(value: unknown): string {
  const reason = String(value || "").trim().toLowerCase();
  if (reason === "job_deleted") return "job_deleted";
  if (reason === "another_bid_accepted") return "another_bid_accepted";
  if (reason === "owner_rejected") return "owner_rejected";
  return "bid_rejected";
}

function buildCopy(reason: string, requestTitle: string) {
  const title = requestTitle || "opgaven";

  if (reason === "job_deleted") {
    return {
      notifTitle: "Opgaven blev lukket",
      notifBody: `Opgaven "${title}" blev lukket, sa dit bud ikke laengere er aktivt.`,
    };
  }

  if (reason === "another_bid_accepted") {
    return {
      notifTitle: "Dit bud blev ikke valgt",
      notifBody: `Et andet bud blev valgt pa "${title}".`,
    };
  }

  if (reason === "owner_rejected") {
    return {
      notifTitle: "Dit bud blev afvist",
      notifBody: `Baadejeren har afvist dit bud pa "${title}".`,
    };
  }

  return {
    notifTitle: "Dit bud blev afvist",
    notifBody: `Dit bud pa "${title}" er ikke laengere aktivt.`,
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
    const bidIds = Array.from(
      new Set(
        (Array.isArray(body?.bid_ids) ? body.bid_ids : [body?.bid_id])
          .map((value) => String(value || "").trim())
          .filter(Boolean)
      )
    );
    const reason = normalizeReason(body?.reason);

    if (!bidIds.length) {
      return new Response(JSON.stringify({ error: "bid_id or bid_ids is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const { data: bids, error: bidsErr } = await admin
      .from("bids")
      .select("id, service_request_id, provider_id, status")
      .in("id", bidIds);

    if (bidsErr || !Array.isArray(bids) || bids.length === 0) {
      return new Response(JSON.stringify({ error: "Bids not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const requestIds = Array.from(
      new Set(
        bids
          .map((bid: any) => String(bid?.service_request_id || "").trim())
          .filter(Boolean)
      )
    );

    const { data: jobs, error: jobsErr } = await admin
      .from("service_requests")
      .select("id, owner_id, service_name, title")
      .in("id", requestIds);

    if (jobsErr || !Array.isArray(jobs) || jobs.length === 0) {
      return new Response(JSON.stringify({ error: "Service requests not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const jobById = new Map(jobs.map((job: any) => [String(job.id), job]));

    const forbidden = bids.some((bid: any) => {
      const job = jobById.get(String(bid?.service_request_id || ""));
      return String(job?.owner_id || "") !== String(callerUserId);
    });

    if (forbidden) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const rejectedBids = bids.filter(
      (bid: any) => String(bid?.status || "").trim().toLowerCase() === "rejected"
    );

    if (!rejectedBids.length) {
      return new Response(JSON.stringify({ ok: true, skipped: true, reason: "no_rejected_bids" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const createdNotifications: Array<{
      notificationId: string;
      userId: string;
      jobId: string;
      bidId: string;
      title: string;
      body: string;
    }> = [];
    let dedupedCount = 0;
    let skippedCount = 0;
    const createFailures: Array<{ bid_id: string; error: string }> = [];

    for (const bid of rejectedBids) {
      const bidId = String(bid?.id || "").trim();
      const providerId = String(bid?.provider_id || "").trim();
      const jobId = String(bid?.service_request_id || "").trim();
      const job = jobById.get(jobId);

      if (!bidId || !providerId || !job?.id) {
        skippedCount += 1;
        continue;
      }

      const { data: existingNotif } = await admin
        .from("notifications")
        .select("id")
        .eq("user_id", providerId)
        .eq("type", "bid_rejected")
        .eq("data->>bid_id", bidId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingNotif?.id) {
        dedupedCount += 1;
        continue;
      }

      const requestTitle = String(job.service_name || job.title || "opgaven").trim();
      const { notifTitle, notifBody } = buildCopy(reason, requestTitle);

      const { data: notifRow, error: notifErr } = await admin
        .from("notifications")
        .insert({
          user_id: providerId,
          type: "bid_rejected",
          title: notifTitle,
          body: notifBody,
          data: {
            job_id: jobId,
            bid_id: bidId,
            service_request_id: jobId,
            reason,
          },
        })
        .select("id")
        .single();

      if (notifErr || !notifRow?.id) {
        createFailures.push({
          bid_id: bidId,
          error: notifErr?.message || "Could not create notification",
        });
        continue;
      }

      createdNotifications.push({
        notificationId: String(notifRow.id),
        userId: providerId,
        jobId,
        bidId,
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
          type: "bid_rejected",
          job_id: notif.jobId,
          bid_id: notif.bidId,
          notification_id: notif.notificationId,
          reason,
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
        reason,
        processed_bids: rejectedBids.length,
        notifications_created: createdNotifications.length,
        notifications_deduped: dedupedCount,
        notifications_skipped: skippedCount,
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
