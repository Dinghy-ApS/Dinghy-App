// supabase/functions/lookup-vessel/index.ts
//
// POST { query: string }   — call sign (OX1234), MMSI, or vessel name
// 1. Fetches Søfartsstyrelsen (DMA) vessel register
// 2. Sends HTML excerpt to Claude for structured extraction
// 3. Returns pre-fill data for the boat form
//
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4?target=deno";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS },
  });
}

/** Fetch HTML from DMA / Søfartsstyrelsen vessel register */
async function fetchDMAHtml(query: string): Promise<string | null> {
  const encoded = encodeURIComponent(query.trim());

  // Try both old and new DMA search URLs
  const urls = [
    `https://www.dma.dk/SikkerhedTilSoes/Sejladssikkerhed/Skibsregistre/Pages/SkibsregisteretSoegning.aspx?Sogeord=${encoded}`,
    `https://soefartsstyrelsen.dk/soefart/skibsregistrering/skibsregistret?query=${encoded}`,
  ];

  for (const url of urls) {
    try {
      const resp = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; HarborHub/1.0; vessel lookup)",
          "Accept": "text/html,application/xhtml+xml",
          "Accept-Language": "da,en;q=0.9",
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!resp.ok) continue;

      const html = await resp.text();
      if (html.length < 500) continue;

      return html;
    } catch {
      continue;
    }
  }
  return null;
}

/** Strip HTML to plain text and trim to reasonable size for Claude */
function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 6000); // keep within Claude token budget
}

/** Ask Claude to extract vessel data from DMA text */
async function extractVesselWithClaude(
  apiKey: string,
  query: string,
  pageText: string
): Promise<Record<string, unknown> | null> {
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 512,
      system: `Du er en assistent der ekstraherer bådoplysninger fra tekst fra Søfartsstyrelsens skibsregister.
Returnér KUN et JSON-objekt — ingen markdown, ingen forklaring, ingen ekstra tekst.
Brug null for felter du ikke finder.`,
      messages: [
        {
          role: "user",
          content: `Søgeord: "${query}"

Tekst fra Søfartsstyrelsens skibsregister:
${pageText}

Ekstraher oplysninger om fartøjet og returnér dette JSON:
{
  "name": "bådnavn eller null",
  "model": "model/klasse eller null",
  "type": "sailboat eller motorboat eller null",
  "year": heltalsårtal eller null,
  "length": decimal-meter eller null,
  "width": decimal-meter eller null,
  "draft": decimal-meter eller null,
  "hull_material": "skrogmateriale eller null",
  "call_sign": "kaldssignal eller null",
  "mmsi": "MMSI-nummer eller null",
  "engine_brand": "motormærke eller null",
  "engine_type": "motormodel eller null",
  "fuel_type": "brændstoftype eller null",
  "found": true eller false
}`,
        },
      ],
    }),
  });

  if (!resp.ok) {
    console.warn("[lookup-vessel] Claude HTTP", resp.status);
    return null;
  }

  const data = await resp.json().catch(() => null);
  const raw = String(data?.content?.[0]?.text ?? "").trim();

  try {
    const match = raw.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : null;
  } catch {
    console.warn("[lookup-vessel] JSON parse fail:", raw.slice(0, 200));
    return null;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }
  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

  const SUPABASE_URL     = Deno.env.get("SUPABASE_URL")!;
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

  const body = await req.json().catch(() => ({}));
  const query = String(body?.query ?? "").trim();
  if (!query || query.length < 2) return json({ error: "Angiv mindst 2 tegn at søge på" }, 400);

  // 1. Fetch DMA page
  const html = await fetchDMAHtml(query);

  if (!html) {
    return json({
      ok: false,
      found: false,
      reason: "Søfartsstyrelsen kunne ikke kontaktes",
    });
  }

  // 2. Extract with Claude
  const pageText = htmlToText(html);
  const vessel = await extractVesselWithClaude(ANTHROPIC_KEY, query, pageText);

  if (!vessel || vessel.found === false) {
    return json({
      ok: true,
      found: false,
      reason: `Ingen registreret fartøj fundet for "${query}"`,
    });
  }

  return json({ ok: true, found: true, vessel });
});
