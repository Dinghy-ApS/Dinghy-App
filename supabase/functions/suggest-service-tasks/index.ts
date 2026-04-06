// supabase/functions/suggest-service-tasks/index.ts
//
// POST { boat_id: string }
// Fetches the boat, optionally queries DMA Skibsregistret,
// then calls Anthropic Claude to return 5-8 service task suggestions.
//
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4?target=deno";
import { enforceUserRateLimit } from "../_shared/rate-limit.ts";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

async function loadCategoryKeys(admin: ReturnType<typeof createClient>): Promise<string[]> {
  const { data, error } = await admin
    .from("service_categories")
    .select("key,parent_key,level,is_active")
    .order("sort_order", { ascending: true })
    .order("key", { ascending: true });

  if (error || !Array.isArray(data)) {
    console.warn("[suggest-service-tasks] could not load service_categories:", error?.message || error);
    return ["misc.custom"];
  }

  const keys = data
    .filter((row: any) => row?.is_active !== false)
    .map((row: any) => String(row?.key || "").trim())
    .filter((key: string) => key.includes("."));

  return keys.length ? Array.from(new Set(keys)) : ["misc.custom"];
}

/** Optional DMA Skibsregistret lookup — best-effort, never throws */
async function fetchDMAVesselInfo(
  callSign: string | null | undefined,
  mmsi: string | null | undefined
): Promise<string | null> {
  const query = (callSign || mmsi || "").trim();
  if (!query) return null;

  try {
    const url = `https://www.dma.dk/SikkerhedTilSoes/Sejladssikkerhed/Skibsregistre/Pages/SkibsregisteretSoegning.aspx?Sogeord=${encodeURIComponent(query)}`;
    const resp = await fetch(url, {
      headers: { "User-Agent": "Dinghy/1.0 (boat-service-assistant)" },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;

    const html = await resp.text();
    if (
      html.includes(query.toUpperCase()) ||
      html.includes(query.toLowerCase()) ||
      html.includes(query)
    ) {
      return `Fartøjet "${query}" er opslag hos Søfartsstyrelsen (DMA).`;
    }
    return null;
  } catch {
    return null;
  }
}

/** Call Anthropic Claude and return raw text */
async function askClaude(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string | null> {
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    console.warn("[suggest-service-tasks] Claude HTTP", resp.status, errText);
    return null;
  }

  const data = await resp.json().catch(() => null);
  return String(data?.content?.[0]?.text ?? "").trim() || null;
}

serve(async (req) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" },
    });
  }

  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

  const SUPABASE_URL     = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const ANON_KEY         = Deno.env.get("SUPABASE_ANON_KEY")!;
  const ANTHROPIC_KEY    = Deno.env.get("ANTHROPIC_API_KEY");

  if (!ANTHROPIC_KEY) return json({ error: "ANTHROPIC_API_KEY ikke konfigureret" }, 500);

  // Auth
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  const authedClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await authedClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: "Unauthorized" }, 401);

  const ownerId = userData.user.id;
  const body = await req.json().catch(() => ({}));
  const boatId = String(body?.boat_id ?? "").trim();
  if (!boatId) return json({ error: "boat_id er påkrævet" }, 400);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const categoryKeys = await loadCategoryKeys(admin);

  const rateLimitResponse = await enforceUserRateLimit({
    admin,
    userId: ownerId,
    functionName: "suggest-service-tasks",
    maxPerMinute: 10,
  });
  if (rateLimitResponse) return rateLimitResponse;

  // Fetch boat — must belong to authed owner
  const { data: boat, error: boatErr } = await admin
    .from("boats")
    .select(
      "id, name, model, type, year, length, engine_type, engine_brand, engine_year, engine_hours, hull_material, fuel_type, call_sign, mmsi"
    )
    .eq("id", boatId)
    .eq("owner_id", ownerId)
    .maybeSingle();

  if (boatErr || !boat) return json({ error: "Båd ikke fundet" }, 404);

  // Recent service history for context
  const { data: history } = await admin
    .from("service_entries")
    .select("title, category_key, category_root, entry_date, next_due_date")
    .eq("boat_id", boatId)
    .order("entry_date", { ascending: false })
    .limit(10);

  // Optional DMA lookup (best-effort)
  const dmaInfo = await fetchDMAVesselInfo(boat.call_sign, boat.mmsi);

  // Build prompt context
  const boatDesc = [
    boat.name,
    boat.model,
    boat.year ? `(${boat.year})` : null,
    boat.type === "sailboat" ? "sejlbåd" : boat.type === "motorboat" ? "motorbåd" : null,
    boat.length ? `${boat.length} m` : null,
    boat.hull_material ? `skrog: ${boat.hull_material}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const engineDesc = [
    boat.engine_brand,
    boat.engine_type,
    boat.engine_year ? `(${boat.engine_year})` : null,
    boat.engine_hours != null ? `${boat.engine_hours} motortimer` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const historyDesc =
    (history ?? []).length > 0
      ? (history ?? [])
          .map(
            (h) =>
              `- ${h.title} [${h.category_key || h.category_root || "ukendt"}] (${String(h.entry_date).slice(0, 10)})${
                h.next_due_date ? ` → næste: ${h.next_due_date}` : ""
              }`
          )
          .join("\n")
      : "Ingen tidligere servicehistorik";

  const today = new Date().toISOString().slice(0, 10);

  const systemPrompt = `Du er en maritim serviceekspert med speciale i dansk lystbådssejlads.
Du hjælper bådejere med at identificere relevante serviceopgaver baseret på bådenes specifikationer og servicehistorik.
Svar KUN med et JSON-array — ingen forklaring, ingen markdown, ingen ekstra tekst før eller efter arrayet.`;

  const userPrompt = `Båd: ${boatDesc}
${engineDesc ? `Motor: ${engineDesc}` : ""}
${boat.fuel_type ? `Brændstof: ${boat.fuel_type}` : ""}
${dmaInfo ? `DMA-opslag: ${dmaInfo}` : ""}
I dag: ${today}

Servicehistorik:
${historyDesc}

Foreslå 5-8 relevante serviceopgaver for denne båd.
Returner et JSON-array med objekter:
[
  {
    "title": "Kort opgavetitel på dansk",
    "category_key": "en af: ${categoryKeys.join(" | ")}",
    "reason": "Kort begrundelse, maks 1 sætning på dansk",
    "priority": "high | medium | low"
  }
]

Prioritér opgaver der er vigtige for sikkerhed, motorintegritet og forebyggende vedligehold.
Undgå opgaver der for nylig er udført (se historik).
Tilpas forslagene til bådtype, alder og tekniske specifikationer.`;

  const rawAnswer = await askClaude(ANTHROPIC_KEY, systemPrompt, userPrompt);

  if (!rawAnswer) {
    return json({ ok: false, suggestions: [], reason: "Intet svar fra Claude" });
  }

  // Extract JSON array from response
  let suggestions: unknown[] = [];
  try {
    const match = rawAnswer.match(/\[[\s\S]*\]/);
    suggestions = JSON.parse(match ? match[0] : rawAnswer);
  } catch (e) {
    console.warn("[suggest-service-tasks] JSON parse fejl:", String(e), rawAnswer.slice(0, 200));
    return json({ ok: false, suggestions: [], reason: "Kunne ikke tolke svar fra Claude", raw: rawAnswer });
  }

  return json({ ok: true, suggestions });
});
