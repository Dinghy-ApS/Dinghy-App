import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type ReqBody = { notification_id: string };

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

    // Manual auth because verify_jwt=false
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

    const body = (await req.json()) as ReqBody;
    if (!body?.notification_id) {
      return new Response(JSON.stringify({ error: "notification_id is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Fetch notification (your schema uses user_id)
    const { data: notif, error: notifErr } = await admin
      .from("notifications")
      .select("id, user_id, title, body, data")
      .eq("id", body.notification_id)
      .single();

    if (notifErr || !notif) {
      return new Response(JSON.stringify({ error: "Notification not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    // IMPORTANT: user can only send THEIR own notification
    if (notif.user_id !== callerUserId) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: tokensRows, error: tokErr } = await admin
      .from("push_tokens")
      .select("token")
      .eq("user_id", notif.user_id)
      .eq("enabled", true);

    if (tokErr) throw tokErr;

    const tokens = (tokensRows ?? []).map((r) => r.token).filter(Boolean);

    if (tokens.length === 0) {
      await admin
        .from("notifications")
        .update({ status: "failed", error: "No push tokens", sent_at: new Date().toISOString() })
        .eq("id", notif.id);

      return new Response(JSON.stringify({ ok: false, reason: "No push tokens" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const messages = tokens.map((to) => ({
      to,
      sound: "default",
      title: notif.title ?? "",
      body: notif.body ?? "",
      data: notif.data ?? {},
    }));

    let okCount = 0;
    let failCount = 0;
    const failures: unknown[] = [];

    for (const batch of chunk(messages, EXPO_MAX_CHUNK)) {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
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

      if (!res.ok) failCount += Math.max(0, batch.length - dataArr.length);
    }

    const status = failCount === 0 ? "sent" : okCount > 0 ? "partial" : "failed";
    const errorMsg = failCount > 0 ? JSON.stringify(failures.slice(0, 5)) : null;

    await admin
      .from("notifications")
      .update({ status, sent_at: new Date().toISOString(), error: errorMsg })
      .eq("id", notif.id);

    return new Response(JSON.stringify({ ok: okCount > 0, status, sent: okCount, failed: failCount }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: "Unhandled error", details: String(e) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
