// supabase/functions/chat/index.ts

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4?target=deno";

type Role = "system" | "user" | "assistant";
type ChatMessage = { role: Role; content: string };

type ReqBody = {
  text?: string;
  threadId?: string | null;
  messages?: Array<{ role?: string; content?: unknown }>; // backward compat
};

function json(data: unknown, status = 200, extraHeaders: HeadersInit = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders,
    },
  });
}

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function clampText(s: unknown, max = 6000) {
  const str = String(s ?? "");
  return str.length > max ? str.slice(0, max) + "…" : str;
}

function safeJsonSnippet(x: unknown, max = 1800) {
  try {
    const s = JSON.stringify(x);
    return s.length > max ? s.slice(0, max) + "…" : s;
  } catch {
    return "";
  }
}

function pickTextFromBody(body: ReqBody): string {
  const direct = typeof body?.text === "string" ? body.text : "";
  if (direct.trim()) return direct.trim();

  const msgs = Array.isArray(body?.messages) ? body.messages : [];
  const lastUser = [...msgs].reverse().find((m) => m?.role === "user" && m?.content);
  const fromMsgs = typeof lastUser?.content === "string" ? (lastUser.content as string) : "";
  return fromMsgs.trim();
}

function isUuidLike(s: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
}

async function openaiChat(
  apiKey: string,
  messages: ChatMessage[],
) {
  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      messages,
    }),
  });

  const raw = await resp.text().catch(() => "");
  if (!resp.ok) {
    return { ok: false as const, status: resp.status, raw };
  }

  const data = raw ? JSON.parse(raw) : null;
  const msg = data?.choices?.[0]?.message;
  const reply: ChatMessage = {
    role: "assistant",
    content: String(msg?.content ?? "Ingen svar"),
  };
  return { ok: true as const, reply };
}

