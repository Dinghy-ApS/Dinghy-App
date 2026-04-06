// supabase/functions/chat/index.ts

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4?target=deno";

type Role = "system" | "user" | "assistant" | "tool";

interface ChatMessage {
  role: Role;
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
}

interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

type ReqBody = {
  text?: string;
  threadId?: string | null;
  messages?: Array<{ role?: string; content?: unknown }>;
};

type UserRole = "owner" | "provider";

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

function safeJsonSnippet(x: unknown, max = 3000) {
  try {
    const s = JSON.stringify(x, null, 0);
    return s.length > max ? s.slice(0, max) + "…" : s;
  } catch {
    return "{}";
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

function normalizeUserRole(value: unknown): UserRole {
  const s = String(value || "").trim().toLowerCase();
  return s === "provider" ? "provider" : "owner";
}

// ──────────────────────────────────────────────
// Tool definitions for OpenAI function calling
// ──────────────────────────────────────────────
const OWNER_TOOLS = [
  {
    type: "function",
    function: {
      name: "get_boats",
      description:
        "Hent alle brugerens registrerede både med alle detaljer (navn, type, mærke, model, år, længde, motor, materiale, hjemhavn mv.).",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_service_requests",
      description:
        "Hent brugerens serviceopgaver som bådejer. Returnerer opgavenavn, type, status, pris, budget, lokation og deadline.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            description:
              "Filtrer på status. Gyldige værdier: pending, active, completed, cancelled. Udelad for alle.",
          },
          boat_id: {
            type: "string",
            description: "Filtrer på en specifik båds ID (valgfrit).",
          },
          limit: {
            type: "number",
            description: "Maksimalt antal resultater (standard 10, maks 30).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_bids",
      description:
        "Hent bud på brugerens serviceopgaver. Viser pris, besked, status og hvornår buddet blev afgivet.",
      parameters: {
        type: "object",
        properties: {
          service_request_id: {
            type: "string",
            description: "Filtrer på én specifik serviceopgave-ID (valgfrit).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_service_book",
      description:
        "Hent brugerens serviceprotokol / vedligeholdelseshistorik. Viser servicetitel, dato, næste service-dato og timetal.",
      parameters: {
        type: "object",
        properties: {
          boat_id: {
            type: "string",
            description: "Filtrer på en specifik båds ID. Udelad for alle både.",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_profile",
      description: "Hent brugerens profiloplysninger (navn, e-mail, telefon, rolle).",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
];

const PROVIDER_TOOLS = [
  {
    type: "function",
    function: {
      name: "get_provider_jobs",
      description:
        "Hent mekanikerens egne opgaver. Returnerer opgavenavn, status, pris, lokation, transportform og relevante tidspunkter.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            description:
              "Filtrer på status. Typiske værdier: assigned, in_progress, completed, paid, reviewed.",
          },
          limit: {
            type: "number",
            description: "Maksimalt antal resultater (standard 10, maks 30).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_provider_reviews",
      description:
        "Hent mekanikerens seneste anmeldelser fra bådejere med rating, kommentar og dato.",
      parameters: {
        type: "object",
        properties: {
          limit: {
            type: "number",
            description: "Maksimalt antal anmeldelser (standard 10, maks 20).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_provider_payouts",
      description:
        "Hent mekanikerens udbetalinger med status, dato og beløb.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            description:
              "Filtrer på status. Typiske værdier: succeeded, pending, failed.",
          },
          limit: {
            type: "number",
            description: "Maksimalt antal udbetalinger (standard 10, maks 30).",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_provider_profile",
      description:
        "Hent mekanikerens profiloplysninger, firmanavn, base-adresse, Stripe-status og ratingsummering.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_profile",
      description: "Hent brugerens profiloplysninger (navn, e-mail, telefon, rolle).",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
];

function getToolsForRole(role: UserRole) {
  return role === "provider" ? PROVIDER_TOOLS : OWNER_TOOLS;
}

function buildSystemPrompt(role: UserRole): ChatMessage {
  if (role === "provider") {
    return {
      role: "system",
      content: [
        "Du er Dinghy-assistenten — en hjælpsom AI-assistent i Dinghy-appen til mekanikere.",
        "Svar altid på dansk og vær kortfattet og præcis.",
        "Du har adgang til mekanikerens egne data via tools (get_provider_jobs, get_provider_reviews, get_provider_payouts, get_provider_profile, get_profile).",
        "Brug ALTID de relevante tools, når brugeren spørger om egne opgaver, kalender, anmeldelser, udbetalinger eller profil.",
        "Ved spørgsmål om kalender skal du bruge get_provider_jobs og fokusere på confirmed_time, proposed_time, deadline_at og status.",
        "Ved spørgsmål om anmeldelser skal du bruge get_provider_reviews.",
        "Ved spørgsmål om udbetalinger skal du bruge get_provider_payouts.",
        "Hvis noget ikke kan besvares med brugerens data, sig det ærligt.",
        "Formater svar pænt med linjeskift der hvor det giver mening. Undgå markdown headers.",
      ].join("\n"),
    };
  }

  return {
    role: "system",
    content: [
      "Du er Dinghy-assistenten — en hjælpsom AI-assistent i Dinghy-appen til bådejere.",
      "Svar altid på dansk og vær kortfattet og præcis.",
      "Du har adgang til brugerens egne data via tools (get_boats, get_service_requests, get_bids, get_service_book, get_profile).",
      "Brug ALTID de relevante tools, når brugeren spørger om sin egen data (både, opgaver, bud, servicehistorik osv.).",
      "Kald kun tools du faktisk har brug for — kombiner gerne flere tools i én respons.",
      "Hvis noget ikke kan besvares med brugerens data, sig det ærligt.",
      "Hvis brugeren spørger om priser generelt, giv realistiske intervaller og forklar hvad prisen afhænger af.",
      "Formater svar pænt med linjeskift der hvor det giver mening. Undgå markdown headers.",
    ].join("\n"),
  };
}

// ──────────────────────────────────────────────
// Tool execution — fetches real data from DB
// Uses adminClient (service role) to avoid RLS issues;
// user identity is enforced via explicit userId filter.
// ──────────────────────────────────────────────
async function executeTool(
  db: ReturnType<typeof createClient>,
  userId: string,
  toolName: string,
  args: Record<string, unknown>
): Promise<unknown> {
  try {
    switch (toolName) {
      case "get_boats": {
        const { data, error } = await db
          .from("boats")
          .select("id,name,model,type,year,length,width,draft,preferred_harbor,created_at")
          .eq("owner_id", userId)
          .order("created_at", { ascending: false });
        if (error) {
          console.log("[chat:tool:get_boats] error:", error.message);
          return { error: error.message };
        }
        return data ?? [];
      }

      case "get_service_requests": {
        const limit = Math.min(Number(args.limit ?? 10), 30);
        let q = db
          .from("service_requests")
          .select(
            "id,service_name,category_key,service_type,status,description,location,accepted_price,budget,deadline_type,deadline_at,bids_count,accepted_at,started_at,completed_at,created_at,updated_at,boat_id"
          )
          .eq("owner_id", userId)
          .order("updated_at", { ascending: false })
          .limit(limit);

        if (args.status) q = q.eq("status", String(args.status));
        if (args.boat_id) q = q.eq("boat_id", String(args.boat_id));

        const { data, error } = await q;
        if (error) {
          console.log("[chat:tool:get_service_requests] error:", error.message);
          return { error: error.message };
        }
        return data ?? [];
      }

      case "get_bids": {
        const { data: reqs, error: reqErr } = await db
          .from("service_requests")
          .select("id")
          .eq("owner_id", userId);

        if (reqErr) {
          console.log("[chat:tool:get_bids] reqs error:", reqErr.message);
          return { error: reqErr.message };
        }
        const allReqIds = (reqs ?? []).map((r: { id: string }) => r.id);
        if (allReqIds.length === 0) return [];

        let q = db
          .from("bids")
          .select("id,service_request_id,price,price_type,hourly_rate,estimated_hours,transport_cost,materials_cost,message,status,created_at")
          .order("created_at", { ascending: false })
          .limit(30);

        if (args.service_request_id) {
          q = q.eq("service_request_id", String(args.service_request_id));
        } else {
          q = q.in("service_request_id", allReqIds);
        }

        const { data, error } = await q;
        if (error) {
          console.log("[chat:tool:get_bids] bids error:", error.message);
          return { error: error.message };
        }
        return data ?? [];
      }

      case "get_service_book": {
        // service_entries has owner_id directly — no need to go via boats
        let q = db
          .from("service_entries")
          .select(
            "id,boat_id,title,description,category_key,service_type,category_root,entry_date,next_due_date,next_due_hours,engine_hours,amount_minor,currency,entry_state,created_at"
          )
          .eq("owner_id", userId)
          .order("entry_date", { ascending: false })
          .limit(30);

        if (args.boat_id) q = q.eq("boat_id", String(args.boat_id));

        const { data, error } = await q;
        if (error) {
          console.log("[chat:tool:get_service_book] error:", error.message);
          return { error: error.message };
        }
        return data ?? [];
      }

      case "get_profile": {
        const { data, error } = await db
          .from("profiles")
          .select("id,full_name,email,phone,role,created_at")
          .eq("id", userId)
          .maybeSingle();
        if (error) {
          console.log("[chat:tool:get_profile] error:", error.message);
          return { error: error.message };
        }
        return data ?? {};
      }

      case "get_provider_jobs": {
        const limit = Math.min(Number(args.limit ?? 10), 30);
        let q = db
          .from("service_requests")
          .select(
            "id,service_name,category_key,service_type,status,description,location,accepted_price,budget,deadline_type,deadline_at,accepted_at,started_at,completed_at,created_at,updated_at,flow_step,proposed_time,confirmed_time,transport_mode,owner_delivery_distance_km,provider_id,accepted_provider_id"
          )
          .or(`provider_id.eq.${userId},accepted_provider_id.eq.${userId}`)
          .order("updated_at", { ascending: false })
          .limit(limit);

        if (args.status) q = q.eq("status", String(args.status));

        const { data, error } = await q;
        if (error) {
          console.log("[chat:tool:get_provider_jobs] error:", error.message);
          return { error: error.message };
        }
        return data ?? [];
      }

      case "get_provider_reviews": {
        const limit = Math.min(Number(args.limit ?? 10), 20);
        const { data, error } = await db
          .from("reviews")
          .select("id,service_request_id,rating,comment,created_at")
          .eq("provider_id", userId)
          .order("created_at", { ascending: false })
          .limit(limit);

        if (error) {
          console.log("[chat:tool:get_provider_reviews] error:", error.message);
          return { error: error.message };
        }

        const reviews = data ?? [];
        const requestIds = reviews
          .map((r: { service_request_id?: string | null }) => String(r?.service_request_id || ""))
          .filter(Boolean);

        let requestTitleById = new Map<string, string>();
        if (requestIds.length > 0) {
          const { data: reqData, error: reqError } = await db
            .from("service_requests")
            .select("id,title,service_name,category_key,service_type")
            .in("id", requestIds);

          if (reqError) {
            console.log("[chat:tool:get_provider_reviews] service request lookup error:", reqError.message);
          } else {
            requestTitleById = new Map(
              (reqData ?? []).map((row: { id: string; title?: string | null; service_name?: string | null; category_key?: string | null; service_type?: string | null }) => [
                String(row.id),
                String(row.title ?? row.service_name ?? row.category_key ?? row.service_type ?? "").trim(),
              ])
            );
          }
        }

        return reviews.map((review: { service_request_id?: string | null }) => ({
          ...review,
          service_title: requestTitleById.get(String(review?.service_request_id || "")) || null,
        }));
      }

      case "get_provider_payouts": {
        const limit = Math.min(Number(args.limit ?? 10), 30);
        let q = db
          .from("payments")
          .select("id,service_request_id,amount,fee_amount,net_amount,currency,status,created_at,updated_at,provider,external_id,payee_id")
          .eq("payee_id", userId)
          .order("created_at", { ascending: false })
          .limit(limit);

        if (args.status) q = q.eq("status", String(args.status));

        const { data, error } = await q;
        if (error) {
          console.log("[chat:tool:get_provider_payouts] error:", error.message);
          return { error: error.message };
        }

        return (data ?? []).map((payment: Record<string, unknown>) => {
          const amount = Number(payment?.amount);
          const fee = Number(payment?.fee_amount);
          const net = Number(payment?.net_amount);

          return {
            ...payment,
            amount_dkk: Number.isFinite(amount) ? amount / 100 : null,
            fee_dkk: Number.isFinite(fee) ? fee / 100 : null,
            net_amount_dkk:
              Number.isFinite(net)
                ? net / 100
                : Number.isFinite(amount)
                  ? Math.max(0, (amount - (Number.isFinite(fee) ? fee : 0)) / 100)
                  : null,
          };
        });
      }

      case "get_provider_profile": {
        const [{ data: profile, error: profileError }, { data: provider, error: providerError }] =
          await Promise.all([
            db
              .from("profiles")
              .select("id,full_name,email,phone,role,created_at")
              .eq("id", userId)
              .maybeSingle(),
            db
              .from("providers")
              .select("profile_id,company_name,base_address,willing_to_travel_km,charges_enabled,active,rating,rating_sum,rating_count,review_count")
              .eq("profile_id", userId)
              .maybeSingle(),
          ]);

        if (profileError) {
          console.log("[chat:tool:get_provider_profile] profile error:", profileError.message);
          return { error: profileError.message };
        }
        if (providerError) {
          console.log("[chat:tool:get_provider_profile] provider error:", providerError.message);
          return { error: providerError.message };
        }

        return {
          ...(profile ?? {}),
          provider_profile_id: provider?.profile_id ?? null,
          company_name: provider?.company_name ?? null,
          base_address: provider?.base_address ?? null,
          willing_to_travel_km: provider?.willing_to_travel_km ?? null,
          charges_enabled: provider?.charges_enabled ?? false,
          active: provider?.active ?? false,
          rating: provider?.rating ?? null,
          rating_sum: provider?.rating_sum ?? null,
          rating_count: provider?.rating_count ?? provider?.review_count ?? 0,
        };
      }

      default:
        return { error: `Ukendt tool: ${toolName}` };
    }
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    console.log("[chat:tool] crash in", toolName, ":", msg);
    return { error: msg };
  }
}

// ──────────────────────────────────────────────
// Agentic loop: runs until no more tool calls
// ──────────────────────────────────────────────
async function runAgentLoop(
  apiKey: string,
  initialMessages: ChatMessage[],
  db: ReturnType<typeof createClient>,
  userId: string,
  tools: unknown[],
  maxIterations = 5
): Promise<{ ok: true; reply: ChatMessage } | { ok: false; status: number; raw: string }> {
  const messages: ChatMessage[] = [...initialMessages];

  for (let i = 0; i < maxIterations; i++) {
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
        tools,
        tool_choice: "auto",
      }),
    });

    const raw = await resp.text().catch(() => "");
    if (!resp.ok) return { ok: false, status: resp.status, raw };

    const data = raw ? JSON.parse(raw) : null;
    const choice = data?.choices?.[0];
    const msg = choice?.message as ChatMessage | undefined;

    if (!msg) return { ok: false, status: 500, raw: "No message in response" };

    // Add assistant turn to context
    messages.push(msg);

    // Done — no tool calls
    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      return { ok: true, reply: { role: "assistant", content: msg.content ?? "" } };
    }

    // Execute each tool call and add results
    for (const toolCall of msg.tool_calls) {
      const toolName = toolCall.function.name;
      let toolArgs: Record<string, unknown> = {};
      try {
        toolArgs = JSON.parse(toolCall.function.arguments ?? "{}");
      } catch {
        // keep empty
      }

      const result = await executeTool(db, userId, toolName, toolArgs);

      messages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: safeJsonSnippet(result, 4000),
      });
    }
  }

  // Safety fallback if max iterations hit
  return {
    ok: true,
    reply: { role: "assistant", content: "Beklager, jeg kunne ikke finde et svar. Prøv at stille spørgsmålet igen." },
  };
}

// ──────────────────────────────────────────────
// Main handler
// ──────────────────────────────────────────────
serve(async (req) => {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);

  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405, headers);

  try {
    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    if (!OPENAI_API_KEY)
      return json({ error: "OPENAI_API_KEY mangler (Supabase secrets)" }, 500, headers);
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY)
      return json({ error: "SUPABASE_URL / SUPABASE_ANON_KEY mangler i runtime" }, 500, headers);

    const authHeader = req.headers.get("authorization") ?? "";
    if (!authHeader.toLowerCase().startsWith("bearer "))
      return json({ error: "Missing Authorization Bearer token" }, 401, headers);

    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    // User-scoped client — only used to validate the JWT
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user?.id)
      return json({ error: "Unauthorized", details: userErr?.message ?? null }, 401, headers);

    const userId = userData.user.id;

    // Service role client — used for tool data queries (bypasses RLS; safe since userId is validated above)
    const adminClient = SUPABASE_SERVICE_ROLE_KEY
      ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        })
      : supabase; // fallback to user-scoped if key unavailable

    const { data: profileRow, error: profileErr } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    if (profileErr) {
      console.log("[chat] profile role lookup error:", profileErr.message);
    }

    const userRole = normalizeUserRole(profileRow?.role ?? userData.user.user_metadata?.role);
    const tools = getToolsForRole(userRole);

    const body = (await req.json().catch(() => ({}))) as ReqBody;
    const text = pickTextFromBody(body);
    const threadIdInput = body?.threadId ? String(body.threadId) : null;

    if (!text) return json({ error: "Mangler text" }, 400, headers);

    // Rate limit
    const MAX_PER_MINUTE = 12;
    const windowStartIso = new Date(Date.now() - 60_000).toISOString();
    const rl = await supabase
      .from("chat_request_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", windowStartIso);

    if (rl.error) {
      console.log("[chat] rate-limit query error:", rl.error.message);
    } else if ((rl.count ?? 0) >= MAX_PER_MINUTE) {
      return json({ error: "Rate limit", limit: MAX_PER_MINUTE, windowSeconds: 60 }, 429, headers);
    }

    // Thread verify/create
    let threadId: string | null =
      threadIdInput && isUuidLike(threadIdInput) ? threadIdInput : null;

    if (threadId) {
      const t = await supabase.from("chat_threads").select("id").eq("id", threadId).maybeSingle();
      if (t.error || !t.data?.id) threadId = null;
    }

    if (!threadId) {
      const ins = await supabase
        .from("chat_threads")
        .insert({ user_id: userId, title: clampText(text, 60) })
        .select("id")
        .single();

      if (ins.error || !ins.data?.id)
        return json({ error: "Kunne ikke oprette chat thread", details: ins.error?.message ?? null }, 500, headers);

      threadId = String(ins.data.id);
    }

    // Log request (best effort)
    const log1 = await supabase.from("chat_request_logs").insert({ user_id: userId, thread_id: threadId });
    if (log1.error) console.log("[chat] chat_request_logs insert error:", log1.error.message);

    // Store user message
    const userMsg = await supabase.from("chat_messages").insert({
      thread_id: threadId,
      role: "user",
      content: clampText(text, 6000),
    });
    if (userMsg.error)
      return json({ error: "Kunne ikke gemme besked", details: userMsg.error.message }, 500, headers);

    // Load conversation history (user + assistant only — no tool messages stored)
    const HISTORY_LIMIT = 16;
    const hist = await supabase
      .from("chat_messages")
      .select("role, content, created_at")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT);

    if (hist.error)
      return json({ error: "Kunne ikke hente historik", details: hist.error.message }, 500, headers);

    const history: ChatMessage[] = (hist.data ?? [])
      .slice()
      .reverse()
      .map((m: { role: string; content: string }) => ({
        role: (m.role as Role) ?? "user",
        content: String(m.content ?? ""),
      }))
      .filter((m: ChatMessage) => m.role === "user" || m.role === "assistant");

    // System prompt
    const system = buildSystemPrompt(userRole);

    // Run the agentic loop (uses adminClient for tool queries to avoid RLS issues)
    const result = await runAgentLoop(OPENAI_API_KEY, [system, ...history], adminClient, userId, tools);

    if (!result.ok) {
      await supabase.from("chat_request_logs").insert({
        user_id: userId,
        thread_id: threadId,
        status: result.status,
        error: clampText(result.raw, 800),
      });
      return json(
        { error: "OpenAI fejl", status: result.status, details: clampText(result.raw, 1500) },
        502,
        headers
      );
    }

    const assistantText = clampText(result.reply.content, 6000);

    const aiMsg = await supabase.from("chat_messages").insert({
      thread_id: threadId,
      role: "assistant",
      content: assistantText,
    });
    if (aiMsg.error) console.log("[chat] assistant msg insert error:", aiMsg.error.message);

    return json({ threadId, reply: { role: "assistant", content: assistantText } }, 200, headers);
  } catch (e) {
    console.log("[chat] crash:", e);
    return json({ error: "Unhandled", details: String((e as Error)?.message ?? e) }, 500, headers);
  }
});
