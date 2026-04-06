// /services/requests/jobs.js
import { Linking, Platform } from "react-native";
import { supabase } from "../../supabase";
import { toFiniteOrNull, moneyOrNull } from "./helpers";
import { normalizeTransportMode, ownerTransports } from "../../constants/transportModes";
import { normalizeWinterStorageDetails } from "./winterStorage";
import { cancelConfirmedRequestAsProvider } from "./cancellation";
import {
  deriveCategoryRootKey,
  getCachedCategoryLabel,
  getCachedCategoryMeta,
  getServiceCategoryLeafLabelMap,
  resolveCanonicalCategoryFields,
} from "../categories";
export { resolveRequestImageUri } from "./resolveRequestImageUri";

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

export function formatRelativeTimeDa(value, { now = new Date() } = {}) {
  const target = toDateSafe(value);
  const reference = toDateSafe(now) || new Date();
  if (!target) return "";

  const diffSeconds = (target.getTime() - reference.getTime()) / 1000;
  const absSeconds = Math.abs(diffSeconds);

  if (absSeconds < 45) return "lige nu";

  let unit = "second";
  let divisor = 1;

  if (absSeconds >= 60 * 60 * 24 * 365) {
    unit = "year";
    divisor = 60 * 60 * 24 * 365;
  } else if (absSeconds >= 60 * 60 * 24 * 30) {
    unit = "month";
    divisor = 60 * 60 * 24 * 30;
  } else if (absSeconds >= 60 * 60 * 24) {
    unit = "day";
    divisor = 60 * 60 * 24;
  } else if (absSeconds >= 60 * 60) {
    unit = "hour";
    divisor = 60 * 60;
  } else if (absSeconds >= 60) {
    unit = "minute";
    divisor = 60;
  }

  const amount = Math.max(1, Math.round(absSeconds / divisor));

  const label = (() => {
    if (unit === "year") return amount === 1 ? "1 år" : `${amount} år`;
    if (unit === "month") return amount === 1 ? "1 måned" : `${amount} måneder`;
    if (unit === "day") return amount === 1 ? "1 dag" : `${amount} dage`;
    if (unit === "hour") return amount === 1 ? "1 time" : `${amount} timer`;
    if (unit === "minute") return amount === 1 ? "1 minut" : `${amount} minutter`;
    return amount === 1 ? "1 sekund" : `${amount} sekunder`;
  })();

  if (diffSeconds <= 0) {
    return `for ${label} siden`;
  }

  return `om ${label}`;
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

  const date = formatDateDa(at);
  return date || "";
}

function isFlexibleDeadline(job) {
  const deadlineType = (
    job?.deadline_type ||
    job?.deadlineType ||
    job?.payload?.deadline_type ||
    job?.payload?.deadlineType ||
    ""
  )
    .toString()
    .toLowerCase();

  return deadlineType.includes("fleks") || deadlineType === "flexible";
}

