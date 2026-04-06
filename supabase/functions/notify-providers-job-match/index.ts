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

function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function extractRequestedServiceTypes(job: any): string[] {
  const out = new Set<string>();

  const canonicalType = String(job?.category_key || "").trim();
  if (canonicalType) out.add(canonicalType);

  const directType = String(job?.service_type || "").trim();
  if (directType) out.add(directType);

  const payload = job?.payload && typeof job.payload === "object" ? job.payload : null;
  const payloadTypes = Array.isArray(payload?.service_types) ? payload.service_types : [];
  for (const t of payloadTypes) {
    const s = String(t || "").trim();
    if (s) out.add(s);
  }

  const payloadServices = Array.isArray(payload?.services) ? payload.services : [];
  for (const item of payloadServices) {
    const s = String(item?.id || "").trim();
    if (s) out.add(s);
  }

  return Array.from(out);
}

function extractJobLocation(job: any): { lat: number; lng: number; label: string } | null {
  const loc = job?.location && typeof job.location === "object" ? job.location : null;
  if (!loc) return null;

  const lat = toNum((loc as any).lat ?? (loc as any).latitude);
  const lng = toNum((loc as any).lng ?? (loc as any).longitude);
  if (lat == null || lng == null) return null;

  const label = String((loc as any).label || (loc as any).address || "").trim();
  return { lat, lng, label };
}

function extractProviderLocation(provider: any): { lat: number; lng: number } | null {
  const geo = provider?.geo && typeof provider.geo === "object" ? provider.geo : null;
  if (!geo) return null;

  const lat = toNum((geo as any).lat ?? (geo as any).latitude);
  const lng = toNum((geo as any).lng ?? (geo as any).longitude);
  if (lat == null || lng == null) return null;
  return { lat, lng };
}

function statusFromPushCounts(okCount: number, failCount: number): "sent" | "partial" | "failed" {
  if (failCount === 0) return "sent";
  if (okCount > 0) return "partial";
  return "failed";
}

serve(async (req) => {
  try {
    if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    // verify_jwt=false => manuel auth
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
      .select("id, owner_id, status, title, service_name, category_key, service_type, payload, location")
      .eq("id", jobId)
      .single();

    if (jobErr || !job?.id || !job?.owner_id) {
      return new Response(JSON.stringify({ error: "Service request not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Kun opgaveejer må trigge denne udsendelse.
    if (String(job.owner_id) !== String(callerUserId)) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (String(job.status || "").toLowerCase() !== "open") {
      return new Response(JSON.stringify({ ok: true, ignored: "job_not_open" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const requestedServiceTypes = extractRequestedServiceTypes(job);
    if (!requestedServiceTypes.length) {
      return new Response(JSON.stringify({ ok: true, ignored: "missing_service_types" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const jobLoc = extractJobLocation(job);
    if (!jobLoc) {
      return new Response(JSON.stringify({ ok: true, ignored: "missing_job_location" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: providersRows, error: providersErr } = await admin
      .from("providers")
      .select("profile_id, active, services, willing_to_travel_km, geo")
      .eq("active", true);

    if (providersErr) {
      return new Response(JSON.stringify({ error: "Could not load providers", details: providersErr.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const requestedSet = new Set(requestedServiceTypes.map(String));
    const matches: Array<{
      providerId: string;
      distanceKm: number;
    }> = [];

    for (const p of providersRows || []) {
      const providerId = String((p as any)?.profile_id || "").trim();
      if (!providerId) continue;
      if (providerId === String(job.owner_id)) continue;

      const providerServices = Array.isArray((p as any)?.services)
        ? (p as any).services.map((x: unknown) => String(x))
        : [];
      if (!providerServices.length) continue;

      const intersects = providerServices.some((s: string) => requestedSet.has(s));
      if (!intersects) continue;

      const providerGeo = extractProviderLocation(p);
      const providerKm = toNum((p as any)?.willing_to_travel_km);
      if (!providerGeo || providerKm == null || providerKm < 0) continue;

      const distanceKm = haversineKm(
        providerGeo.lat,
        providerGeo.lng,
        jobLoc.lat,
        jobLoc.lng
      );

      if (!Number.isFinite(distanceKm)) continue;
      if (distanceKm > providerKm) continue;

      matches.push({ providerId, distanceKm });
    }

    if (!matches.length) {
      return new Response(JSON.stringify({ ok: true, matched: 0, notified: 0 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Idempotens: undgå dubletter ved retry
    const { data: existingNotifs } = await admin
      .from("notifications")
      .select("id, data")
      .eq("type", "provider_job_match")
      .eq("data->>job_id", String(job.id));

    const alreadyProviderIds = new Set<string>();
    for (const n of existingNotifs || []) {
      const providerId = String((n as any)?.data?.provider_id || "").trim();
      if (providerId) alreadyProviderIds.add(providerId);
    }

    const requestTitle = String(job.service_name || job.title || "Ny opgave").trim();
    const bodyLocation = jobLoc.label ? ` nær ${jobLoc.label}` : "";

    let notified = 0;
    const createdNotificationIds: string[] = [];
    const skippedExisting: string[] = [];

    for (const m of matches) {
      if (alreadyProviderIds.has(m.providerId)) {
        skippedExisting.push(m.providerId);
        continue;
      }

      const notifTitle = "Ny opgave i dit område";
      const notifBody = `${requestTitle}${bodyLocation}. Matcher dine valgte ydelser.`;

      const { data: notifRow, error: notifErr } = await admin
        .from("notifications")
        .insert({
          user_id: m.providerId,
          type: "provider_job_match",
          title: notifTitle,
          body: notifBody,
          data: {
            job_id: job.id,
            service_request_id: job.id,
            provider_id: m.providerId,
            owner_id: job.owner_id,
            distance_km: Number(m.distanceKm.toFixed(1)),
          },
        })
        .select("id")
        .single();

      if (notifErr || !notifRow?.id) continue;

      const notificationId = notifRow.id;
      createdNotificationIds.push(notificationId);
      notified++;

      const { data: tokenRows, error: tokenErr } = await admin
        .from("push_tokens")
        .select("token")
        .eq("user_id", m.providerId)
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
        continue;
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
        continue;
      }

      const messages = tokens.map((to) => ({
        to,
        sound: "default",
        title: notifTitle,
        body: notifBody,
        data: {
          type: "provider_job_match",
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

      const status = statusFromPushCounts(okCount, failCount);
      const errMsg = failCount > 0 ? JSON.stringify(failures.slice(0, 5)) : null;

      await admin
        .from("notifications")
        .update({
          status,
          error: errMsg,
          sent_at: new Date().toISOString(),
        })
        .eq("id", notificationId);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        job_id: job.id,
        matched: matches.length,
        notified,
        created_notification_ids: createdNotificationIds,
        skipped_existing_provider_ids: skippedExisting,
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
