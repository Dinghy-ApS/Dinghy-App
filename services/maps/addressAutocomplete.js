const NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
const DENMARK_BIAS_VIEWBOX = "7.8,58.0,15.3,54.4";

function toFiniteNumber(v) {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function clean(value) {
  return String(value || "").trim();
}

function normalizeKey(value) {
  return clean(value).toLowerCase();
}

function buildShortLabel(address) {
  if (!address || typeof address !== "object") return "";

  const road =
    address.road ||
    address.pedestrian ||
    address.residential ||
    address.footway ||
    address.cycleway ||
    "";

  const house = address.house_number || "";
  const postcode = address.postcode || "";
  const city = address.city || address.town || address.village || address.hamlet || "";
  const region = address.state || address.region || "";

  return [clean(`${road} ${house}`), clean(`${postcode} ${city}`), clean(region)]
    .filter(Boolean)
    .join(", ");
}

function toSuggestion(item, idx) {
  const lat = toFiniteNumber(item?.lat);
  const lng = toFiniteNumber(item?.lon);
  const label = clean(item?.display_name);

  if (lat == null || lng == null || !label) return null;

  const shortLabel = buildShortLabel(item?.address) || label;

  return {
    id: String(item?.place_id || `${lat}:${lng}:${idx}`),
    lat,
    lng,
    label,
    shortLabel,
  };
}

export async function searchAddressSuggestions(
  query,
  { limit = 6, language = "da,en", preferDenmark = true } = {}
) {
  const q = clean(query);
  if (q.length < 2) return [];

  const safeLimit = Math.max(1, Math.min(Number(limit) || 6, 10));
  const params = new URLSearchParams({
    q,
    format: "jsonv2",
    addressdetails: "1",
    dedupe: "1",
    limit: String(safeLimit),
    "accept-language": String(language || "da,en"),
  });

  if (preferDenmark) {
    params.set("viewbox", DENMARK_BIAS_VIEWBOX);
    params.set("bounded", "0");
  }

  const url = `${NOMINATIM_SEARCH_URL}?${params.toString()}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "HarborHub/1.0 (support@harborhub.me)",
    },
  });

  if (!res.ok) {
    throw new Error(`Adresse-opslag fejlede (${res.status})`);
  }

  const raw = await res.json();
  if (!Array.isArray(raw)) return [];

  const out = [];
  const seen = new Set();

  raw.forEach((item, idx) => {
    const s = toSuggestion(item, idx);
    if (!s) return;

    const key = `${normalizeKey(s.shortLabel)}|${s.lat.toFixed(5)}|${s.lng.toFixed(5)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(s);
  });

  return out.slice(0, safeLimit);
}
