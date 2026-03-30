import { FLOW_STEPS } from "./flowSteps";

export const OWNER_CANCELLATION_FEE_RATE = 0.01;

export const CANCELLATION_PAYMENT_STATUSES = {
  NONE: "none",
  PAYMENT_REQUIRED: "payment_required",
  MANUAL_REVIEW_REQUIRED: "manual_review_required",
  NOT_APPLICABLE: "not_applicable",
};

export const CANCELLATION_PENALTY_TYPES = {
  STRIKE: "strike",
};

export const CANCELLATION_PENALTY_STATUSES = {
  NONE: "none",
  PENDING: "pending",
  MANUAL_REVIEW_REQUIRED: "manual_review_required",
};

export const REVIEW_REQUIRED_FLOW_STEPS = new Set([
  FLOW_STEPS.MECHANIC_EN_ROUTE,
  FLOW_STEPS.MECHANIC_ARRIVED,
  FLOW_STEPS.BOAT_RECEIVED,
  FLOW_STEPS.IN_PROGRESS,
  FLOW_STEPS.AWAITING_PAYMENT,
  FLOW_STEPS.COMPLETED,
]);

export const NON_CANCELLABLE_STATUSES = new Set([
  "completed",
  "paid",
  "reviewed",
  "deleted",
  "cancelled",
]);

function toNumberOrNull(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function normalizeRequestStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();

  if (["open", "åben", "aben", "aaben"].includes(s)) return "open";
  if (["assigned", "accepted", "booked", "tildelt"].includes(s)) return "assigned";
  if (["in_progress", "in-progress", "i_gang", "i-gang", "igang"].includes(s)) return "in_progress";
  if (["completed", "afsluttet"].includes(s)) return "completed";
  if (["paid", "betalt"].includes(s)) return "paid";
  if (["reviewed", "anmeldt"].includes(s)) return "reviewed";
  if (["deleted", "slettet"].includes(s)) return "deleted";
  if (["cancelled", "canceled", "annulleret"].includes(s)) return "cancelled";

  return s || "open";
}

export function getAssignedProviderId(request) {
  return (
    request?.accepted_provider_id ??
    request?.acceptedProviderId ??
    request?.provider_id ??
    request?.providerId ??
    null
  );
}

export function hasAcceptedAgreement(request) {
  const status = normalizeRequestStatus(request?.status);
  if (["assigned", "in_progress", "completed", "paid", "reviewed", "cancelled"].includes(status)) {
    return true;
  }

  return Boolean(
    request?.accepted_at ??
      request?.acceptedAt ??
      request?.accepted_bid_id ??
      request?.acceptedBidId ??
      getAssignedProviderId(request)
  );
}

export function getCancellationStage(request = {}) {
  const flowStep = String(request?.flow_step ?? request?.flowStep ?? "").trim().toLowerCase();

  if (flowStep === FLOW_STEPS.MECHANIC_EN_ROUTE) return "mechanic_en_route";
  if (flowStep === FLOW_STEPS.MECHANIC_ARRIVED) return "mechanic_arrived";
  if (flowStep === FLOW_STEPS.BOAT_RECEIVED) return "boat_received";
  if (flowStep === FLOW_STEPS.AWAITING_PAYMENT) return "awaiting_payment";
  if (flowStep === FLOW_STEPS.COMPLETED) return "completed";
  if (flowStep === FLOW_STEPS.IN_PROGRESS || request?.started_at || request?.startedAt) {
    return "work_started";
  }

  return "post_accept";
}

export function cancellationRequiresReview(request = {}) {
  const flowStep = String(request?.flow_step ?? request?.flowStep ?? "").trim().toLowerCase();
  return REVIEW_REQUIRED_FLOW_STEPS.has(flowStep) || Boolean(request?.started_at || request?.startedAt);
}

export function calculateOwnerCancellationFeeMinor(acceptedPriceDkk) {
  const amount = toNumberOrNull(acceptedPriceDkk);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.max(0, Math.round(amount * 100 * OWNER_CANCELLATION_FEE_RATE));
}

export function getOwnerCancellationPreview(request = {}) {
  const feeMinor = calculateOwnerCancellationFeeMinor(
    request?.accepted_price ?? request?.acceptedPrice ?? null
  );
  const requiresReview = cancellationRequiresReview(request);

  return {
    feeMinor,
    requiresReview,
    stage: getCancellationStage(request),
    paymentStatus: requiresReview
      ? CANCELLATION_PAYMENT_STATUSES.MANUAL_REVIEW_REQUIRED
      : feeMinor > 0
      ? CANCELLATION_PAYMENT_STATUSES.PAYMENT_REQUIRED
      : CANCELLATION_PAYMENT_STATUSES.NONE,
  };
}

export function getProviderCancellationPreview(request = {}) {
  const requiresReview = cancellationRequiresReview(request);
  return {
    requiresReview,
    stage: getCancellationStage(request),
    penaltyType: CANCELLATION_PENALTY_TYPES.STRIKE,
    penaltyMinor: 0,
    penaltyStatus: requiresReview
      ? CANCELLATION_PENALTY_STATUSES.MANUAL_REVIEW_REQUIRED
      : CANCELLATION_PENALTY_STATUSES.PENDING,
  };
}