serve(async (req) => {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);

  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405, headers);

  try {
    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    if (!OPENAI_API_KEY) {
      return json({ error: "OPENAI_API_KEY mangler (Supabase secrets)" }, 500, headers);
    }
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      return json({ error: "SUPABASE_URL / SUPABASE_ANON_KEY mangler i runtime" }, 500, headers);
    }

    const authHeader = req.headers.get("authorization") ?? "";
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return json({ error: "Missing Authorization Bearer token", step: "auth_header" }, 401, headers);
    }

    // User-scoped client (RLS som brugeren)
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    // Validate user
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user?.id) {
      return json(
        { error: "Unauthorized", step: "getUser", details: userErr?.message ?? null },
        401,
        headers
      );
    }
    const userId = userData.user.id;

    // Parse body
    const body = (await req.json().catch(() => ({}))) as ReqBody;
    const text = pickTextFromBody(body);
    const threadIdInput = body?.threadId ? String(body.threadId) : null;

    if (!text) return json({ error: "Mangler text", step: "body" }, 400, headers);

    // Rate limit (DB)
    const MAX_PER_MINUTE = 12;
    const windowStartIso = new Date(Date.now() - 60_000).toISOString();

    const rl = await supabase
      .from("chat_request_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", windowStartIso);

    if (rl.error) {
      // Fail-open, men log den i response (så du kan se det i appen)
      console.log("[chat] rate-limit query error:", rl.error.message);
    } else if ((rl.count ?? 0) >= MAX_PER_MINUTE) {
      return json(
        { error: "Rate limit", step: "rate_limit", limit: MAX_PER_MINUTE, windowSeconds: 60 },
        429,
        headers
      );
    }

    // Thread verify/create
    let threadId: string | null =
      threadIdInput && isUuidLike(threadIdInput) ? threadIdInput : null;

    if (threadId) {
      const t = await supabase.from("chat_threads").select("id").eq("id", threadId).maybeSingle();
      if (t.error || !t.data?.id) threadId = null;
    }

    if (!threadId) {
      const title = clampText(text, 60);
      const ins = await supabase
        .from("chat_threads")
        .insert({ user_id: userId, title })
        .select("id")
        .single();

      if (ins.error || !ins.data?.id) {
        return json(
          { error: "Kunne ikke oprette chat thread", step: "thread_insert", details: ins.error?.message ?? null },
          500,
          headers
        );
      }
      threadId = String(ins.data.id);
    }

    // Best-effort request log (ignorer fejl)
    const log1 = await supabase.from("chat_request_logs").insert({ user_id: userId, thread_id: threadId });
    if (log1.error) console.log("[chat] chat_request_logs insert error:", log1.error.message);

    // Store user message
    const userMsg = await supabase.from("chat_messages").insert({
      thread_id: threadId,
      role: "user",
      content: clampText(text, 6000),
    });

    if (userMsg.error) {
      return json(
        { error: "Kunne ikke gemme besked", step: "user_msg_insert", details: userMsg.error.message },
        500,
        headers
      );
    }

    // Load history (server-side slice)
    const HISTORY_LIMIT = 18;
    const hist = await supabase
      .from("chat_messages")
      .select("role, content, created_at")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT);

    if (hist.error) {
      return json(
        { error: "Kunne ikke hente historik", step: "history_select", details: hist.error.message },
        500,
        headers
      );
    }

    const history: ChatMessage[] = (hist.data ?? [])
      .slice()
      .reverse()
      .map((m: any) => ({ role: (m.role as Role) ?? "user", content: String(m.content ?? "") }))
      .filter((m) => m.role === "user" || m.role === "assistant");

    // HarborHub context (best effort)
    const boatsRes = await supabase
      .from("boats")
      .select("id,name,type,brand,model,year,length,created_at")
      .eq("owner_id", userId)
      .order("created_at", { ascending: false })
      .limit(3);

    const reqsRes = await supabase
      .from("service_requests")
      .select("id,service_name,service_type,status,accepted_price,budget,created_at,updated_at,boat_id")
      .eq("owner_id", userId)
      .order("updated_at", { ascending: false })
      .limit(5);

    // Hvis dine RLS/policies blokerer her, så crasher vi ikke — vi logger bare.
    if (boatsRes.error) console.log("[chat] boats select error:", boatsRes.error.message);
    if (reqsRes.error) console.log("[chat] service_requests select error:", reqsRes.error.message);

    const contextLines = [
      boatsRes.data?.length ? `Både (seneste 3): ${safeJsonSnippet(boatsRes.data)}` : null,
      reqsRes.data?.length ? `Service requests (seneste 5): ${safeJsonSnippet(reqsRes.data)}` : null,
    ].filter(Boolean);

    const system: ChatMessage = {
      role: "system",
      content: [
        "Du er HarborHub-assistenten.",
        "Svar kort og på dansk.",
        "Hvis der mangler info, så stil et opklarende spørgsmål.",
        "Hvis brugeren spørger om priser, giv realistiske intervaller og forklar hvad prisen afhænger af.",
        "Du må kun bruge brugerdata der står i 'Kontekst' nedenfor. Hvis noget ikke er i konteksten, sig at du ikke kan se det.",
        contextLines.length ? "\n---\nKontekst:\n" + contextLines.join("\n") : "",
      ].join("\n"),
    };

    const ai = await openaiChat(OPENAI_API_KEY, [system, ...history]);
    if (!ai.ok) {
      // best-effort log til DB
      const log2 = await supabase.from("chat_request_logs").insert({
        user_id: userId,
        thread_id: threadId,
        status: ai.status,
        error: clampText(ai.raw, 800),
      });
      if (log2.error) console.log("[chat] chat_request_logs error insert:", log2.error.message);

      return json(
        { error: "OpenAI fejl", step: "openai", status: ai.status, details: clampText(ai.raw, 1500) },
        502,
        headers
      );
    }

    const assistantText = clampText(ai.reply.content, 6000);

    const aiMsg = await supabase.from("chat_messages").insert({
      thread_id: threadId,
      role: "assistant",
      content: assistantText,
    });
    if (aiMsg.error) console.log("[chat] assistant msg insert error:", aiMsg.error.message);

    return json({ threadId, reply: { role: "assistant", content: assistantText } }, 200, headers);
  } catch (e) {
    console.log("[chat] crash:", e);
    return json(
      { error: "Unhandled", step: "catch", details: String((e as any)?.message ?? e) },
      500,
      headers
    );
  }
});