function startOfLocalDay(value) {
  const d = toDateSafe(value);
  if (!d) return null;
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function isDeadlineExpired(job, { now = new Date() } = {}) {
  if (!job || isFlexibleDeadline(job)) return false;

  const rawDeadline =
    job?.deadline_at ||
    job?.deadlineAt ||
    job?.payload?.deadline_at ||
    job?.payload?.deadlineAt ||
    job?.payload?.deadline;

  const deadlineDay = startOfLocalDay(rawDeadline);
  const today = startOfLocalDay(now);

  if (!deadlineDay || !today) return false;
  return deadlineDay.getTime() < today.getTime();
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

  const coordinates = Array.isArray(loc?.coordinates)
    ? loc.coordinates
    : Array.isArray(loc?.geometry?.coordinates)
    ? loc.geometry.coordinates
    : null;

  const lat = Number(
    loc.lat ??
      loc.latitude ??
      loc?.location?.lat ??
      loc?.location?.latitude ??
      loc.y ??
      (Array.isArray(coordinates) ? coordinates[1] : undefined)
  );
  const lng = Number(
    loc.lng ??
      loc.longitude ??
      loc.lon ??
      loc?.location?.lng ??
      loc?.location?.longitude ??
      loc?.location?.lon ??
      loc.x ??
      (Array.isArray(coordinates) ? coordinates[0] : undefined)
  );

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (Math.abs(lat) < 0.000001 && Math.abs(lng) < 0.000001) return null;

  return {
    lat,
    lng,
    label: loc.label || loc.address || loc.display_name || loc.formatted || "",
  };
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

      out.push({
        ...item,
        path,
        type,
      });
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

/** ---------- normalize helpers (vigtigt: respekter null) ---------- */
function hasOwn(obj, key) {
  return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Returnér første værdi der er "defineret" (ikke-undefined).
 * Hvis feltet findes og er null, skal null respekteres (og IKKE fallback’e).
 */
function pickDefined(obj, keys) {
  for (const k of keys) {
    if (hasOwn(obj, k) && obj[k] !== undefined) return obj[k];
  }
  return undefined;
}

function toBool(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  if (typeof value === "string") {
    const x = value.trim().toLowerCase();
    return x === "1" || x === "true" || x === "yes";
  }
  return false;
}

function normalizeBidDeliveryLocation(value) {
  if (!value || typeof value !== "object") return null;

  const lat = toFiniteOrNull(value.lat ?? value.latitude);
  const lng = toFiniteOrNull(value.lng ?? value.longitude);
  if (lat == null || lng == null) return null;

  const label = String(value.label || value.address || "").trim();
  return {
    location: {
      lat,
      lng,
      label: label || "",
    },
    lat,
    lng,
    label: label || null,
  };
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

  const categoryFields = resolveCanonicalCategoryFields({
    categoryKey:
      sr?.category_key ??
      sr?.categoryKey ??
      payload?.category_key ??
      payload?.categoryKey,
    serviceType,
    categoryRoot:
      sr?.category_root ??
      sr?.categoryRoot ??
      payload?.category_root ??
      payload?.categoryRoot,
  });

  const categoryLabel =
    (categoryFields.categoryKey ? catalogMap[String(categoryFields.categoryKey)] : null) ||
    (categoryFields.categoryKey ? getCachedCategoryLabel(categoryFields.categoryKey) : null) ||
    null;

  const serviceName =
    sr.service_name ||
    sr.serviceName ||
    payload.service_name ||
    payload.serviceName ||
    sr.title ||
    categoryLabel ||
    (serviceType ? catalogMap[String(serviceType)] : null) ||
    null;

  const image = sr.image_url || sr.imageUrl || payload.image_url || payload.image || sr.image || null;

  const mediaRaw = sr?.media ?? payload?.media ?? null;

  const budget =
    moneyOrNull(sr?.budget) ??
    moneyOrNull(payload?.budget) ??
    moneyOrNull(payload?.budget_amount) ??
    null;

  // ✅ FIX: hvis kolonne er sat til null, må vi IKKE falde tilbage til payload
  const acceptedPriceRaw =
    pickDefined(sr, ["accepted_price", "acceptedPrice"]) !== undefined
      ? pickDefined(sr, ["accepted_price", "acceptedPrice"])
      : pickDefined(payload, ["accepted_price", "acceptedPrice"]);

  const accepted_price = moneyOrNull(acceptedPriceRaw) ?? null;

  const acceptedProviderId =
    pickDefined(sr, ["accepted_provider_id", "acceptedProviderId", "provider_id"]) !== undefined
      ? pickDefined(sr, ["accepted_provider_id", "acceptedProviderId", "provider_id"])
      : pickDefined(payload, ["accepted_provider_id", "acceptedProviderId", "provider_id"]) ?? null;

  const acceptedBidId =
    pickDefined(sr, ["accepted_bid_id", "acceptedBidId"]) !== undefined
      ? pickDefined(sr, ["accepted_bid_id", "acceptedBidId"])
      : pickDefined(payload, ["accepted_bid_id", "acceptedBidId"]) ?? null;

  const ownerDeliversBoatRaw =
    pickDefined(sr, ["owner_delivers_boat", "ownerDeliversBoat"]) !== undefined
      ? pickDefined(sr, ["owner_delivers_boat", "ownerDeliversBoat"])
      : pickDefined(payload, ["owner_delivers_boat", "ownerDeliversBoat"]);
  const transportModeRaw =
    pickDefined(sr, ["transport_mode", "transportMode"]) !== undefined
      ? pickDefined(sr, ["transport_mode", "transportMode"])
      : pickDefined(payload, ["transport_mode", "transportMode"]);
  const transport_mode = normalizeTransportMode(
    transportModeRaw ?? (toBool(ownerDeliversBoatRaw) ? "dropoff" : "pickup")
  );
  const owner_delivers_boat = ownerTransports(transport_mode);

  const ownerDeliveryDistanceRaw =
    pickDefined(sr, ["owner_delivery_distance_km", "ownerDeliveryDistanceKm"]) !== undefined
      ? pickDefined(sr, ["owner_delivery_distance_km", "ownerDeliveryDistanceKm"])
      : pickDefined(payload, ["owner_delivery_distance_km", "ownerDeliveryDistanceKm"]);
  const owner_delivery_distance_km = owner_delivers_boat
    ? toFiniteOrNull(ownerDeliveryDistanceRaw)
    : null;

  const flowStep =
    pickDefined(sr, ["flow_step", "flowStep"]) !== undefined
      ? pickDefined(sr, ["flow_step", "flowStep"])
      : pickDefined(payload, ["flow_step", "flowStep"]) ?? null;

  const proposedTime =
    pickDefined(sr, ["proposed_time", "proposedTime"]) !== undefined
      ? pickDefined(sr, ["proposed_time", "proposedTime"])
      : pickDefined(payload, ["proposed_time", "proposedTime"]) ?? null;

  const proposedBy =
    pickDefined(sr, ["proposed_by", "proposedBy"]) !== undefined
      ? pickDefined(sr, ["proposed_by", "proposedBy"])
      : pickDefined(payload, ["proposed_by", "proposedBy"]) ?? null;

  const confirmedTime =
    pickDefined(sr, ["confirmed_time", "confirmedTime"]) !== undefined
      ? pickDefined(sr, ["confirmed_time", "confirmedTime"])
      : pickDefined(payload, ["confirmed_time", "confirmedTime"]) ?? null;

  const timeConfirmedAt =
    pickDefined(sr, ["time_confirmed_at", "timeConfirmedAt"]) !== undefined
      ? pickDefined(sr, ["time_confirmed_at", "timeConfirmedAt"])
      : pickDefined(payload, ["time_confirmed_at", "timeConfirmedAt"]) ?? null;

  const rootId = categoryFields.categoryRoot || deriveCategoryRootKey(categoryFields.categoryKey) || "misc";
  const rootMeta = getCachedCategoryMeta(categoryFields.categoryKey || rootId);
  const normalizedServiceType = categoryFields.serviceType ?? serviceType;

  return {
    ...sr,
    payload,

    category_key: categoryFields.categoryKey,
    category_root: categoryFields.categoryRoot,
    categoryKey: categoryFields.categoryKey,
    categoryRoot: categoryFields.categoryRoot,
    categoryLabel,
    service_type: normalizedServiceType,
    service_name: serviceName,

    image_url: image,
    media: normalizeMedia(mediaRaw, image),

    budget,
    accepted_price,
    transport_mode,
    owner_delivers_boat,
    owner_delivery_distance_km,
    flow_step: flowStep,
    proposed_time: proposedTime,
    proposed_by: proposedBy,
    confirmed_time: confirmedTime,
    time_confirmed_at: timeConfirmedAt,

    acceptedProviderId,
    acceptedBidId,
    rootId,
    rootLabel: rootMeta.label,
    rootIcon: rootMeta.icon,
    transportMode: transport_mode,
    ownerDeliversBoat: owner_delivers_boat,
    ownerDeliveryDistanceKm: owner_delivery_distance_km,
    flowStep,
    proposedTime,
    proposedBy,
    confirmedTime,
    timeConfirmedAt,

    deadlineLabel: formatDeadline({ ...sr, payload }),
    locationParsed: extractLocation({ ...sr, payload }),
    winterStorage: normalizeWinterStorageDetails({ ...sr, payload }),
  };
}

/** ---------- catalog cache ---------- */
let _catalogMap = null;
let _catalogPromise = null;

export async function getServiceCatalogMap({ force = false } = {}) {
  if (!force && _catalogMap) return _catalogMap;
  if (!force && _catalogPromise) return _catalogPromise;

  _catalogPromise = (async () => {
    try {
      const map = await getServiceCategoryLeafLabelMap({ force });
      _catalogMap = map;
      return map;
    } catch (error) {
      console.warn("[getServiceCatalogMap] could not load service_categories:", error?.message || error);
      _catalogMap = {};
      return _catalogMap;
    } finally {
      _catalogPromise = null;
    }
  })();

  return _catalogPromise;
}

/** ---------- queries ---------- */
const BASE_SELECT_CANONICAL =
  "id, owner_id, provider_id, accepted_provider_id, status, title, description, payload, created_at, updated_at, accepted_bid_id, boat_id, category_key, category_root, service_type, service_name, budget, deadline_type, deadline_at, image_url, media, location, owner_delivers_boat, owner_delivery_distance_km, transport_mode, flow_step, proposed_time, proposed_by, confirmed_time, time_confirmed_at, accepted_price, accepted_at, started_at, completed_at, paid_at, payment, bids_count, marked_complete_at, marked_complete_by, payment_completed_at, documentation_locked, documentation_released_at, payment_reminder_count, last_reminder_sent_at, cancelled_at, cancelled_by, cancellation_actor_role, cancellation_reason, cancellation_stage, cancellation_fee_minor, cancellation_requires_review, cancellation_payment_status, cancellation_penalty_type, cancellation_penalty_minor, cancellation_penalty_status";
const BASE_SELECT_LEGACY =
  "id, owner_id, provider_id, accepted_provider_id, status, title, description, payload, created_at, updated_at, accepted_bid_id, boat_id, category_key, service_type, service_name, budget, deadline_type, deadline_at, image_url, media, location, owner_delivers_boat, owner_delivery_distance_km, transport_mode, flow_step, proposed_time, proposed_by, confirmed_time, time_confirmed_at, accepted_price, accepted_at, started_at, completed_at, paid_at, payment, bids_count, marked_complete_at, marked_complete_by, payment_completed_at, documentation_locked, documentation_released_at, payment_reminder_count, last_reminder_sent_at, cancelled_at, cancelled_by, cancellation_actor_role, cancellation_reason, cancellation_stage, cancellation_fee_minor, cancellation_requires_review, cancellation_payment_status, cancellation_penalty_type, cancellation_penalty_minor, cancellation_penalty_status";

const BOAT_SELECT = "boat:boats (id, owner_id, name, model, type, year, length, width, draft)";

async function runWithOptionalBoatJoin(buildQuery) {
  const attempts = [
    `${BASE_SELECT_CANONICAL}, ${BOAT_SELECT}`,
    BASE_SELECT_CANONICAL,
    `${BASE_SELECT_LEGACY}, ${BOAT_SELECT}`,
    BASE_SELECT_LEGACY,
  ];

  let lastResult = null;
  for (const selectStr of attempts) {
    const result = await buildQuery(selectStr);
    if (!result?.error) return result;
    lastResult = result;
  }

  return lastResult;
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
  const rows = Array.isArray(res.data) ? res.data : [];
  return rows.filter((row) => !isDeadlineExpired(row));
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

export async function placeBid({
  jobId,
  uid,
  priceType,
  fixedPrice,
  hourlyRate,
  estimatedHours,
  transportCost,
  materialsCost,
  message,
  deliveryLocation,
  deliveryDistanceKm,
}) {
  if (!jobId || !uid) throw new Error("Missing jobId/uid");

  const pt = priceType === "hourly" ? "hourly" : "fixed";
  const normalizedDeliveryLocation = normalizeBidDeliveryLocation(deliveryLocation);
  const normalizedDeliveryDistanceKm = toFiniteOrNull(deliveryDistanceKm);
  const hasOwnerDeliveryFlow = Boolean(
    normalizedDeliveryLocation ||
    normalizedDeliveryDistanceKm != null
  );
  const transportInt = hasOwnerDeliveryFlow ? 0 : Math.max(0, Math.round(Number(transportCost || 0)) || 0);
  const materialsInt = Math.max(0, Math.round(Number(materialsCost || 0)) || 0);

  let basePrice;
  let hourlyRateInt = null;
  let estimatedHoursFloat = null;

  if (pt === "hourly") {
    hourlyRateInt = parseInt(String(hourlyRate || "").replace(/[^\d]/g, ""), 10);
    estimatedHoursFloat = parseFloat(String(estimatedHours || "").replace(",", "."));
    if (!Number.isFinite(hourlyRateInt) || hourlyRateInt <= 0) throw new Error("Ugyldig timepris");
    if (!Number.isFinite(estimatedHoursFloat) || estimatedHoursFloat <= 0) throw new Error("Ugyldigt timetal");
    basePrice = Math.round(hourlyRateInt * estimatedHoursFloat);
  } else {
    basePrice = parseInt(String(fixedPrice || "").replace(/[^\d]/g, ""), 10);
    if (!Number.isFinite(basePrice) || basePrice <= 0) throw new Error("Ugyldig pris");
  }

  const totalPrice = basePrice + transportInt + materialsInt;

  const { data: bidRow, error } = await supabase
    .from("bids")
    .insert({
      service_request_id: jobId,
      provider_id: uid,
      price: totalPrice,
      price_type: pt,
      hourly_rate: hourlyRateInt,
      estimated_hours: estimatedHoursFloat,
      transport_cost: transportInt,
      materials_cost: materialsInt,
      message: message?.trim() ? message.trim() : null,
      delivery_location: normalizedDeliveryLocation?.location ?? null,
      delivery_location_lat: normalizedDeliveryLocation?.lat ?? null,
      delivery_location_lng: normalizedDeliveryLocation?.lng ?? null,
      delivery_location_label: normalizedDeliveryLocation?.label ?? null,
      delivery_distance_km: normalizedDeliveryDistanceKm,
    })
    .select("id")
    .single();

  if (error) throw error;

  // Best-effort: bud-oprettelse må ikke fejle pga. notifikation.
  if (bidRow?.id) {
    try {
      const { error: notifyErr } = await supabase.functions.invoke("notify-owner-new-bid", {
        body: { bid_id: bidRow.id },
      });
      if (notifyErr) {
        console.warn("[placeBid] notify-owner-new-bid fejl:", notifyErr.message || notifyErr);
      }
    } catch (e) {
      console.warn("[placeBid] notify-owner-new-bid exception:", e?.message || e);
    }
  }

  return true;
}

export async function updateJobStatus({ jobId, uid, status }) {
  if (!jobId || !uid) throw new Error("Missing jobId/uid");
  if (!status) throw new Error("Missing status");

  const now = new Date().toISOString();
  const patch = { status, updated_at: now };

  if (status === "in_progress") patch.started_at = now;
  if (status === "completed") patch.completed_at = now;

  const jobCore = await fetchJobCore(jobId);
  if (!jobCore) throw new Error("Job ikke fundet");

  const filterField = jobCore.accepted_provider_id ? "accepted_provider_id" : "provider_id";
  const { error } = await supabase
    .from("service_requests")
    .update(patch)
    .eq("id", jobId)
    .eq(filterField, uid);

  if (error) throw error;

  if (status === "in_progress") {
    try {
      const { data: notifyData, error: notifyErr } = await supabase.functions.invoke("notify-owner-job-started", {
        body: { job_id: jobId },
      });
      if (notifyErr) {
        console.warn(
          "[updateJobStatus] notify-owner-job-started fejl:",
          notifyErr.message || notifyErr,
          { jobId, status, uid }
        );
      } else {
        console.log("[updateJobStatus] notify-owner-job-started ok:", notifyData);
      }
    } catch (e) {
      console.warn("[updateJobStatus] notify-owner-job-started exception:", e?.message || e, {
        jobId,
        status,
        uid,
      });
    }
  }

  if (status === "completed") {
    try {
      const { data: notifyData, error: notifyErr } = await supabase.functions.invoke("notify-owner-job-completed", {
        body: { job_id: jobId },
      });
      if (notifyErr) {
        console.warn(
          "[updateJobStatus] notify-owner-job-completed fejl:",
          notifyErr.message || notifyErr,
          { jobId, status, uid, notifyData }
        );
      } else {
        console.log("[updateJobStatus] notify-owner-job-completed ok:", notifyData);
      }
    } catch (e) {
      console.warn("[updateJobStatus] notify-owner-job-completed exception:", e?.message || e, {
        jobId,
        status,
        uid,
      });
    }
  }

  return true;
}

/** ---------- robust job-action helpers (object OR positional) ---------- */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const asUuid = (v) => {
  const s = String(v ?? "").trim();
  return UUID_RE.test(s) ? s : null;
};

async function normalizeJobProviderArgs(arg1, arg2) {
  let jobIdRaw = null;
  let providerIdRaw = null;

  if (arg1 && typeof arg1 === "object" && !Array.isArray(arg1)) {
    const o = arg1;

    jobIdRaw =
      o.jobId ??
      o.id ??
      o.requestId ??
      o.serviceRequestId ??
      o.service_request_id ??
      o?.job?.id ??
      o?.jobRaw?.id ??
      null;

    providerIdRaw =
      o.providerId ??
      o.uid ??
      o.userId ??
      o.profileId ??
      o.provider_id ??
      null;
  } else {
    jobIdRaw = arg1 ?? null;
    providerIdRaw = arg2 ?? null;
  }

  if (!providerIdRaw) {
    const { data } = await supabase.auth.getSession();
    providerIdRaw = data?.session?.user?.id ?? null;
  }

  const jobId = asUuid(jobIdRaw);
  const pid = asUuid(providerIdRaw);

  if (!jobId || !pid) throw new Error("jobId/providerId mangler");

  return { jobId, pid };
}

async function fetchJobCore(jobId) {
  const { data, error } = await supabase
    .from("service_requests")
    .select("id, provider_id, accepted_provider_id, status, started_at, accepted_bid_id, payload")
    .eq("id", jobId)
    .maybeSingle();

  if (error) throw error;
  return data ?? null;
}

function assertAssignedToProvider(job, pid) {
  const assignedProvider = job?.accepted_provider_id ?? job?.provider_id ?? null;
  if (!assignedProvider || String(assignedProvider) !== String(pid)) {
    throw new Error("Du er ikke tildelt dette job.");
  }
}

function stripAssignmentKeys(payload) {
  const p = payload && typeof payload === "object" ? { ...payload } : {};
  const keys = [
    "provider_id",
    "accepted_provider_id",
    "acceptedProviderId",
    "accepted_bid_id",
    "acceptedBidId",
    "accepted_price",
    "acceptedPrice",
    "accepted_at",
    "acceptedAt",
    "started_at",
    "startedAt",
    "completed_at",
    "completedAt",
  ];
  for (const k of keys) {
    if (k in p) delete p[k];
  }
  return p;
}

/** ---------- provider job actions ---------- */
export async function startAssignedJob(arg1, arg2) {
  const { jobId, pid } = await normalizeJobProviderArgs(arg1, arg2);

  const job = await fetchJobCore(jobId);
  if (!job) throw new Error("Job ikke fundet");

  assertAssignedToProvider(job, pid);

  const now = new Date().toISOString();
  const startedAt = job.started_at ?? now;

  const filterField = job.accepted_provider_id ? "accepted_provider_id" : "provider_id";
  const { error } = await supabase
    .from("service_requests")
    .update({ status: "in_progress", started_at: startedAt, updated_at: now })
    .eq("id", jobId)
    .eq(filterField, pid);

  if (error) throw error;

  try {
    const { data: notifyData, error: notifyErr } = await supabase.functions.invoke("notify-owner-job-started", {
      body: { job_id: jobId },
    });
    if (notifyErr) {
      console.warn(
        "[startAssignedJob] notify-owner-job-started fejl:",
        notifyErr.message || notifyErr,
        { jobId, pid }
      );
    } else {
      console.log("[startAssignedJob] notify-owner-job-started ok:", notifyData);
    }
  } catch (e) {
    console.warn("[startAssignedJob] notify-owner-job-started exception:", e?.message || e, {
      jobId,
      pid,
    });
  }

  return true;
}

export async function completeAssignedJob(arg1, arg2) {
  const { jobId, pid } = await normalizeJobProviderArgs(arg1, arg2);

  const job = await fetchJobCore(jobId);
  if (!job) throw new Error("Job ikke fundet");

  assertAssignedToProvider(job, pid);

  const now = new Date().toISOString();

  const filterField = job.accepted_provider_id ? "accepted_provider_id" : "provider_id";
  const { error } = await supabase
    .from("service_requests")
    .update({ status: "completed", completed_at: now, updated_at: now })
    .eq("id", jobId)
    .eq(filterField, pid);

  if (error) throw error;

  try {
    const { data: notifyData, error: notifyErr } = await supabase.functions.invoke("notify-owner-job-completed", {
      body: { job_id: jobId },
    });
    if (notifyErr) {
      console.warn(
        "[completeAssignedJob] notify-owner-job-completed fejl:",
        notifyErr.message || notifyErr,
        { jobId, pid, notifyData }
      );
    } else {
      console.log("[completeAssignedJob] notify-owner-job-completed ok:", notifyData);
    }
  } catch (e) {
    console.warn("[completeAssignedJob] notify-owner-job-completed exception:", e?.message || e, {
      jobId,
      pid,
    });
  }

  return true;
}

export async function cancelAssignedJob(arg1, arg2) {
  const { jobId, pid } = await normalizeJobProviderArgs(arg1, arg2);
  return await cancelConfirmedRequestAsProvider({ jobId, providerId: pid });
}
