// supabase/functions/lookup-vessel/index.ts
//
// POST { query, skip? }           — search ship register, paginated
// POST { skibId }                 — fetch full details for a single vessel
//
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4?target=deno";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
};

const DMA_BASE  = "https://api.dma.dk/v2/dsrg-reader/api/shipRegister";
const PAGE_SIZE = 10;

const DMA_HEADERS = {
  Accept: "application/json",
  "Accept-Language": "da,en;q=0.9",
  Origin: "https://shipregister.dma.dk",
  Referer: "https://shipregister.dma.dk/",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS },
  });
}

// ─── helpers ──────────────────────────────────────────────────────────────────

function detectColumn(query: string): string {
  const q = query.trim();
  if (/^\d{9}$/.test(q)) return "dsrg_skibetsnavn";      // MMSI not in DMA
  if (/^\d+$/.test(q))   return "dsrg_skibsregisternummer";
  if (q.includes("-"))    return "dsrg_havnekendingsnummer";
  if (/^[A-ZÆØÅ]{2,5}\d*$/i.test(q)) return "dsrg_kendingsbogstaver";
  return "dsrg_skibetsnavn";
}

const num = (v: unknown) => (v != null && v !== "" ? Number(v) : null);
const str = (v: unknown) => (v != null && String(v).trim() !== "" ? String(v).trim() : null);

// ─── search ───────────────────────────────────────────────────────────────────

