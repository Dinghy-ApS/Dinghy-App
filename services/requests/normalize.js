// services/requests/normalize.js
import { toIntOrNull, toIsoOrNull } from "./helpers";
import { normalizeTransportMode, ownerTransports } from "../../constants/transportModes";
import { resolveCanonicalCategoryFields } from "../categories/catalog";

function toBool(v) {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v === 1;
  if (typeof v === "string") {
    const x = v.trim().toLowerCase();
    return x === "1" || x === "true" || x === "yes";
  }
  return false;
}

export function toServiceRequestInsert(ownerId, boatId, data) {
  const deadlineType = data?.deadlineType ?? data?.deadline_type ?? "Fleksibel";
  const deadlineAt =
    deadlineType === "Fleksibel" ? null : toIsoOrNull(data?.deadline ?? data?.deadline_at);
  const categoryFields = resolveCanonicalCategoryFields({
    categoryKey:
      data?.category_key ??
      data?.categoryKey ??
      data?.payload?.category_key ??
      data?.payload?.categoryKey,
    serviceType:
      data?.service_type ??
      data?.serviceType ??
      data?.payload?.service_type ??
      data?.payload?.serviceType,
    categoryRoot:
      data?.category_root ??
      data?.categoryRoot ??
      data?.payload?.category_root ??
      data?.payload?.categoryRoot,
  });

  const location = data?.location && typeof data.location === "object" ? data.location : null;
  const imageUrl = data?.image_url ?? data?.imageUrl ?? data?.image ?? null;
  const extraPayload = data?.payload && typeof data.payload === "object" ? data.payload : {};
  const payloadWithoutSpecificTime = { ...extraPayload };
  delete payloadWithoutSpecificTime.specific_time;
  delete payloadWithoutSpecificTime.specificTime;
  const transportMode = normalizeTransportMode(
    data?.transport_mode ??
      data?.payload?.transport_mode ??
      data?.payload?.transportMode
  );
  const ownerDeliversBoat = ownerTransports(transportMode) || toBool(
    data?.owner_delivers_boat ??
      data?.ownerDeliversBoat ??
      data?.payload?.owner_delivers_boat ??
      data?.payload?.ownerDeliversBoat
  );
  const ownerDeliveryDistanceKm = ownerDeliversBoat
    ? toIntOrNull(
        data?.owner_delivery_distance_km ??
          data?.ownerDeliveryDistanceKm ??
          data?.payload?.owner_delivery_distance_km ??
          data?.payload?.ownerDeliveryDistanceKm
      )
    : null;

  const row = {
    owner_id: ownerId || null,
    boat_id: boatId || null,
    title: data?.title ?? null,
    description: data?.description ?? "",
    category_key: categoryFields.categoryKey,
    category_root: categoryFields.categoryRoot,
    service_type: categoryFields.serviceType ?? "",
    service_name: data?.service_name ?? data?.serviceName ?? data?.title ?? null,
    budget: toIntOrNull(data?.budget),
    status: data?.status ?? "open",
    deadline_type: deadlineType,
    deadline_at: deadlineAt,
    image_url: imageUrl,
    location,
    transport_mode: transportMode,
    owner_delivers_boat: ownerDeliversBoat,
    owner_delivery_distance_km: ownerDeliveryDistanceKm,
  };

  Object.keys(row).forEach((k) => row[k] === undefined && delete row[k]);

  return {
    ...row,
    payload: {
      ...payloadWithoutSpecificTime,
      ...row,
      category_key: categoryFields.categoryKey,
      category_root: categoryFields.categoryRoot,
      service_type: categoryFields.serviceType ?? "",
      service_name: row.service_name,
    },
  };
}

export function normalizeRequestRowForUI(r) {
  if (!r) return r;

  const payload = r?.payload && typeof r.payload === "object" ? r.payload : {};
  const categoryFields = resolveCanonicalCategoryFields({
    categoryKey: r?.category_key ?? r?.categoryKey ?? payload?.category_key ?? payload?.categoryKey,
    serviceType: r?.service_type ?? r?.serviceType ?? payload?.service_type ?? payload?.serviceType,
    categoryRoot: r?.category_root ?? r?.categoryRoot ?? payload?.category_root ?? payload?.categoryRoot,
  });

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
    imageUrl: r.image_url ?? r.imageUrl ?? null,
    category_key: categoryFields.categoryKey,
    category_root: categoryFields.categoryRoot,
    categoryKey: categoryFields.categoryKey,
    categoryRoot: categoryFields.categoryRoot,
    service_type: categoryFields.serviceType,
    serviceType: categoryFields.serviceType,
    transportMode: normalizeTransportMode(
      r.transport_mode ?? r.payload?.transport_mode ?? r.payload?.transportMode
    ),
    ownerDeliversBoat: ownerTransports(
      normalizeTransportMode(r.transport_mode ?? r.payload?.transport_mode ?? r.payload?.transportMode)
    ) || toBool(r.owner_delivers_boat ?? r.ownerDeliversBoat ?? r.payload?.owner_delivers_boat ?? false),
    ownerDeliveryDistanceKm:
      toIntOrNull(
        r.owner_delivery_distance_km ??
          r.ownerDeliveryDistanceKm ??
          r.payload?.owner_delivery_distance_km ??
          null
      ) ?? null,
    bidsCount: typeof r.bids_count === "number" ? r.bids_count : r.bidsCount ?? 0,
    isReviewed,
    reviewGiven: isReviewed,
  };
}
