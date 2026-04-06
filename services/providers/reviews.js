// services/providers/reviews.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray, normalizeSupabaseError, toNumberOrNull } from "../_shared/utils";
import { getCachedCategoryLabel, resolveCanonicalCategoryFields } from "../categories";
import {
  ReviewInputSchema,
  getFirstReviewValidationError,
} from "../../lib/schemas/reviewSchema";
import { getReviewEligibilityFromJob } from "../../lib/reviews/reviewRules";

function pickReviewTitle(job) {
  const categoryFields = resolveCanonicalCategoryFields({
    category_key: job?.category_key,
    service_type: job?.service_type,
  });
  const categoryLabel = categoryFields.categoryKey
    ? getCachedCategoryLabel(categoryFields.categoryKey)
    : null;

  return job?.service_name || job?.title || categoryLabel || job?.category_key || job?.service_type || "Serviceopgave";
}

function mapReviewRow(row, requestMap) {
  const rating = toNumberOrNull(row?.rating) ?? 0;
  const request = requestMap.get(row?.service_request_id) || null;

  return {
    id: row?.id || null,
    serviceRequestId: row?.service_request_id || null,
    ownerId: row?.owner_id || null,
    providerId: row?.provider_id || null,
    rating,
    comment: row?.comment ? String(row.comment).trim() : "",
    createdAt: row?.created_at || null,
    created_at: row?.created_at || null,
    serviceTitle: pickReviewTitle(request),
  };
}

function normalizeReviewWriteError(error) {
  const normalized = normalizeSupabaseError(error, "Kunne ikke gemme anmeldelse");

  if (normalized?.code === "23505") {
    return new Error("Du har allerede anmeldt denne opgave.");
  }

  if (normalized?.code === "23514") {
    return new Error("Anmeldelsen er ugyldig. Tjek rating og kommentar.");
  }

  return normalized;
}

async function fetchReviewJobContext(jobId) {
  if (!jobId) throw new Error("jobId mangler");

  const [{ data: job, error: jobError }, { data: payments, error: paymentError }] =
    await Promise.all([
      supabase.from(T.serviceRequests).select("*").eq("id", jobId).maybeSingle(),
      supabase
        .from(T.payments)
        .select("id,status,succeeded_at,created_at")
        .eq("service_request_id", jobId)
        .order("created_at", { ascending: false })
        .limit(1),
    ]);

  if (jobError) throw normalizeSupabaseError(jobError, "Kunne ikke hente opgaven");
  if (paymentError) throw normalizeSupabaseError(paymentError, "Kunne ikke hente betaling");

  return { job, payment: safeArray(payments)[0] || null };
}

export async function hasProviderReviewForJobRelation({ providerId, ownerId, jobId }) {
  if (!providerId || !ownerId || !jobId) return false;

  const { data, error } = await supabase
    .from(T.reviews)
    .select("id")
    .eq("provider_id", providerId)
    .eq("owner_id", ownerId)
    .eq("service_request_id", jobId)
    .limit(1);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke tjekke anmeldelse");
  return safeArray(data).length > 0;
}

export async function getProviderReviewEligibility({ providerId, ownerId, jobId }) {
  if (!providerId) {
    return { allowed: false, code: "missing_provider", message: "Mangler mekaniker på opgaven." };
  }
  if (!ownerId) {
    return { allowed: false, code: "missing_owner", message: "Mangler bådejer på opgaven." };
  }
  if (!jobId) {
    return { allowed: false, code: "missing_job", message: "Opgaven kunne ikke findes." };
  }

  const [{ job, payment }, duplicateExists] = await Promise.all([
    fetchReviewJobContext(jobId),
    hasProviderReviewForJobRelation({ providerId, ownerId, jobId }),
  ]);

  const base = getReviewEligibilityFromJob(job, {
    providerId,
    ownerId,
    payment,
    hasExistingReview: duplicateExists,
  });

  if (!base.allowed) return base;
  if (duplicateExists) {
    return {
      ...base,
      allowed: false,
      code: "already_reviewed",
      message: "Du har allerede anmeldt denne opgave.",
    };
  }

  return base;
}

export async function addProviderReview({ providerId, ownerId, jobId, rating, comment }) {
  const parsed = ReviewInputSchema.safeParse({
    rating: Number(rating),
    comment: comment ?? "",
  });

  if (!parsed.success) {
    throw new Error(getFirstReviewValidationError(parsed.error));
  }

  const eligibility = await getProviderReviewEligibility({ providerId, ownerId, jobId });
  if (!eligibility.allowed) {
    throw new Error(eligibility.message || "Denne anmeldelse kan ikke sendes endnu.");
  }

  const { error } = await supabase.from(T.reviews).insert({
    service_request_id: jobId,
    provider_id: providerId,
    owner_id: ownerId,
    rating: parsed.data.rating,
    comment: parsed.data.comment || null,
  });

  if (error) throw normalizeReviewWriteError(error);
  return true;
}