async function dmaSearch(column: string, query: string, skip: number) {
  const params = new URLSearchParams({
    limit: String(PAGE_SIZE),
    skip: String(skip),
    column,
    contains: query.trim(),
    orderBy: "dsrg_skibetsnavn",
    asc: "true",
  });
  const resp = await fetch(`${DMA_BASE}/ship/search?${params}`, {
    headers: DMA_HEADERS,
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) return { skibs: [], count: 0 };
  const data = await resp.json();
  return { skibs: (data?.skibs ?? []) as Record<string, unknown>[], count: (data?.count ?? 0) as number };
}

function mapVessel(raw: Record<string, unknown>) {
  return {
    skibId:          str(raw.dsrg_skibid),
    name:            str(raw.dsrg_skibetsnavn),
    call_sign:       str(raw.dsrg_kendingsbogstaver),
    imo:             str(raw.dsrg_imonummer),
    register_number: num(raw.dsrg_skibsregisternummer),
    harbour_number:  str(raw.dsrg_havnekendingsnummer),
    homeport:        str(raw.dsrg_hjemsted),
    year:            num(raw.dsrg_byggeaar),
    length:          num(raw.dsrg_laengdeoveralt) ?? num(raw.dsrg_laengde),
    width:           num(raw.dsrg_bredde),
    draft:           num(raw.dsrg_dybgang),
    gross_tonnage:   num(raw.dsrg_bruttotonnage),
    net_tonnage:     num(raw.dsrg_nettotonnage),
    status:          (raw.statecode === 0) ? "registreret" : "udslettet",
    // not in search API:
    mmsi: null, model: null, type: null,
    hull_material: null, engine_brand: null, engine_type: null, fuel_type: null,
  };
}

// ─── details ──────────────────────────────────────────────────────────────────

function nowDateString() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

async function fetchVesselDetails(skibId: string): Promise<Record<string, unknown> | null> {
  const params = new URLSearchParams({
    Skibid: skibId,
    Date: nowDateString(),
    IncludeDeleted: "false",
  });
  const resp = await fetch(`${DMA_BASE}/ship/details?${params}`, {
    headers: DMA_HEADERS,
    signal: AbortSignal.timeout(10000),
  });
  if (!resp.ok) {
    console.warn("[lookup-vessel] details HTTP", resp.status);
    return null;
  }
  return await resp.json().catch(() => null);
}

function mapDetails(raw: Record<string, unknown>) {
  // JSON structure: { skib: { skibData: {...}, vaerftsoplysning: [...], anvendelsestype: {...}, engineData }, ejers: [...] }
  const skibData = ((raw.skib as Record<string, unknown>)?.skibData ?? {}) as Record<string, unknown>;
  const vaerft   = (((raw.skib as Record<string, unknown>)?.vaerftsoplysning as Record<string, unknown>[])?.[0] ?? {}) as Record<string, unknown>;
  const appType  = ((raw.skib as Record<string, unknown>)?.anvendelsestype as Record<string, unknown>) ?? {};
  const engine   = ((raw.skib as Record<string, unknown>)?.engineData as Record<string, unknown>) ?? {};

  // For recreational vessels ("mindreskibe") the dimensions are in *mindreskibe fields
  const length =
    num(skibData.dsrg_laengdeoveralt) ??
    num(skibData.dsrg_laengdemindreskibe) ??
    num(skibData.dsrg_laengde);

  const width =
    num(skibData.dsrg_bredde) ??
    num(skibData.dsrg_breddemindreskibe);

  const draft =
    num(skibData.dsrg_dybgang) ??
    num(skibData.dsrg_dybdemindreskibe) ??
    num(skibData.dsrg_dybde);

  const gross_tonnage =
    num(skibData.dsrg_bruttotonnage) ??
    num(skibData.dsrg_bruttotonnagemindreskibe);

  const net_tonnage =
    num(skibData.dsrg_nettotonnage) ??
    num(skibData.dsrg_nettotonnagemindreskibe);

  // Boat type from anvendelsestype
  const typeRaw = str(appType.dsrg_engelsknavn) ?? str(appType.dsrg_name) ?? "";
  const type = /sail/i.test(typeRaw) ? "sailboat"
             : /motor|power|pleasure|fritid/i.test(typeRaw) ? "motorboat"
             : null;

  return {
    name:          str(skibData.dsrg_skibetsnavn),
    call_sign:     str(skibData.dsrg_kendingsbogstaver),
    imo:           str(skibData.dsrg_imonummer),
    homeport:      str(skibData.dsrg_hjemsted),
    year:          num(skibData.dsrg_byggeaar) ?? num(vaerft.dsrg_byggeaar),
    build_number:  str(skibData.dsrg_byggenummer) ?? str(vaerft.dsrg_byggenummer),
    shipyard:      str(vaerft.dsrg_registreretvaerftnavn),
    length,
    width,
    draft,
    gross_tonnage,
    net_tonnage,
    hull_material: str(skibData.dsrg_skrogmateriale),
    type,
    application_type: str(appType.dsrg_dansknavn),
    // Engine (engineData is null for most vessels — populated if available)
    engine_brand:  str((engine as Record<string, unknown>)?.dsrg_motormaerke),
    engine_type:   str((engine as Record<string, unknown>)?.dsrg_motortype),
    fuel_type:     str((engine as Record<string, unknown>)?.dsrg_braendstoftype),
  };
}

// ─── handler ──────────────────────────────────────────────────────────────────

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const ANON_KEY     = Deno.env.get("SUPABASE_ANON_KEY")!;

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  const authedClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await authedClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: "Unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));

  // ── Action: fetch details for a single vessel ──
  if (body?.skibId) {
    const details = await fetchVesselDetails(String(body.skibId));
    if (!details) return json({ ok: false, reason: "Detaljer ikke tilgængelige" });
    return json({ ok: true, details: mapDetails(details) });
  }

  // ── Action: search ──
  const query = String(body?.query ?? "").trim();
  const skip  = Math.max(0, Number(body?.skip ?? 0));

  if (!query || query.length < 2)
    return json({ error: "Angiv mindst 2 tegn at søge på" }, 400);

  const column = detectColumn(query);
  let { skibs, count } = await dmaSearch(column, query, skip);

  // Retry by name if no results
  if (count === 0 && column !== "dsrg_skibetsnavn") {
    ({ skibs, count } = await dmaSearch("dsrg_skibetsnavn", query, skip));
  }

  if (count === 0) {
    return json({ ok: false, found: false, reason: `Ingen registreret fartøj fundet for \u201c${query}\u201d` });
  }

  return json({
    ok: true,
    found: true,
    vessels: skibs.map(mapVessel),
    total: count,
    skip,
    hasMore: skip + skibs.length < count,
  });
});
