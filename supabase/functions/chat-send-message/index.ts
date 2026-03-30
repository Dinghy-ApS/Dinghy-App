// supabase/functions/chat-send-message/index.ts
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { enforceUserRateLimit } from "../_shared/rate-limit.ts";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK = 100;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function pickAvatar(row: any): string | null {
  const r = row && typeof row === "object" ? row : {};
  const v =
    r.avatar_url ??
    r.avatarUrl ??
    r.avatar_path ??
    r.avatarPath ??
    r.avatar_key ??
    r.avatarKey ??
    r.profile_image ??
    r.profileImage ??
    r.profile_image_url ??
    r.profileImageUrl ??
    r.image_url ??
    r.imageUrl ??
    r.photo_url ??
    r.photoUrl ??
    r.picture_url ??
    r.pictureUrl ??
    r.picture ??
    r.photo ??
    r.image ??
    null;
  const s = String(v ?? "").trim();
  return s || null;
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
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const rateLimitResponse = await enforceUserRateLimit({
      admin,
      userId: senderId,
      functionName: "chat-send-message",
      maxPerMinute: 30,
    });
    if (rateLimitResponse) return rateLimitResponse;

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
    // 1) Membership + find recipient
    const { data: members, error: mErr } = await admin
      .from("conversation_members")
      .select("profile_id, role")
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

    const senderRole = String(
      (members || []).find((m: any) => String(m?.profile_id) === String(senderId))?.role || ""
    ).trim() || null;

    const [{ data: conversationRow }, { data: senderProfile }, { data: senderProvider }, { data: senderOwner }] =
      await Promise.all([
        admin
          .from("conversations")
          .select("id, service_request_id")
          .eq("id", conversationId)
          .maybeSingle(),
        admin.from("profiles").select("*").eq("id", senderId).maybeSingle(),
        admin.from("providers").select("*").eq("profile_id", senderId).maybeSingle(),
        admin.from("owners").select("*").eq("profile_id", senderId).maybeSingle(),
      ]);

    const jobId = conversationRow?.service_request_id || null;

    const senderName =
      String(
        senderProfile?.full_name || senderProvider?.company_name || senderOwner?.org_name || "Modpart"
      ).trim() || "Modpart";

    const senderAvatar =
      pickAvatar(senderProvider) || pickAvatar(senderOwner) || pickAvatar(senderProfile) || null;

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
    const notifTitle = `Ny besked fra ${senderName}`;
    const notifBody = buildPreview(text);
    const notificationData = {
      type: "chat_message",
      conversation_id: conversationId,
      message_id: msgRow?.id,
      sender_id: senderId,
      sender_name: senderName,
      sender_avatar: senderAvatar,
      sender_role: senderRole,
      recipient_id: recipientId,
      job_id: jobId,
      service_request_id: jobId,
      preview: notifBody,
      message_created_at: msgRow?.created_at ?? null,
    };

    const { data: notifRow, error: nErr } = await admin
      .from("notifications")
      .insert({
        user_id: recipientId,
        type: "chat_message",
        title: notifTitle,
        body: notifBody,
        data: notificationData,
      })
      .select("id")
      .single();

    if (nErr) throw nErr;
    const notificationId = notifRow?.id;

    // 4) Fetch tokens and send Expo push + opdater notification status
    let pushResult: Record<string, unknown> = { sent: 0, failed: 0, failures: [] };
    try {
      const { data: tokensRows, error: tErr } = await admin
        .from("push_tokens")
        .select("token")
        .eq("user_id", recipientId)
        .eq("enabled", true);

      if (tErr) {
        await admin
          .from("notifications")
          .update({
            status: "failed",
            error: tErr.message || "Kunne ikke hente push tokens",
            sent_at: new Date().toISOString(),
          })
          .eq("id", notificationId);

        pushResult = { ok: false, reason: "Token lookup failed", error: tErr.message };
      } else {
        const tokens = (tokensRows || [])
          .map((r: any) => String(r.token || "").trim())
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

          pushResult = { ok: false, reason: "No push tokens" };
        } else {
          const messages = tokens.map((to: string) => ({
            to,
            sound: "default",
            title: notifTitle,
            body: notifBody,
            data: {
              ...notificationData,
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

          pushResult = { sent: okCount, failed: failCount, failures: failures.slice(0, 5) };
        }
      }
    } catch (pushErr: any) {
      await admin
        .from("notifications")
        .update({
          status: "failed",
          error: String(pushErr?.message || pushErr || "Push send failed"),
          sent_at: new Date().toISOString(),
        })
        .eq("id", notificationId);

      pushResult = {
        ok: false,
        reason: "Push send failed",
        error: String(pushErr?.message || pushErr || "Push send failed"),
      };
    }

    return new Response(
      JSON.stringify({
        ok: true,
        message_id: msgRow?.id,
        notification_id: notificationId,
        push: pushResult,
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
