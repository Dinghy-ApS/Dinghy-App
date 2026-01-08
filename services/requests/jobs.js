// /services/requests/jobs.js
import { Linking, Platform } from "react-native";
import { supabase } from "../../supabase";
import { toFiniteOrNull, moneyOrNull } from "./helpers";

/** ---------- format helpers ---------- */
export function DKK(value, { fallback = "—", allowZero = true } = {}) {
  const n = toFiniteOrNull(value);

  if (n === null) return fallback;
  if (!allowZero && n === 0) return fallback;

  return `${new Intl.NumberFormat("da-DK").format(n)} kr.`;
}

export function safeJson(obj) {
  return obj && typeof obj === "object" ? obj : {};
}

export function toDateSafe(value) {
  try {
    if (!value) return null;
    if (value instanceof Date) return value;

    if (typeof value === "number") {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    if (typeof value === "string") {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    return null;
  } catch {
    return null;
  }
}

export function formatDateTimeDa(value) {
  const d = toDateSafe(value);
  if (!d) return "";
  try {
    return new Intl.DateTimeFormat("da-DK", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(d);
  } catch {
    return "";
  }
}

export function formatDateDa(value) {
  const d = toDateSafe(value);
  if (!d) return "";
  try {
    return new Intl.DateTimeFormat("da-DK", { dateStyle: "medium" }).format(d);
  } catch {
    return "";
  }
}

export function formatDeadline(job) {
  const deadlineType = (
    job?.deadline_type ||
    job?.deadlineType ||
    job?.payload?.deadline_type ||
    job?.payload?.deadlineType ||
    ""
  )
    .toString()
    .toLowerCase();

  if (deadlineType.includes("fleks") || deadlineType === "flexible") return "Fleksibel";

  const at =
    job?.deadline_at ||
    job?.deadlineAt ||
    job?.payload?.deadline_at ||
    job?.payload?.deadlineAt ||
    job?.payload?.deadline;

  const specific =
    job?.specific_time ||
    job?.specificTime ||
    job?.payload?.specific_time ||
    job?.payload?.specificTime;

  const date = formatDateDa(at);
  if (!date && !specific) return "";
  if (date && specific) return `${date} • ${specific}`;
  return date || String(specific || "");
}

export function shortLocationLabel(label) {
  if (!label) return "";
  const parts = String(label)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const city = parts.find((p) => /københavn|aarhus|odense|aalborg/i.test(p));
  if (city) return city;

  if (parts.length >= 3) return parts[parts.length - 3] || parts[parts.length - 2] || parts[0];
  if (parts.length >= 2) return parts[parts.length - 2] || parts[0];
  return parts[0] || "";
}

function parseMaybeJson(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function extractLocation(job) {
  const raw = job?.location ?? job?.payload?.location ?? null;
  const loc = parseMaybeJson(raw) || (raw && typeof raw === "object" ? raw : null);
  if (!loc) return null;

  const lat = Number(loc.lat ?? loc.latitude);
  const lng = Number(loc.lng ?? loc.longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return { lat, lng, label: loc.label || loc.address || "" };
}

export async function openMapsRoute({ lat, lng, label }) {
  const hasCoords = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
  if (!hasCoords) return false;

  const _lat = Number(lat);
  const _lng = Number(lng);

  const iosUrl = label
    ? `maps:0,0?q=${encodeURIComponent(label)}@${_lat},${_lng}`
    : `maps:0,0?q=${_lat},${_lng}`;

  const androidUrl = label
    ? `geo:${_lat},${_lng}?q=${_lat},${_lng}(${encodeURIComponent(label)})`
    : `geo:${_lat},${_lng}?q=${_lat},${_lng}`;

  const url = Platform.OS === "ios" ? iosUrl : androidUrl;
  const can = await Linking.canOpenURL(url);
  if (!can) return false;
  await Linking.openURL(url);
  return true;
}

/** ---------- media normalize helpers ---------- */
function inferTypeFromPath(p) {
  const clean = String(p || "").split("?")[0];
  const ext = (clean.split(".").pop() || "").toLowerCase();
  if (["mp4", "mov", "m4v", "webm"].includes(ext)) return "video";
  return "image";
}

function normalizeMedia(raw, imageFallback) {
  let arr = [];

  if (Array.isArray(raw)) {
    arr = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      arr = [];
    }
  } else if (raw && typeof raw === "object") {
    // sjælden case: et enkelt objekt
    arr = [raw];
  }

  const out = [];
  for (const item of arr) {
    if (!item) continue;

    if (typeof item === "string") {
      out.push({ path: item, type: inferTypeFromPath(item) });
      continue;
    }

    if (typeof item === "object") {
      const path = item.path || item.uri || item.url || item.signedUrl || null;
      if (!path) continue;

      const type =
        item.type === "video"
          ? "video"
          : item.type === "image"
          ? "image"
          : inferTypeFromPath(path);

      out.push({ path, type });
    }
  }

  // fallback: sikre at image_url stadig vises, hvis media er tom/ikke inkluderer den
  if (imageFallback && !out.some((x) => String(x.path) === String(imageFallback))) {
    out.unshift({ path: imageFallback, type: "image" });
  }

  // dedupe
  const seen = new Set();
  return out.filter((x) => {
    const k = String(x.path);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** ---------- normalize (kolonner + payload fallback) ---------- */
export function normalizeServiceRequest(sr, catalogMap = {}) {
  if (!sr || typeof sr !== "object") return null;

  const payload = sr?.payload && typeof sr.payload === "object" ? sr.payload : {};

  const serviceType =
    sr?.service_type ??
    sr?.serviceType ??
    payload?.service_type ??
    payload?.serviceType ??
    payload?.service_id ??
    payload?.serviceId ??
    null;

  const serviceName =
    sr.service_name ||
    sr.serviceName ||
    payload.service_name ||
    (serviceType ? catalogMap[String(serviceType)] : null) ||
    null;

  const image = sr.image_url || sr.imageUrl || payload.image_url || payload.image || sr.image || null;

  const mediaRaw = sr?.media ?? payload?.media ?? null;

  const budget =
    moneyOrNull(sr?.budget) ??
    moneyOrNull(payload?.budget) ??
    moneyOrNull(payload?.budget_amount) ??
    null;

  const accepted_price =
    moneyOrNull(sr?.accepted_price) ??
    moneyOrNull(payload?.accepted_price) ??
    moneyOrNull(payload?.acceptedPrice) ??
    null;

  const acceptedProviderId =
    sr.accepted_provider_id ||
    sr.acceptedProviderId ||
    sr.provider_id ||
    payload.accepted_provider_id ||
    payload.acceptedProviderId ||
    payload.provider_id ||
    null;

  const acceptedBidId = sr.accepted_bid_id || sr.acceptedBidId || payload.accepted_bid_id || null;

  return {
    ...sr,
    payload,

    service_type: serviceType,
    service_name: serviceName,

    image_url: image,
    media: normalizeMedia(mediaRaw, image),

    budget,
    accepted_price,

    acceptedProviderId,
    acceptedBidId,

    deadlineLabel: formatDeadline({ ...sr, payload }),
    locationParsed: extractLocation({ ...sr, payload }),
  };
}

/** ---------- catalog cache ---------- */
let _catalogMap = null;
let _catalogPromise = null;

function flattenLeaves(nodes, acc = []) {
  if (!Array.isArray(nodes)) return acc;
  for (const n of nodes) {
    if (!n) continue;
    if (Array.isArray(n.children) && n.children.length) {
      flattenLeaves(n.children, acc);
    } else if (n?.id && n?.name) {
      acc.push({ id: String(n.id), name: String(n.name) });
    }
  }
  return acc;
}

export async function getServiceCatalogMap({ force = false } = {}) {
  if (!force && _catalogMap) return _catalogMap;
  if (!force && _catalogPromise) return _catalogPromise;

  _catalogPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from("app_meta")
        .select("value")
        .eq("key", "service_catalog")
        .maybeSingle();

      if (error) throw error;

      const value = data?.value;
      const catalog = Array.isArray(value?.catalog)
        ? value.catalog
        : Array.isArray(value)
        ? value
        : [];

      const leaves = flattenLeaves(catalog);

      const map = {};
      for (const l of leaves) map[l.id] = l.name;

      _catalogMap = map;
      return map;
    } finally {
      _catalogPromise = null;
    }
  })();

  return _catalogPromise;
}

/** ---------- queries ---------- */
const BASE_SELECT =
  "id, owner_id, provider_id, accepted_provider_id, status, title, description, payload, created_at, updated_at, accepted_bid_id, boat_id, service_type, service_name, budget, deadline_type, deadline_at, specific_time, image_url, media, location, accepted_price, accepted_at, started_at, completed_at, bids_count";

const BOAT_SELECT = "boat:boats (id, owner_id, name, model, type, year, length, width, draft)";

async function runWithOptionalBoatJoin(buildQuery) {
  const withBoat = await buildQuery(`${BASE_SELECT}, ${BOAT_SELECT}`);
  if (!withBoat?.error) return withBoat;

  const withoutBoat = await buildQuery(BASE_SELECT);
  return withoutBoat;
}

export async function getCurrentUserId() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data?.session?.user?.id ?? null;
}

export async function listOpenJobs() {
  const res = await runWithOptionalBoatJoin((selectStr) =>
    supabase
      .from("service_requests")
      .select(selectStr)
      .eq("status", "open")
      .order("created_at", { ascending: false })
  );

  if (res.error) throw res.error;
  return Array.isArray(res.data) ? res.data : [];
}

export async function listAssignedJobs(uid) {
  if (!uid) return [];

  const res = await runWithOptionalBoatJoin((selectStr) =>
    supabase
      .from("service_requests")
      .select(selectStr)
      .or(`provider_id.eq.${uid},accepted_provider_id.eq.${uid}`)
      .in("status", ["assigned", "in_progress"])
      .order("updated_at", { ascending: false })
  );

  if (res.error) throw res.error;
  return Array.isArray(res.data) ? res.data : [];
}

export async function getJobDetail(jobId) {
  if (!jobId) return null;

  const res = await runWithOptionalBoatJoin((selectStr) =>
    supabase.from("service_requests").select(selectStr).eq("id", jobId).maybeSingle()
  );

  if (res.error) throw res.error;
  return res.data || null;
}

export async function listBidsForJob(jobId) {
  if (!jobId) return [];
  const { data, error } = await supabase
    .from("bids")
    .select("*")
    .eq("service_request_id", jobId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function placeBid({ jobId, uid, price, message }) {
  if (!jobId || !uid) throw new Error("Missing jobId/uid");

  const p = parseInt(String(price).replace(/[^\d]/g, ""), 10);
  if (!Number.isFinite(p) || p <= 0) throw new Error("Ugyldig pris");

  const { error } = await supabase.from("bids").insert({
    service_request_id: jobId,
    provider_id: uid,
    price: p,
    message: message?.trim() ? message.trim() : null,
  });

  if (error) throw error;
  return true;
}

export async function updateJobStatus({ jobId, uid, status }) {
  if (!jobId || !uid) throw new Error("Missing jobId/uid");
  if (!status) throw new Error("Missing status");

  const now = new Date().toISOString();
  const patch = { status, updated_at: now };

  if (status === "in_progress") patch.started_at = now;
  if (status === "completed") patch.completed_at = now;

  const { error } = await supabase
    .from("service_requests")
    .update(patch)
    .eq("id", jobId)
    .or(`provider_id.eq.${uid},accepted_provider_id.eq.${uid}`);

  if (error) throw error;
  return true;
}

export async function cancelAssignedJob({ jobId, uid }) {
  if (!jobId || !uid) throw new Error("Missing jobId/uid");

  const rpcTry = await supabase.rpc("cancel_assigned_job", { job_id: jobId });
  if (!rpcTry?.error) return true;

  const { error } = await supabase
    .from("service_requests")
    .update({
      status: "open",
      provider_id: null,
      accepted_provider_id: null,
      accepted_bid_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .or(`provider_id.eq.${uid},accepted_provider_id.eq.${uid}`);

  if (error) throw error;
  return true;
}

const REQUESTS_BUCKET = "requests";
const _signedCache = new Map(); // path -> { url, exp }

export async function resolveRequestImageUri(value, { expiresIn = 60 * 60 } = {}) {
  const s = String(value || "").trim();
  if (!s) return null;

  if (
    s.startsWith("http://") ||
    s.startsWith("https://") ||
    s.startsWith("file://") ||
    s.startsWith("content://")
  ) {
    return s;
  }

  if (s.includes("/Bundle/Application/") && s.includes(".app/")) return null;

  const cached = _signedCache.get(s);
  if (cached && cached.exp > Date.now() + 60_000) return cached.url;

  const { data, error } = await supabase.storage
    .from(REQUESTS_BUCKET)
    .createSignedUrl(s, expiresIn);

  if (error) {
    console.warn("resolveRequestImageUri failed:", error.message);
    return null;
  }

  const url = data?.signedUrl || null;
  if (url) _signedCache.set(s, { url, exp: Date.now() + expiresIn * 1000 });
  return url;
}
