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

function firstNonEmpty(...values) {
  for (const value of values) {
    const next = clean(value);
    if (next) return next;
  }
  return "";
}

function buildStreetLabel(item) {
  const address = item?.address;
  if (!address || typeof address !== "object") return "";

  const road = firstNonEmpty(
    address.road,
    address.pedestrian,
    address.residential,
    address.footway,
    address.cycleway,
    address.path,
    address.marina,
    address.harbour,
    address.amenity,
    item?.name
  );

  const house = firstNonEmpty(address.house_number);
  return clean(`${road} ${house}`) || road;
}

function buildCityLabel(address) {
  if (!address || typeof address !== "object") return "";
  return firstNonEmpty(
    address.city,
    address.town,
    address.village,
    address.hamlet,
    address.municipality,
    address.suburb,
    address.city_district
  );
}

function buildPostalCityLabel(address) {
  if (!address || typeof address !== "object") return "";
  const postcode = firstNonEmpty(address.postcode);
  const city = buildCityLabel(address);
  return [postcode, city].filter(Boolean).join(" ");
}

function buildSecondaryLabel(address) {
  if (!address || typeof address !== "object") return "";
  const postalCity = buildPostalCityLabel(address);
  const country = firstNonEmpty(address.country);
  return [postalCity, country].filter(Boolean).join(", ");
}

function buildFullLabel(item) {
  const street = buildStreetLabel(item);
  const secondary = buildSecondaryLabel(item?.address);
  return [street, secondary].filter(Boolean).join(", ");
}

function toSuggestion(item, idx) {
  const lat = toFiniteNumber(item?.lat);
  const lng = toFiniteNumber(item?.lon);
  const fallbackLabel = clean(item?.display_name);
  const label = buildFullLabel(item) || fallbackLabel;

  if (lat == null || lng == null || !label) return null;

  const shortLabel = buildStreetLabel(item) || label;
  const secondaryLabel = buildSecondaryLabel(item?.address);

  return {
    id: String(item?.place_id || `${lat}:${lng}:${idx}`),
    lat,
    lng,
    label,
    shortLabel,
    secondaryLabel,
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
      "User-Agent": "Dinghy/1.0 (support.dinghy@gmail.com)",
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
