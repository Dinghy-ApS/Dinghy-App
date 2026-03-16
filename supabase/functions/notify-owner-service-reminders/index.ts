import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type ReqBody = { boat_id?: string | null };

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_MAX_CHUNK = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function trimOrNull(value: unknown): string | null {
  const out = String(value || "").trim();
  return out || null;
}

function parseDateOnly(value: unknown): Date | null {
  const raw = trimOrNull(value);
  if (!raw) return null;
  const date = new Date(`${raw}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function fmtDateDa(date: Date | null): string {
  if (!date) return "";
  try {
    return new Intl.DateTimeFormat("da-DK", { dateStyle: "medium" }).format(date);
  } catch {
    return "";
  }
}

type ReminderBucket = "30_days" | "7_days" | "1_day" | "today" | "overdue";

function classifyReminderBucket(nextDueDate: Date, now: Date): ReminderBucket | null {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const due = new Date(nextDueDate);
  due.setHours(0, 0, 0, 0);

  const diffDays = Math.round((due.getTime() - today.getTime()) / DAY_MS);

  if (diffDays < 0)          return "overdue";
  if (diffDays === 0)         return "today";
  if (diffDays === 1)         return "1_day";
  if (diffDays <= 7)          return "7_days";
  if (diffDays <= 30)         return "30_days";
  return null;
}

function buildCopy(entry: any, bucket: ReminderBucket) {
  const title = String(entry?.title || "Service").trim() || "Service";
  const date = fmtDateDa(parseDateOnly(entry?.next_due_date));

  switch (bucket) {
    case "overdue":
      return {
        title: "Service er forfaldet ⚠️",
        body: date
          ? `"${title}" skulle have været udført senest ${date}.`
          : `"${title}" er forfaldet — tjek servicebogen.`,
      };
    case "today":
      return {
        title: "Service i dag",
        body: `"${title}" er planlagt til i dag${date ? ` (${date})` : ""}.`,
      };
    case "1_day":
      return {
        title: "Service i morgen",
        body: `"${title}" er planlagt til i morgen${date ? ` (${date})` : ""}.`,
      };
    case "7_days":
      return {
        title: "Service inden for en uge",
        body: date ? `"${title}" bør udføres senest ${date}.` : `"${title}" nærmer sig inden for 7 dage.`,
      };
    case "30_days":
    default:
      return {
        title: "Service om ca. en måned",
        body: date ? `"${title}" er planlagt til ${date}.` : `"${title}" nærmer sig næste service.`,
      };
  }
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
    const boatId = trimOrNull(body?.boat_id);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    let entriesQuery = admin
      .from("service_entries")
      .select("id, boat_id, owner_id, title, next_due_date")
      .eq("owner_id", callerUserId)
      .not("next_due_date", "is", null)
      .order("next_due_date", { ascending: true })
      .limit(200);

    if (boatId) entriesQuery = entriesQuery.eq("boat_id", boatId);

    const { data: entries, error: entriesErr } = await entriesQuery;
    if (entriesErr) {
      return new Response(JSON.stringify({ error: entriesErr.message || "Could not load service entries" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const now = new Date();
    const eligible = (entries || [])
      .map((entry: any) => {
        const dueDate = parseDateOnly(entry?.next_due_date);
        const bucket = dueDate ? classifyReminderBucket(dueDate, now) : null;
        return bucket ? { entry, bucket, dueDate } : null;
      })
      .filter(Boolean) as Array<{ entry: any; bucket: ReminderBucket; dueDate: Date }>;

    if (!eligible.length) {
      return new Response(JSON.stringify({ ok: true, skipped: true, reason: "no_due_entries" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: tokenRows } = await admin
      .from("push_tokens")
      .select("token")
      .eq("user_id", callerUserId)
      .eq("enabled", true);

    const tokens = (tokenRows || [])
      .map((row: any) => String(row?.token || "").trim())
      .filter((token: string) => token.startsWith("ExponentPushToken"));

    let created = 0;
    let deduped = 0;

    for (const item of eligible) {
      const entryId = String(item.entry.id);
      const dueKey = trimOrNull(item.entry.next_due_date) || item.dueDate.toISOString();
      const bucket = item.bucket;

      const { data: existingNotif } = await admin
        .from("notifications")
        .select("id")
        .eq("user_id", callerUserId)
        .eq("type", "service_reminder")
        .eq("data->>entry_id", entryId)
        .eq("data->>reminder_bucket", bucket)
        .eq("data->>due_key", dueKey)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingNotif?.id) {
        deduped += 1;
        continue;
      }

      const copy = buildCopy(item.entry, bucket);
      const { data: notifRow, error: notifErr } = await admin
        .from("notifications")
        .insert({
          user_id: callerUserId,
          type: "service_reminder",
          title: copy.title,
          body: copy.body,
          data: {
            entry_id: entryId,
            boat_id: item.entry.boat_id,
            due_key: dueKey,
            reminder_bucket: bucket,
          },
        })
        .select("id")
        .single();

      if (notifErr || !notifRow?.id) continue;
      created += 1;

      if (!tokens.length) continue;

      const messages = tokens.map((to) => ({
        to,
        sound: "default",
        title: copy.title,
        body: copy.body,
        data: {
          type: "service_reminder",
          entry_id: entryId,
          boat_id: item.entry.boat_id,
          notification_id: notifRow.id,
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

        for (const pushItem of dataArr) {
          if (pushItem?.status === "ok") okCount++;
          else {
            failCount++;
            failures.push(pushItem);
          }
        }

        if (!res.ok) {
          failCount += Math.max(0, batch.length - dataArr.length);
        }
      }

      await admin
        .from("notifications")
        .update({
          status: failCount === 0 ? "sent" : okCount > 0 ? "partial" : "failed",
          error: failCount > 0 ? JSON.stringify(failures.slice(0, 5)) : null,
          sent_at: new Date().toISOString(),
        })
        .eq("id", notifRow.id);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        notifications_created: created,
        notifications_deduped: deduped,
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

