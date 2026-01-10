// supabase/functions/chat-send-message/index.ts
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK = 100;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function buildPreview(textRaw: string): string {
  const t = String(textRaw || "").trim();
  if (!t) return "Ny besked";

  // Hvis payload er JSON (som jeres ChatScreen sender)
  if (t.startsWith("{") && t.endsWith("}")) {
    try {
      const parsed = JSON.parse(t);
      const text = String(parsed?.text ?? "").trim();
      const media = Array.isArray(parsed?.media) ? parsed.media : [];

      if (text) return text.slice(0, 120);

      if (media.length) {
        const hasVideo = media.some((m: any) => m?.type === "video");
        const hasImage = media.some((m: any) => m?.type === "image");
        if (hasVideo && hasImage) return "📎 Medier";
        if (hasVideo) return "🎥 Video";
        if (hasImage) return "📷 Billede";
        return "📎 Vedhæftning";
      }

      return "Ny besked";
    } catch {
      return t.slice(0, 120);
    }
  }

  return t.slice(0, 120);
}

serve(async (req) => {
  try {
    if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    // verify_jwt=false => vi validerer JWT manuelt her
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

    const senderId = userData.user.id;

    const body = await req.json().catch(() => ({}));
    const conversationId = String(body?.conversation_id || "").trim();
    const text = String(body?.text || "").trim();

    if (!conversationId) {
      return new Response(JSON.stringify({ error: "conversation_id is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (!text) {
      return new Response(JSON.stringify({ error: "text is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // 1) Membership + find recipient
    const { data: members, error: mErr } = await admin
      .from("conversation_members")
      .select("profile_id")
      .eq("conversation_id", conversationId);

    if (mErr) throw mErr;

    const ids = (members || []).map((m: any) => m.profile_id).filter(Boolean);

    if (!ids.includes(senderId)) {
      return new Response(JSON.stringify({ error: "Forbidden (not a participant)" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const recipientId = ids.find((id: string) => id !== senderId) ?? null;
    if (!recipientId) {
      return new Response(JSON.stringify({ error: "No recipient found for conversation" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 2) Insert message server-side
    const { data: msgRow, error: msgErr } = await admin
      .from("conversation_messages")
      .insert({
        conversation_id: conversationId,
        sender_id: senderId,
        text,
      })
      .select("id, created_at")
      .single();

    if (msgErr) throw msgErr;

    // 3) Create in-app notification for recipient (passer jeres schema)
    const notifTitle = "Ny besked";
    const notifBody = buildPreview(text);

    const { data: notifRow, error: nErr } = await admin
      .from("notifications")
      .insert({
        user_id: recipientId,
        type: "chat_message",
        title: notifTitle,
        body: notifBody,
        data: { conversation_id: conversationId, message_id: msgRow?.id },
      })
      .select("id")
      .single();

    if (nErr) throw nErr;
    const notificationId = notifRow?.id;

    // 4) Fetch tokens and send Expo push
    const { data: tokensRows, error: tErr } = await admin
      .from("push_tokens")
      .select("token")
      .eq("user_id", recipientId)
      .eq("enabled", true);

    if (tErr) throw tErr;

    const tokens = (tokensRows || [])
      .map((r: any) => String(r.token || "").trim())
      .filter((t: string) => t.startsWith("ExponentPushToken"));

    if (!tokens.length) {
      return new Response(
        JSON.stringify({
          ok: true,
          message_id: msgRow?.id,
          notification_id: notificationId,
          push: { ok: false, reason: "No push tokens" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const messages = tokens.map((to: string) => ({
      to,
      sound: "default",
      title: notifTitle,
      body: notifBody,
      data: {
        conversation_id: conversationId,
        notification_id: notificationId,
        message_id: msgRow?.id,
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

    return new Response(
      JSON.stringify({
        ok: true,
        message_id: msgRow?.id,
        notification_id: notificationId,
        push: { sent: okCount, failed: failCount, failures: failures.slice(0, 5) },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: "Unhandled error", details: String(e) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