export async function getProviderReviewSummary(profileId) {
  if (!profileId) return { avgRating: 0, reviewCount: 0 };

  try {
    const { data, error } = await supabase.rpc("get_provider_rating_aggregates", {
      p_provider_ids: [profileId],
    });

    if (!error && Array.isArray(data) && data[0]) {
      const row = data[0];
      const avg =
        toNumberOrNull(row?.avg_rating) ??
        toNumberOrNull(row?.average_rating) ??
        toNumberOrNull(row?.avgRating) ??
        0;
      const count =
        toNumberOrNull(row?.rating_count) ??
        toNumberOrNull(row?.review_count) ??
        toNumberOrNull(row?.reviewCount) ??
        0;

      return {
        avgRating: avg > 0 ? Math.round(avg * 10) / 10 : 0,
        reviewCount: count > 0 ? Math.round(count) : 0,
      };
    }
  } catch {
    // Fallback below.
  }

  const { data: providerRow, error: providerError } = await supabase
    .from(T.providers)
    .select("rating,rating_sum,rating_count,review_count")
    .eq("profile_id", profileId)
    .maybeSingle();

  if (providerError) {
    throw normalizeSupabaseError(providerError, "Kunne ikke hente rating");
  }

  const directAvg = toNumberOrNull(providerRow?.rating);
  const directCount =
    toNumberOrNull(providerRow?.rating_count) ??
    toNumberOrNull(providerRow?.review_count) ??
    0;

  if (directAvg != null || directCount > 0) {
    return {
      avgRating: directAvg != null && directAvg > 0 ? Math.round(directAvg * 10) / 10 : 0,
      reviewCount: directCount > 0 ? Math.round(directCount) : 0,
    };
  }

  const { data: reviewRows, error: reviewError } = await supabase
    .from(T.reviews)
    .select("rating")
    .eq("provider_id", profileId);

  if (reviewError) {
    throw normalizeSupabaseError(reviewError, "Kunne ikke hente ratings");
  }

  const ratings = safeArray(reviewRows)
    .map((row) => toNumberOrNull(row?.rating))
    .filter((value) => value != null && value > 0);

  if (!ratings.length) return { avgRating: 0, reviewCount: 0 };

  const avg = ratings.reduce((sum, value) => sum + value, 0) / ratings.length;
  return {
    avgRating: Math.round(avg * 10) / 10,
    reviewCount: ratings.length,
  };
}

export async function listProviderReviews(profileId, { limit = 20 } = {}) {
  if (!profileId) return [];

  const { data, error } = await supabase
    .from(T.reviews)
    .select("id,service_request_id,owner_id,provider_id,rating,comment,created_at")
    .eq("provider_id", profileId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente anmeldelser");

  const rows = safeArray(data);
  const requestIds = rows.map((row) => row?.service_request_id).filter(Boolean);
  const requestMap = new Map();

  if (requestIds.length) {
    const { data: requests, error: requestError } = await supabase
      .from(T.serviceRequests)
      .select("id,title,service_name,category_key,category_root,service_type")
      .in("id", requestIds);

    if (requestError) {
      throw normalizeSupabaseError(requestError, "Kunne ikke hente opgaveinfo til anmeldelser");
    }

    for (const row of safeArray(requests)) {
      if (row?.id) requestMap.set(row.id, row);
    }
  }

  return rows.map((row) => mapReviewRow(row, requestMap));
}

export async function getProviderReviewFeed(profileId, options = {}) {
  const limit = Number.isFinite(Number(options?.limit)) ? Number(options.limit) : 20;

  const [summary, reviews] = await Promise.all([
    getProviderReviewSummary(profileId),
    listProviderReviews(profileId, { limit }),
  ]);

  return {
    avgRating: summary.avgRating,
    reviewCount: summary.reviewCount,
    reviews,
  };
}

export function listenProviderReviews(profileId, onData, onError, options = {}) {
  if (!profileId) return () => {};

  let active = true;
  let channel = null;
  let retryTimer = null;
  let attempt = 0;

  const limit = Number.isFinite(Number(options?.limit)) ? Number(options.limit) : 500;
  const backoffMs = (n) => Math.min(30000, 1000 * Math.pow(2, n));

  const fetchOnce = async () => {
    try {
      const payload = await getProviderReviewFeed(profileId, { limit });
      if (active) onData?.(payload);
    } catch (e) {
      if (active) onError?.(normalizeSupabaseError(e, "Kunne ikke hente anmeldelser"));
    }
  };

  const stop = () => {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    if (channel) supabase.removeChannel(channel);
    channel = null;
  };

  const start = () => {
    if (!active) return;

    stop();

    channel = supabase
      .channel(`reviews_provider_${profileId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: T.reviews, filter: `provider_id=eq.${profileId}` },
        () => fetchOnce()
      )
      .subscribe((status) => {
        if (!active) return;

        if (status === "SUBSCRIBED") {
          attempt = 0;
          return;
        }

        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          const delay = backoffMs(attempt);
          attempt = Math.min(attempt + 1, 6);

          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            if (!active) return;
            fetchOnce();
            start();
          }, delay);
        }
      });
  };

  fetchOnce();
  start();

  return () => {
    active = false;
    stop();
  };
}
