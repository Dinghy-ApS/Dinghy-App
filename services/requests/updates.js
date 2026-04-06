// services/requests/updates.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { throwIfError, toIsoOrNull } from "./helpers";
import { TRANSPORT_MODES, normalizeTransportMode, ownerTransports } from "../../constants/transportModes";
import { FLOW_STEPS } from "../../constants/flowSteps";
import { notifyTimeProposal } from "./notifications";
import { resolveCanonicalCategoryFields } from "../categories/catalog";

function isMissingColumnError(error, columnName) {
  const message = String(error?.message || error?.details || error?.hint || "").toLowerCase();
  return message.includes(String(columnName || "").toLowerCase()) && message.includes("column");
}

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

  if (payload.categoryKey !== undefined && payload.category_key === undefined) {
    payload.category_key = payload.categoryKey;
    delete payload.categoryKey;
  }

  if (payload.categoryRoot !== undefined && payload.category_root === undefined) {
    payload.category_root = payload.categoryRoot;
    delete payload.categoryRoot;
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

  const categoryFields = resolveCanonicalCategoryFields({
    categoryKey:
      payload.category_key ??
      payload.payload?.category_key ??
      payload.payload?.categoryKey,
    serviceType:
      payload.service_type ??
      payload.payload?.service_type ??
      payload.payload?.serviceType,
    categoryRoot:
      payload.category_root ??
      payload.payload?.category_root ??
      payload.payload?.categoryRoot,
  });

  if (categoryFields.categoryKey) {
    payload.category_key = categoryFields.categoryKey;
  }
  if (categoryFields.categoryRoot) {
    payload.category_root = categoryFields.categoryRoot;
  }
  if (categoryFields.serviceType) {
    payload.service_type = categoryFields.serviceType;
  }

  return payload;
}

function normalizeTimeProposalRole(value) {
  const role = String(value || "").trim().toLowerCase();
  if (role === "mechanic" || role === "owner") return role;
  throw new Error("Ugyldig rolle for tidsforslag.");
}

async function updateTimeProposal(requestId, patch, { notifyAction } = {}) {
  if (!requestId) throw new Error("Mangler requestId.");

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq("id", requestId)
    .select("id, flow_step, proposed_time, proposed_by, confirmed_time, time_confirmed_at")
    .maybeSingle();

  throwIfError(error, "Kunne ikke opdatere tidspunktet");

  if (!data?.id) {
    throw new Error("Opgaven blev ikke fundet.");
  }

  if (notifyAction) {
    notifyTimeProposal({ requestId: data.id, action: notifyAction }).catch((notifyError) => {
      console.warn("[updateTimeProposal] notifikation fejlede:", notifyError?.message || notifyError, {
        requestId: data.id,
        notifyAction,
      });
    });
  }

  return data;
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

  let payload = normalizePatchForDb(patch);

  let { error } = await supabase.from(T.serviceRequests).update(payload).eq("id", id);
  if (error && payload?.category_root !== undefined && isMissingColumnError(error, "category_root")) {
    payload = { ...payload };
    delete payload.category_root;
    ({ error } = await supabase.from(T.serviceRequests).update(payload).eq("id", id));
  }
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
    category_key: safePatch.category_key ?? null,
    category_root: safePatch.category_root ?? null,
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

  const categoryFields = resolveCanonicalCategoryFields({
    categoryKey:
      safePatch.category_key ??
      incomingPayload.category_key ??
      incomingPayload.categoryKey,
    serviceType:
      safePatch.service_type ??
      incomingPayload.service_type ??
      incomingPayload.serviceType,
    categoryRoot:
      safePatch.category_root ??
      incomingPayload.category_root ??
      incomingPayload.categoryRoot,
  });

  safePatch.category_key = categoryFields.categoryKey;
  safePatch.category_root = categoryFields.categoryRoot;
  safePatch.service_type = categoryFields.serviceType;

  safePatch.payload = {
    ...incomingPayload,
    ...payloadCompat,
    category_key: categoryFields.categoryKey,
    category_root: categoryFields.categoryRoot,
    service_type: categoryFields.serviceType,
  };

  let { data, error } = await supabase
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

  if (error && safePatch?.category_root !== undefined && isMissingColumnError(error, "category_root")) {
    const fallbackPatch = { ...safePatch };
    delete fallbackPatch.category_root;

    ({ data, error } = await supabase
      .from(T.serviceRequests)
      .update(fallbackPatch)
      .eq("id", jobId)
      .eq("owner_id", ownerId)
      .in("status", ["open", "åben", "aben", "aaben"])
      .is("accepted_provider_id", null)
      .is("provider_id", null)
      .is("started_at", null)
      .select("id")
      .maybeSingle());
  }

  throwIfError(error, "Kunne ikke opdatere opgaven");

  if (!data?.id) {
    throw new Error("Opgaven kunne ikke opdateres (måske er den ikke længere åben).");
  }

  return data.id;
}

