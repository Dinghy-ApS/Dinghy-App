// services/requests/updates.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { throwIfError } from "./helpers";
import { TRANSPORT_MODES, normalizeTransportMode, ownerTransports } from "../../constants/transportModes";

/**
 * Normaliser patch keys (camelCase -> snake_case) + rydder undefined.
 * (Matcher mønsteret i jeres eksisterende updateServiceRequest)
 */
function normalizePatchForDb(patch) {
  const payload = { ...(patch || {}) };

  // CamelCase -> snake_case (UI -> DB)
  if (payload.deadlineType !== undefined && payload.deadline_type === undefined) {
    payload.deadline_type = payload.deadlineType;
    delete payload.deadlineType;
  }
  if (payload.deadlineAt !== undefined && payload.deadline_at === undefined) {
    payload.deadline_at = payload.deadlineAt;
    delete payload.deadlineAt;
  }
  if (payload.deadline !== undefined && payload.deadline_at === undefined) {
    // Hvis UI sender deadline som "flexible" kan vi sætte den til null
    payload.deadline_at = payload.deadline === "flexible" ? null : payload.deadline;
    delete payload.deadline;
  }
  delete payload.specificTime;
  delete payload.specific_time;

  if (payload.imageUrl !== undefined && payload.image_url === undefined) {
    payload.image_url = payload.imageUrl;
    delete payload.imageUrl;
  }

  if (payload.serviceType !== undefined && payload.service_type === undefined) {
    payload.service_type = payload.serviceType;
    delete payload.serviceType;
  }

  if (payload.serviceName !== undefined && payload.service_name === undefined) {
    payload.service_name = payload.serviceName;
    delete payload.serviceName;
  }

  if (payload.ownerDeliversBoat !== undefined && payload.owner_delivers_boat === undefined) {
    payload.owner_delivers_boat = payload.ownerDeliversBoat;
    delete payload.ownerDeliversBoat;
  }

  if (payload.ownerDeliveryDistanceKm !== undefined && payload.owner_delivery_distance_km === undefined) {
    payload.owner_delivery_distance_km = payload.ownerDeliveryDistanceKm;
    delete payload.ownerDeliveryDistanceKm;
  }

  // Ryd op
  Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);

  // Hvis deadline_type er Fleksibel, så giver deadline_at ikke mening
  if (String(payload.deadline_type || "").toLowerCase() === "fleksibel") {
    payload.deadline_at = null;
  }

  return payload;
}

export async function updateRequestStatus(requestId, status) {
  if (!requestId) return;

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status: String(status || "open") })
    .eq("id", requestId);

  throwIfError(error, "Kunne ikke opdatere status");
}

/**
 * Generel update (uden owner-guards).
 * Beholdes til intern/admin-brug.
 */
export async function updateServiceRequest(id, patch) {
  if (!id) return;

  const payload = normalizePatchForDb(patch);

  const { error } = await supabase.from(T.serviceRequests).update(payload).eq("id", id);
  throwIfError(error, "Kunne ikke opdatere opgaven");
}

/**
 * ✅ Owner update af service_request
 * - beskytter på server-siden via filters (owner_id + status + ikke tildelt + ikke startet)
 * - opdaterer både columns + payload (backwards compat)
 */
export async function updateServiceRequestAsOwner({ jobId, ownerId, patch }) {
  if (!jobId) throw new Error("Mangler jobId.");
  if (!ownerId) throw new Error("Mangler ownerId.");

  const safePatch = normalizePatchForDb(patch);
  const incomingPayload =
    safePatch.payload && typeof safePatch.payload === "object" ? { ...safePatch.payload } : {};
  delete incomingPayload.specificTime;
  delete incomingPayload.specific_time;

  // Backwards compat payload merge (så alt der læser payload stadig virker)
  const payloadCompat = {
    title: safePatch.title ?? null,
    service_type: safePatch.service_type ?? null,
    service_name: safePatch.service_name ?? null,
    description: safePatch.description ?? "",
    budget: safePatch.budget ?? null,
    deadlineType: safePatch.deadline_type ?? null,
    deadline: safePatch.deadline_at ?? null,
    location: safePatch.location ?? null,
    image_url: safePatch.image_url ?? null,
    owner_delivers_boat:
      safePatch.owner_delivers_boat ??
      incomingPayload.owner_delivers_boat ??
      incomingPayload.ownerDeliversBoat,
    owner_delivery_distance_km:
      safePatch.owner_delivery_distance_km ??
      incomingPayload.owner_delivery_distance_km ??
      incomingPayload.ownerDeliveryDistanceKm,
    transport_mode:
      normalizeTransportMode(
        incomingPayload.transport_mode ??
        incomingPayload.transportMode ??
        (safePatch.owner_delivers_boat === true
          ? TRANSPORT_MODES.DROPOFF
          : safePatch.owner_delivers_boat === false
            ? TRANSPORT_MODES.PICKUP
            : undefined)
      ) || undefined,
  };

  Object.keys(payloadCompat).forEach((key) => payloadCompat[key] === undefined && delete payloadCompat[key]);

  safePatch.payload = {
    ...incomingPayload,
    ...payloadCompat,
  };

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .update(safePatch)
    .eq("id", jobId)
    .eq("owner_id", ownerId)
    .in("status", ["open", "åben", "aben", "aaben"])
    // “ikke tildelt” — nogle steder bruges accepted_provider_id, andre steder provider_id
    .is("accepted_provider_id", null)
    .is("provider_id", null)
    // “ikke startet”
    .is("started_at", null)
    .select("id")
    .maybeSingle();

  throwIfError(error, "Kunne ikke opdatere opgaven");

  if (!data?.id) {
    throw new Error("Opgaven kunne ikke opdateres (måske er den ikke længere åben).");
  }

  return data.id;
}

export async function markRequestPaid(jobId, amountMinor) {
  if (!jobId) return;

  const payment = {
    clientMarkedPaid: true,
    amount: typeof amountMinor === "number" ? amountMinor : null,
    currency: "dkk",
    updatedAt: new Date().toISOString(),
    succeededAt: new Date().toISOString(),
  };

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      payment,
    })
    .eq("id", jobId);

  throwIfError(error, "Kunne ikke markere som betalt");
}

export async function markJobPaid(jobId, amountMinor) {
  return await markRequestPaid(jobId, amountMinor);
}

export async function markJobReviewed(jobId) {
  if (!jobId) return;

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status: "reviewed" })
    .eq("id", jobId);

  throwIfError(error, "Kunne ikke markere som anmeldt");
}
