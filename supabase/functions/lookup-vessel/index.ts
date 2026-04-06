// supabase/functions/lookup-vessel/index.ts
//
// POST { query: string }   — call sign (OX1234), MMSI, vessel name, or harbour number
// Calls the DMA JSON API directly (api.dma.dk/v2/dsrg-reader)
// Returns pre-fill data for the boat form
//
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4?target=deno";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
};

const DMA_BASE =
  "https://api.dma.dk/v2/dsrg-reader/api/shipRegister/ship/search";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS },
  });
}

/** Detect what kind of identifier the query looks like */
function detectColumn(query: string): string {
  const q = query.trim();
  // 9 digits → MMSI (DMA doesn't index MMSI, fall back to name search)
  if (/^\d{9}$/.test(q)) return "dsrg_skibetsnavn";
  // Pure digits (shorter) → register number
  if (/^\d+$/.test(q)) return "dsrg_skibsregisternummer";
  // Contains dash → harbour / port number (e.g. FI-FNX-07563C808)
  if (q.includes("-")) return "dsrg_havnekendingsnummer";
  // Looks like a call sign: 2–5 letters optionally followed by digits (OX1234, OZCV)
  if (/^[A-ZÆØÅ]{2,5}\d*$/i.test(q)) return "dsrg_kendingsbogstaver";
  // Default: vessel name
  return "dsrg_skibetsnavn";
}

async function dmaSearch(
  column: string,
  query: string
): Promise<Record<string, unknown>[]> {
  const params = new URLSearchParams({
    limit: "10",
    skip: "0",
    column,
    contains: query.trim(),
    orderBy: "dsrg_skibetsnavn",
    asc: "true",
  });
  const resp = await fetch(`${DMA_BASE}?${params}`, {
    headers: {
      Accept: "application/json",
      "Accept-Language": "da,en;q=0.9",
      Origin: "https://shipregister.dma.dk",
      Referer: "https://shipregister.dma.dk/",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) return [];
  const data = await resp.json();
  return data?.skibs ?? [];
}

/** Search DMA ship register and return all matching vessels */
async function fetchDMAVessels(
  query: string
): Promise<Record<string, unknown>[]> {
  const column = detectColumn(query);

  try {
    const skibs = await dmaSearch(column, query);

    // If nothing found by detected column, retry by name
    if (skibs.length === 0 && column !== "dsrg_skibetsnavn") {
      return await dmaSearch("dsrg_skibetsnavn", query);
    }

    return skibs;
  } catch (err) {
    console.warn("[lookup-vessel] fetch error:", err);
    return [];
  }
}

/** Map DMA JSON fields to our vessel schema */
function mapVessel(raw: Record<string, unknown>) {
  const num = (v: unknown) =>
    v != null && v !== "" ? Number(v) : null;
  const str = (v: unknown) =>
    v != null && String(v).trim() !== "" ? String(v).trim() : null;

  return {
    name: str(raw.dsrg_skibetsnavn),
    call_sign: str(raw.dsrg_kendingsbogstaver),
    mmsi: null, // not in DMA register
    model: null,
    type: null,
    year: num(raw.dsrg_byggeaar),
    length: num(raw.dsrg_laengdeoveralt) ?? num(raw.dsrg_laengde),
    width: num(raw.dsrg_bredde),
    draft: num(raw.dsrg_dybgang),
    hull_material: null,
    engine_brand: null,
    engine_type: null,
    fuel_type: null,
    imo: str(raw.dsrg_imonummer),
    register_number: num(raw.dsrg_skibsregisternummer),
    found: true,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }
  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

  // Auth
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer "))
    return json({ error: "Unauthorized" }, 401);

  const authedClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } =
    await authedClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: "Unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  const query = String(body?.query ?? "").trim();
  if (!query || query.length < 2)
    return json({ error: "Angiv mindst 2 tegn at søge på" }, 400);

  const raws = await fetchDMAVessels(query);

  if (raws.length === 0) {
    return json({
      ok: false,
      found: false,
      reason: "Ingen registreret fartøj fundet for \u201c" + query + "\u201d",
    });
  }

  const vessels = raws.map(mapVessel);

  return json({ ok: true, found: true, vessels });
});
