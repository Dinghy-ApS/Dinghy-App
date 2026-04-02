// lib/reviews/reviewRules.js

function normalizeStatus(raw) {
  const status = String(raw || "").trim().toLowerCase();
  if (["open", "åben", "aaben", "aben"].includes(status)) return "open";
  if (["assigned", "accepted", "booked", "tildelt"].includes(status)) return "assigned";
  if (["in_progress", "in-progress", "i_gang", "i-gang", "igang"].includes(status)) {
    return "in_progress";
  }
  if (["completed", "done", "closed", "afsluttet"].includes(status)) return "completed";
  if (["paid", "betalt"].includes(status)) return "paid";
  if (["reviewed", "anmeldt"].includes(status)) return "reviewed";
  if (["cancelled", "canceled", "annulleret"].includes(status)) return "cancelled";
  return status || "open";
}

function hasSucceededPayment(job, payment) {
  const paymentStatus = String(payment?.status || "").trim().toLowerCase();
  return Boolean(
    job?.paid_at ||
    job?.paidAt ||
    job?.payment_succeeded_at ||
    job?.paymentSucceededAt ||
    job?.payment?.succeeded_at ||
    job?.payment?.succeededAt ||
    payment?.succeeded_at ||
    payment?.succeededAt ||
    ["succeeded", "paid", "completed", "captured"].includes(paymentStatus)
  );
}

export function getReviewProviderId(job) {
  return (
    job?.acceptedProviderId ??
    job?.accepted_provider_id ??
    job?.providerId ??
    job?.provider_id ??
    null
  );
}

export function getReviewOwnerId(job) {
  return job?.ownerId ?? job?.owner_id ?? null;
}

export function hasExistingReviewFlag(job) {
  return Boolean(
    job?.isReviewed ||
    job?.reviewGiven ||
    job?.review_given ||
    job?.__hasReview ||
    (Array.isArray(job?.reviews) && job.reviews.length > 0)
  );
}

export function getReviewEligibilityFromJob(job, options = {}) {
  const providerId = getReviewProviderId(job);
  const ownerId = getReviewOwnerId(job);
  const statusSlug = normalizeStatus(job?.status);
  const alreadyReviewed =
    options.hasExistingReview === true ||
    hasExistingReviewFlag(job) ||
    statusSlug === "reviewed";
  const isPaid =
    statusSlug === "paid" ||
    statusSlug === "reviewed" ||
    hasSucceededPayment(job, options.payment);

  if (!job?.id) {
    return {
      allowed: false,
      code: "missing_job",
      message: "Opgaven kunne ikke findes.",
      providerId,
      ownerId,
      statusSlug,
      isPaid,
      alreadyReviewed,
    };
  }

  if (!providerId) {
    return {
      allowed: false,
      code: "missing_provider",
      message: "Mangler mekaniker på opgaven.",
      providerId,
      ownerId,
      statusSlug,
      isPaid,
      alreadyReviewed,
    };
  }

  if (options.providerId && String(options.providerId) !== String(providerId)) {
    return {
      allowed: false,
      code: "provider_mismatch",
      message: "Den valgte mekaniker matcher ikke opgaven.",
      providerId,
      ownerId,
      statusSlug,
      isPaid,
      alreadyReviewed,
    };
  }

  if (!ownerId) {
    return {
      allowed: false,
      code: "missing_owner",
      message: "Mangler bådejer på opgaven.",
      providerId,
      ownerId,
      statusSlug,
      isPaid,
      alreadyReviewed,
    };
  }

  if (options.ownerId && String(options.ownerId) !== String(ownerId)) {
    return {
      allowed: false,
      code: "owner_mismatch",
      message: "Du kan kun anmelde dine egne opgaver.",
      providerId,
      ownerId,
      statusSlug,
      isPaid,
      alreadyReviewed,
    };
  }

  if (alreadyReviewed) {
    return {
      allowed: false,
      code: "already_reviewed",
      message: "Du har allerede anmeldt denne opgave.",
      providerId,
      ownerId,
      statusSlug,
      isPaid,
      alreadyReviewed,
    };
  }

  if (!isPaid) {
    return {
      allowed: false,
      code: "not_ready",
      message: "Du kan først anmelde, når betalingen er registreret.",
      providerId,
      ownerId,
      statusSlug,
      isPaid,
      alreadyReviewed,
    };
  }

  return {
    allowed: true,
    code: "eligible",
    message: "",
    providerId,
    ownerId,
    statusSlug,
    isPaid,
    alreadyReviewed,
  };
}

