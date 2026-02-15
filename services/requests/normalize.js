// services/requests/normalize.js
import { toIntOrNull, toIsoOrNull } from "./helpers";

export function toServiceRequestInsert(ownerId, boatId, data) {
  const deadlineType = data?.deadlineType ?? data?.deadline_type ?? "Fleksibel";
  const deadlineAt =
    deadlineType === "Fleksibel" ? null : toIsoOrNull(data?.deadline ?? data?.deadline_at);

  const location = data?.location && typeof data.location === "object" ? data.location : null;
  const imageUrl = data?.image_url ?? data?.imageUrl ?? data?.image ?? null;
  const specificTime = data?.specific_time ?? data?.specificTime ?? null;
  const extraPayload = data?.payload && typeof data.payload === "object" ? data.payload : {};

  const row = {
    owner_id: ownerId || null,
    boat_id: boatId || null,
    title: data?.title ?? null,
    description: data?.description ?? "",
    service_type: data?.service_type ?? data?.serviceType ?? "",
    service_name: data?.service_name ?? data?.serviceName ?? null,
    budget: toIntOrNull(data?.budget),
    status: data?.status ?? "open",
    deadline_type: deadlineType,
    deadline_at: deadlineAt,
    specific_time: specificTime,
    image_url: imageUrl,
    location,
  };

  Object.keys(row).forEach((k) => row[k] === undefined && delete row[k]);

  return {
    ...row,
    payload: {
      ...extraPayload,
      ...row,
    },
  };
}

export function normalizeRequestRowForUI(r) {
  if (!r) return r;

  const status = String(r.status || "").toLowerCase();
  const hasReview =
    r?.__hasReview === true || (Array.isArray(r.reviews) ? r.reviews.length > 0 : false);

  const isReviewed = status === "reviewed" || hasReview;

  return {
    ...r,
    acceptedProviderId: r.accepted_provider_id ?? r.acceptedProviderId ?? null,
    acceptedPrice: r.accepted_price ?? r.acceptedPrice ?? null,
    acceptedAt: r.accepted_at ?? r.acceptedAt ?? null,
    deadlineType: r.deadline_type ?? r.deadlineType ?? null,
    deadline: r.deadline_type === "Fleksibel" || !r.deadline_at ? "flexible" : r.deadline_at,
    specificTime: r.specific_time ?? r.specificTime ?? null,
    imageUrl: r.image_url ?? r.imageUrl ?? null,
    bidsCount: typeof r.bids_count === "number" ? r.bids_count : r.bidsCount ?? 0,
    isReviewed,
    reviewGiven: isReviewed,
  };
}
