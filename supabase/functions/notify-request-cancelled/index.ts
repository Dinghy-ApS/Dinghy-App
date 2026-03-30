import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type ReqBody = { request_id?: string };

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function buildCopy({
  actorRole,
  requestTitle,
  requiresReview,
}: {
  actorRole: string;
  requestTitle: string;
  requiresReview: boolean;
}) {
  if (actorRole === "owner") {
    return {
      title: requiresReview ? "Opgaven er annulleret og under vurdering" : "Opgaven er annulleret",
      body: requiresReview
        ? `Bådejeren har annulleret "${requestTitle}". Dinghy gennemgår nu sagen manuelt.`
        : `Bådejeren har annulleret "${requestTitle}".`,
    };
  }

  return {
    title: requiresReview ? "Mekanikeren annullerede opgaven" : "Opgaven er annulleret",
    body: requiresReview
      ? `Mekanikeren har annulleret "${requestTitle}". Dinghy gennemgår nu sagen manuelt.`
      : `Mekanikeren har annulleret "${requestTitle}". Du bliver ikke opkrævet.`,
  };
}

serve(async (req) => {
  try {
    if (req.method !== "POST") return json(405, { error: "Method Not Allowed" });

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) return json(401, { error: "Missing Bearer token" });

    const authedClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await authedClient.auth.getUser();
    if (userErr || !userData?.user) return json(401, { error: "Unauthorized" });

    const body = (await req.json().catch(() => ({}))) as ReqBody;
    const requestId = String(body?.request_id || "").trim();
    if (!requestId) return json(400, { error: "request_id is required" });

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const { data: request, error: requestErr } = await admin
      .from("service_requests")
      .select(
        "id, owner_id, provider_id, accepted_provider_id, service_name, title, status, cancelled_by, cancellation_actor_role, cancellation_requires_review"
      )
      .eq("id", requestId)
      .maybeSingle();

    if (requestErr || !request?.id) return json(404, { error: "Service request not found" });
    if (String(request.status || "").toLowerCase() !== "cancelled") {
      return json(200, { ok: true, skipped: true, reason: "request_not_cancelled" });
    }

    const actorId = String(request.cancelled_by || "").trim();
    if (!actorId || actorId !== String(userData.user.id)) return json(403, { error: "Forbidden" });

    const actorRole = String(request.cancellation_actor_role || "").trim().toLowerCase();
    const counterpartId =
      actorRole === "owner"
        ? request.accepted_provider_id ?? request.provider_id ?? null
        : request.owner_id ?? null;

    if (!counterpartId) {
      return json(200, { ok: true, skipped: true, reason: "missing_counterpart" });
    }

    const { data: existingNotif } = await admin
      .from("notifications")
      .select("id")
      .eq("user_id", counterpartId)
      .eq("type", "request_cancelled")
      .eq("data->>request_id", requestId)
      .limit(1)
      .maybeSingle();

    if (existingNotif?.id) {
      return json(200, { ok: true, deduped: true, notification_id: existingNotif.id });
    }

    const requestTitle = String(request.service_name || request.title || "opgaven").trim();
    const requiresReview = request.cancellation_requires_review === true;
    const copy = buildCopy({ actorRole, requestTitle, requiresReview });

    const { data: notifRow, error: notifErr } = await admin
      .from("notifications")
      .insert({
        user_id: counterpartId,
        type: "request_cancelled",
        title: copy.title,
        body: copy.body,
        data: {
          request_id: requestId,
          job_id: requestId,
          service_request_id: requestId,
          actor_role: actorRole || null,
          requires_review: requiresReview,
        },
      })
      .select("id")
      .single();

    if (notifErr || !notifRow?.id) return json(500, { error: "Could not create notification" });

    return json(200, { ok: true, notification_id: notifRow.id });
  } catch (error) {
    return json(500, { error: String((error as Error)?.message || error) });
  }
});
