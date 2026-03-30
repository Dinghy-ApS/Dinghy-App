// services/requests/bids.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray, throwIfError } from "./helpers";
import { FLOW_STEPS } from "../../constants/flowSteps";
import { notifyOwnerBidWithdrawn } from "./notifications";

/** -------------------- helpers -------------------- */

function parseDkkToInt(value) {
  const s = String(value ?? "").trim();
  const digits = s.replace(/[^\d]/g, ""); // kun tal
  const n = digits ? Number(digits) : NaN;
  return Number.isFinite(n) ? n : null;
}

function toFiniteOrNull(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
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

function hasOwnerDeliveryFlow(args = {}) {
  const normalizedDeliveryLocation = normalizeBidDeliveryLocation(args?.deliveryLocation);
  const normalizedDeliveryDistanceKm = toFiniteOrNull(args?.deliveryDistanceKm);
  return Boolean(normalizedDeliveryLocation || normalizedDeliveryDistanceKm != null);
}

/** -------------------- BIDS -------------------- */

export async function addBid(jobId, providerId, price, message) {
  if (!jobId) throw new Error("jobId mangler");
  if (!providerId) throw new Error("providerId mangler");

  const { data, error } = await supabase
    .from(T.bids)
    .insert({
      service_request_id: jobId,
      provider_id: providerId,
      price: Number(price),
      message: message || "",
      accepted: false,
      status: "active",
    })
    .select("*")
    .single();

  throwIfError(error, "Kunne ikke oprette bud");

  if (data?.id) {
    try {
      const { error: notifyErr } = await supabase.functions.invoke("notify-owner-new-bid", {
        body: { bid_id: data.id },
      });
      if (notifyErr) {
        console.warn("[addBid] notify-owner-new-bid fejl:", notifyErr.message || notifyErr);
      }
    } catch (e) {
      console.warn("[addBid] notify-owner-new-bid exception:", e?.message || e);
    }
  }

  return data;
}

/**
 * Opdater eksisterende aktivt bud (samme række)
 * - forhindrer flere aktive bud fra samme provider på samme job
 */
export async function updateBid(args = {}) {
  const {
    bidId,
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
  } = args;
  if (!bidId) throw new Error("Mangler bidId.");
  if (!uid) throw new Error("Mangler uid.");

  const pt = priceType === "hourly" ? "hourly" : "fixed";
  const transportInt = hasOwnerDeliveryFlow(args)
    ? 0
    : Math.max(0, Math.round(Number(transportCost || 0)) || 0);
  const materialsInt = Math.max(0, Math.round(Number(materialsCost || 0)) || 0);

  let basePrice;
  let hourlyRateInt = null;
  let estimatedHoursFloat = null;

  if (pt === "hourly") {
    hourlyRateInt = parseInt(String(hourlyRate || "").replace(/[^\d]/g, ""), 10);
    estimatedHoursFloat = parseFloat(String(estimatedHours || "").replace(",", "."));
    if (!Number.isFinite(hourlyRateInt) || hourlyRateInt <= 0) throw new Error("Ugyldig timepris.");
    if (!Number.isFinite(estimatedHoursFloat) || estimatedHoursFloat <= 0) throw new Error("Ugyldigt timetal.");
    basePrice = Math.round(hourlyRateInt * estimatedHoursFloat);
  } else {
    basePrice = parseDkkToInt(fixedPrice);
    if (basePrice === null || basePrice <= 0) throw new Error("Ugyldig pris.");
  }

  const totalPrice = basePrice + transportInt + materialsInt;

  const payload = {
    price: totalPrice,
    price_type: pt,
    hourly_rate: hourlyRateInt,
    estimated_hours: estimatedHoursFloat,
    transport_cost: transportInt,
    materials_cost: materialsInt,
    message: String(message ?? "").trim() || null,
    status: "active",
    updated_at: new Date().toISOString(),
  };

  if (Object.prototype.hasOwnProperty.call(args, "deliveryLocation")) {
    const normalizedDeliveryLocation = normalizeBidDeliveryLocation(deliveryLocation);
    payload.delivery_location = normalizedDeliveryLocation?.location ?? null;
    payload.delivery_location_lat = normalizedDeliveryLocation?.lat ?? null;
    payload.delivery_location_lng = normalizedDeliveryLocation?.lng ?? null;
    payload.delivery_location_label = normalizedDeliveryLocation?.label ?? null;
  }

  if (Object.prototype.hasOwnProperty.call(args, "deliveryDistanceKm")) {
    payload.delivery_distance_km = toFiniteOrNull(deliveryDistanceKm);
  }

  const { data, error } = await supabase
    .from(T.bids)
    .update(payload)
    .eq("id", bidId)
    .eq("provider_id", uid)
    .eq("status", "active")
    .select("*");

  throwIfError(error, "Kunne ikke opdatere bud");

  const row = safeArray(data)[0] ?? null;
  if (!row) {
    throw new Error("Kunne ikke opdatere bud (måske er det ikke længere aktivt).");
  }

  return row;
}

/**
 * Træk et aktivt bud tilbage
 */
export async function withdrawBid({ bidId, uid }) {
  if (!bidId) throw new Error("Mangler bidId.");
  if (!uid) throw new Error("Mangler uid.");

  const bid = await supabase
    .from(T.bids)
    .select("id, provider_id, service_request_id, status")
    .eq("id", bidId)
    .eq("provider_id", uid)
    .maybeSingle();

  throwIfError(bid.error, "Kunne ikke hente buddet");
  if (!bid.data?.id) throw new Error("Buddet findes ikke.");

  const bidStatus = String(bid.data.status || "active").toLowerCase();
  if (bidStatus !== "active") {
    throw new Error("Buddet er ikke længere aktivt og kan ikke trækkes tilbage.");
  }

  const request = await supabase
    .from(T.serviceRequests)
    .select("id, status, accepted_provider_id, provider_id, accepted_at, started_at")
    .eq("id", bid.data.service_request_id)
    .maybeSingle();

  throwIfError(request.error, "Kunne ikke hente opgaven");
  if (!request.data?.id) throw new Error("Opgaven findes ikke.");

  const requestStatus = String(request.data.status || "open").trim().toLowerCase();
  const assignedProviderId = request.data.accepted_provider_id ?? request.data.provider_id ?? null;
  if (
    requestStatus !== "open" ||
    assignedProviderId ||
    request.data.accepted_at ||
    request.data.started_at
  ) {
    throw new Error(
      "Buddet kan kun trækkes tilbage mens opgaven er åben og ingen mekaniker er valgt."
    );
  }

  const payload = {
    status: "withdrawn",
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from(T.bids)
    .update(payload)
    .eq("id", bidId)
    .eq("provider_id", uid)
    .eq("status", "active")
    .select("*");

  throwIfError(error, "Kunne ikke trække bud tilbage");

  const row = safeArray(data)[0] ?? null;
  if (!row) {
    throw new Error("Kunne ikke trække bud tilbage (måske er det ikke længere aktivt).");
  }

  try {
    await notifyOwnerBidWithdrawn({ bidId: row.id });
  } catch (error) {
    console.warn("[withdrawBid] notifyOwnerBidWithdrawn fejl:", error?.message || error);
  }

  return row;
}

export async function getBids(jobId) {
  if (!jobId) return [];

  const { data, error } = await supabase
    .from(T.bids)
    .select("*")
    .eq("service_request_id", jobId)
    .order("created_at", { ascending: false });

  throwIfError(error, "Kunne ikke hente bud");
  const bids = safeArray(data).map((b) => ({ ...b, accepted: !!b.accepted }));

  if (!bids.length) return bids;

  const bidIds = bids.map((b) => b.id).filter(Boolean);
  const { data: commentData } = await supabase
    .from("bid_comments")
    .select("bid_id")
    .in("bid_id", bidIds);

  const countMap = {};
  for (const row of commentData || []) {
    countMap[row.bid_id] = (countMap[row.bid_id] || 0) + 1;
  }

  return bids.map((b) => ({ ...b, comment_count: countMap[b.id] || 0 }));
}

async function getBid(jobId, bidId) {
  if (!jobId || !bidId) return null;

  const { data, error } = await supabase
    .from(T.bids)
    .select("*")
    .eq("id", bidId)
    .eq("service_request_id", jobId)
    .maybeSingle();

  throwIfError(error, "Kunne ikke hente bud");
  return data ?? null;
}

export async function acceptBid(jobId, bidId) {
  if (!jobId || !bidId) throw new Error("jobId/bidId mangler.");

  const bid = await getBid(jobId, bidId);
  if (!bid) throw new Error("Bud findes ikke.");

  const { data: currentRequest, error: requestReadErr } = await supabase
    .from(T.serviceRequests)
    .select("id, flow_step, proposed_time, proposed_by, confirmed_time, time_confirmed_at")
    .eq("id", jobId)
    .maybeSingle();

  throwIfError(requestReadErr, "Kunne ikke hente opgaven");
  if (!currentRequest?.id) throw new Error("Opgaven findes ikke.");

  const providerId = bid.provider_id || null;
  const price = Number.isFinite(Number(bid.price)) ? Number(bid.price) : 0;
  const hasExistingTimeState = Boolean(
    currentRequest?.flow_step ||
    currentRequest?.proposed_time ||
    currentRequest?.proposed_by ||
    currentRequest?.confirmed_time ||
    currentRequest?.time_confirmed_at
  );
  const requestPatch = {
    status: "assigned",
    accepted_bid_id: bidId,
    accepted_provider_id: providerId,
    accepted_price: price,
    accepted_at: new Date().toISOString(),
    provider_id: providerId,
    ...(!hasExistingTimeState
      ? {
          flow_step: FLOW_STEPS.AWAITING_TIME,
          proposed_time: null,
          proposed_by: null,
          confirmed_time: null,
          time_confirmed_at: null,
        }
      : {}),
  };

  const { error: reqErr } = await supabase
    .from(T.serviceRequests)
    .update(requestPatch)
    .eq("id", jobId);

  throwIfError(reqErr, "Kunne ikke tildele opgaven");

  // behold din eksisterende logik (trigger kan evt. sætte status)
  const { error: bidErr } = await supabase
    .from(T.bids)
    .update({ accepted: true })
    .eq("id", bidId);

  throwIfError(bidErr, "Kunne ikke acceptere bud");

  return true;
}

/** -------------------- JOB ACTIONS --------------------
 *  ✅ Ingen lokale start/complete/cancel her (så ingen shadowing).
 *  ✅ Re-export fra jobs.js, så eksisterende imports fortsat virker.
 */
export { startAssignedJob, completeAssignedJob, cancelAssignedJob } from "./jobs";
