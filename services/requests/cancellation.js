import { supabase } from "../../supabase";
import {
  CANCELLATION_PENALTY_STATUSES,
  CANCELLATION_PAYMENT_STATUSES,
  getAssignedProviderId,
  getOwnerCancellationPreview,
  getProviderCancellationPreview,
  hasAcceptedAgreement,
  NON_CANCELLABLE_STATUSES,
  normalizeRequestStatus,
} from "../../constants/cancellationPolicy";
import { throwIfError } from "./helpers";
import { notifyRequestCancelled } from "./notifications";
import { T } from "./tables";

const REQUEST_CANCEL_SELECT = [
  "id",
  "owner_id",
  "provider_id",
  "accepted_provider_id",
  "accepted_bid_id",
  "accepted_at",
  "accepted_price",
  "status",
  "flow_step",
  "started_at",
  "completed_at",
  "payload",
].join(",");

async function getRequestForCancellation(jobId) {
  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select(REQUEST_CANCEL_SELECT)
    .eq("id", jobId)
    .maybeSingle();

  throwIfError(error, "Kunne ikke hente opgaven");
  if (!data?.id) throw new Error("Opgaven findes ikke.");
  return data;
}

function buildPayloadCancellationCompat(prevPayload, nextCancellation) {
  const payload = prevPayload && typeof prevPayload === "object" ? { ...prevPayload } : {};
  return {
    ...payload,
    cancellation: {
      ...(payload.cancellation && typeof payload.cancellation === "object" ? payload.cancellation : {}),
      ...nextCancellation,
    },
  };
}

function ensureAcceptedAgreement(request) {
  if (!hasAcceptedAgreement(request)) {
    throw new Error("Aftalen er ikke bekræftet endnu.");
  }
}

function ensureNotFinalised(request) {
  const status = normalizeRequestStatus(request?.status);
  if (NON_CANCELLABLE_STATUSES.has(status)) {
    if (status === "cancelled") throw new Error("Opgaven er allerede annulleret.");
    if (status === "deleted") throw new Error("Opgaven er allerede slettet.");
    throw new Error("Opgaven kan ikke annulleres her. Kontakt support hvis du har brug for hjælp.");
  }
}

export async function cancelConfirmedRequestAsOwner({ jobId, ownerId, reason } = {}) {
  if (!jobId) throw new Error("Mangler jobId.");
  if (!ownerId) throw new Error("Mangler ownerId.");

  const request = await getRequestForCancellation(jobId);
  if (String(request.owner_id || "") !== String(ownerId)) {
    throw new Error("Du ejer ikke denne opgave.");
  }

  ensureAcceptedAgreement(request);
  ensureNotFinalised(request);

  const providerId = getAssignedProviderId(request);
  if (!providerId) {
    throw new Error("Opgaven er ikke længere tildelt en mekaniker.");
  }

  const preview = getOwnerCancellationPreview(request);
  const now = new Date().toISOString();
  const reasonText = String(reason || "").trim() || "Annulleret af bådejer via app";

  const nextCancellation = {
    actor_role: "owner",
    cancelled_at: now,
    cancelled_by: ownerId,
    reason: reasonText,
    stage: preview.stage,
    fee_minor: preview.feeMinor,
    requires_review: preview.requiresReview,
    payment_status: preview.paymentStatus,
    penalty_type: null,
    penalty_minor: 0,
    penalty_status: CANCELLATION_PENALTY_STATUSES.NONE,
  };

  const patch = {
    status: "cancelled",
    cancelled_at: now,
    cancelled_by: ownerId,
    cancellation_actor_role: "owner",
    cancellation_reason: reasonText,
    cancellation_stage: preview.stage,
    cancellation_fee_minor: preview.feeMinor,
    cancellation_requires_review: preview.requiresReview,
    cancellation_payment_status: preview.paymentStatus,
    cancellation_penalty_type: null,
    cancellation_penalty_minor: 0,
    cancellation_penalty_status: CANCELLATION_PENALTY_STATUSES.NONE,
    updated_at: now,
    payload: buildPayloadCancellationCompat(request.payload, nextCancellation),
  };

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .update(patch)
    .eq("id", jobId)
    .eq("owner_id", ownerId)
    .select("id")
    .maybeSingle();

  throwIfError(error, "Kunne ikke annullere opgaven");
  if (!data?.id) throw new Error("Opgaven kunne ikke annulleres.");

  try {
    await notifyRequestCancelled({ requestId: jobId });
  } catch (error) {
    console.warn("[cancelConfirmedRequestAsOwner] notifyRequestCancelled fejl:", error?.message || error);
  }

  return preview;
}

export async function cancelConfirmedRequestAsProvider({ jobId, providerId, reason } = {}) {
  if (!jobId) throw new Error("Mangler jobId.");
  if (!providerId) throw new Error("Mangler providerId.");

  const request = await getRequestForCancellation(jobId);
  ensureAcceptedAgreement(request);
  ensureNotFinalised(request);

  const assignedProviderId = getAssignedProviderId(request);
  if (!assignedProviderId || String(assignedProviderId) !== String(providerId)) {
    throw new Error("Du er ikke tildelt denne opgave.");
  }

  const preview = getProviderCancellationPreview(request);
  const now = new Date().toISOString();
  const reasonText = String(reason || "").trim() || "Annulleret af mekaniker via app";

  const nextCancellation = {
    actor_role: "provider",
    cancelled_at: now,
    cancelled_by: providerId,
    reason: reasonText,
    stage: preview.stage,
    fee_minor: 0,
    requires_review: preview.requiresReview,
    payment_status: CANCELLATION_PAYMENT_STATUSES.NOT_APPLICABLE,
    penalty_type: preview.penaltyType,
    penalty_minor: preview.penaltyMinor,
    penalty_status: preview.penaltyStatus,
  };

  const patch = {
    status: "cancelled",
    cancelled_at: now,
    cancelled_by: providerId,
    cancellation_actor_role: "provider",
    cancellation_reason: reasonText,
    cancellation_stage: preview.stage,
    cancellation_fee_minor: 0,
    cancellation_requires_review: preview.requiresReview,
    cancellation_payment_status: CANCELLATION_PAYMENT_STATUSES.NOT_APPLICABLE,
    cancellation_penalty_type: preview.penaltyType,
    cancellation_penalty_minor: preview.penaltyMinor,
    cancellation_penalty_status: preview.penaltyStatus,
    updated_at: now,
    payload: buildPayloadCancellationCompat(request.payload, nextCancellation),
  };

  // Brug det felt der faktisk er sat for denne opgave (accepted_provider_id foretrækkes)
  const filterField = request.accepted_provider_id ? "accepted_provider_id" : "provider_id";

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .update(patch)
    .eq("id", jobId)
    .eq(filterField, providerId)
    .select("id")
    .maybeSingle();

  throwIfError(error, "Kunne ikke annullere opgaven");
  if (!data?.id) throw new Error("Opgaven kunne ikke annulleres.");

  try {
    await notifyRequestCancelled({ requestId: jobId });
  } catch (error) {
    console.warn("[cancelConfirmedRequestAsProvider] notifyRequestCancelled fejl:", error?.message || error);
  }

  return preview;
}