export async function markJobReviewed(jobId) {
  if (!jobId) return;

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status: "reviewed" })
    .eq("id", jobId);

  throwIfError(error, "Kunne ikke markere som anmeldt");
}

export async function proposeTime(requestId, time, proposedBy) {
  const isoTime = toIsoOrNull(time);
  if (!isoTime) throw new Error("Ugyldigt tidspunkt.");

  return updateTimeProposal(
    requestId,
    {
      proposed_time: isoTime,
      proposed_by: normalizeTimeProposalRole(proposedBy),
      confirmed_time: null,
      time_confirmed_at: null,
      flow_step: FLOW_STEPS.AWAITING_TIME,
    },
    { notifyAction: "proposed" }
  );
}

export async function confirmTime(requestId) {
  if (!requestId) throw new Error("Mangler requestId.");

  const { data: current, error: readError } = await supabase
    .from(T.serviceRequests)
    .select("id, proposed_time")
    .eq("id", requestId)
    .maybeSingle();

  throwIfError(readError, "Kunne ikke hente tidspunktet");

  const rawProposedTime = current?.proposed_time ?? null;
  const proposedTime = toIsoOrNull(rawProposedTime);
  if (!current?.id) throw new Error("Opgaven blev ikke fundet.");
  if (!proposedTime) throw new Error("Der er endnu ikke foreslået et tidspunkt.");

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .update({
      confirmed_time: proposedTime,
      time_confirmed_at: new Date().toISOString(),
      flow_step: FLOW_STEPS.TIME_CONFIRMED,
      updated_at: new Date().toISOString(),
    })
    .eq("id", requestId)
    .eq("proposed_time", rawProposedTime)
    .select("id, flow_step, proposed_time, proposed_by, confirmed_time, time_confirmed_at")
    .maybeSingle();

  throwIfError(error, "Kunne ikke bekræfte tidspunktet");

  if (!data?.id) {
    throw new Error("Tidspunktet blev ændret undervejs. Opdater opgaven og prøv igen.");
  }

  notifyTimeProposal({ requestId: data.id, action: "confirmed" }).catch((notifyError) => {
    console.warn("[confirmTime] notifikation fejlede:", notifyError?.message || notifyError, {
      requestId: data.id,
    });
  });

  return data;
}

export async function reproposeTime(requestId, newTime, proposedBy) {
  const isoTime = toIsoOrNull(newTime);
  if (!isoTime) throw new Error("Ugyldigt tidspunkt.");

  return updateTimeProposal(
    requestId,
    {
      proposed_time: isoTime,
      proposed_by: normalizeTimeProposalRole(proposedBy),
      confirmed_time: null,
      time_confirmed_at: null,
      flow_step: FLOW_STEPS.AWAITING_TIME,
    },
    { notifyAction: "proposed" }
  );
}
