// /services/requestsService.js
import { supabase } from "../supabase";
import { getProviderPublicSummary } from "./providersService";

/* =========================
   Table names
========================= */
const T = {
  serviceRequests: "service_requests",
  bids: "bids",
  appMeta: "app_meta",
  providers: "providers",
  profiles: "profiles",
  reviews: "reviews",
};

/* =========================
   Helpers
========================= */
function normalizeSupabaseError(error, fallbackMsg = "Ukendt fejl") {
  if (!error) return null;
  const msg = error?.message || fallbackMsg;
  const e = new Error(msg);
  e.original = error;
  e.code = error?.code;
  e.details = error?.details;
  e.hint = error?.hint;
  return e;
}

function throwIfError(error, msg) {
  if (!error) return;
  throw normalizeSupabaseError(error, msg);
}

function safeArray(x) {
  return Array.isArray(x) ? x : [];
}

function toIntOrNull(v) {
  const n = typeof v === "number" ? v : Number.parseInt(String(v), 10);
  return Number.isFinite(n) ? n : null;
}

function toIsoOrNull(v) {
  if (!v) return null;
  try {
    const d = v instanceof Date ? v : new Date(v);
    const t = d.getTime();
    return Number.isFinite(t) ? d.toISOString() : null;
  } catch {
    return null;
  }
}

function toServiceRequestInsert(ownerId, boatId, data) {
  const deadlineType = data?.deadlineType ?? data?.deadline_type ?? "Fleksibel";

  const deadlineAt =
    deadlineType === "Fleksibel" ? null : toIsoOrNull(data?.deadline ?? data?.deadline_at);

  const location = data?.location && typeof data.location === "object" ? data.location : null;

  // ✅ Robust: accepter både camelCase og snake_case
  const imageUrl = data?.image_url ?? data?.imageUrl ?? data?.image ?? null;

  const specificTime = data?.specific_time ?? data?.specificTime ?? null;

  const payload = {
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

  Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);
  return payload;
}

/**
 * Hent review-flags for en liste af service_request ids (robust uden join)
 */
async function getReviewFlagsForRequestIds(requestIds) {
  const ids = safeArray(requestIds).filter(Boolean);
  if (ids.length === 0) return new Set();

  const { data, error } = await supabase
    .from(T.reviews)
    .select("service_request_id")
    .in("service_request_id", ids);

  throwIfError(error, "Kunne ikke hente anmeldelser");

  const set = new Set();
  for (const r of safeArray(data)) {
    if (r?.service_request_id) set.add(r.service_request_id);
  }
  return set;
}

/**
 * Attach __hasReview til rows (så normalizeRequestRowForUI kan være stabil)
 */
async function attachReviewFlagToRows(rows) {
  const list = safeArray(rows);
  const ids = list.map((r) => r?.id).filter(Boolean);
  const reviewedSet = await getReviewFlagsForRequestIds(ids);

  return list.map((r) => ({
    ...r,
    __hasReview: reviewedSet.has(r?.id),
  }));
}

/** Map DB row -> “UI shape” */
function normalizeRequestRowForUI(r) {
  if (!r) return r;

  const status = String(r.status || "").toLowerCase();

  // Robust: enten kommer det fra attachReviewFlagToRows (__hasReview),
  // eller fra et (eventuelt) Supabase join (r.reviews)
  const hasReview =
    r?.__hasReview === true || (Array.isArray(r.reviews) ? r.reviews.length > 0 : false);

  const isReviewed = status === "reviewed" || hasReview;

  return {
    ...r,

    acceptedProviderId: r.accepted_provider_id ?? r.acceptedProviderId ?? null,
    acceptedPrice: r.accepted_price ?? r.acceptedPrice ?? null,
    acceptedAt: r.accepted_at ?? r.acceptedAt ?? null,

    deadlineType: r.deadline_type ?? r.deadlineType ?? null,

    deadline:
      r.deadline_type === "Fleksibel" || !r.deadline_at ? "flexible" : r.deadline_at,

    specificTime: r.specific_time ?? r.specificTime ?? null,
    imageUrl: r.image_url ?? r.imageUrl ?? null,
    bidsCount: typeof r.bids_count === "number" ? r.bids_count : r.bidsCount ?? 0,

    // ✅ Det I skal bruge i UI:
    isReviewed,

    // ✅ Backwards compatibility (hvis screens kigger på reviewGiven):
    reviewGiven: isReviewed,
  };
}

/* =========================
   CREATE – Requests
========================= */
export async function addRequest(ownerId, boatId, data) {
  if (!ownerId) throw new Error("Mangler ownerId.");
  if (!boatId) throw new Error("Mangler boatId.");

  const insertRow = toServiceRequestInsert(ownerId, boatId, data);

  const { data: row, error } = await supabase
    .from(T.serviceRequests)
    .insert(insertRow)
    .select("id,image_url")
    .single();

  throwIfError(error, "Kunne ikke oprette opgaven");
  return row?.id;
}

/* =========================
   READ – Requests
========================= */
export async function getRequestsByOwner(ownerId) {
  if (!ownerId) return [];

  // Hent requests (ingen join nødvendig)
  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(500);

  throwIfError(error, "Kunne ikke hente opgaver");

  // Attach review flags robust
  const withFlags = await attachReviewFlagToRows(data);
  return withFlags.map(normalizeRequestRowForUI);
}

export async function getServiceRequest(id) {
  if (!id) return null;

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("id", id)
    .maybeSingle();

  throwIfError(error, "Kunne ikke hente opgaven");
  if (!data) return null;

  const reviewedSet = await getReviewFlagsForRequestIds([id]);
  const row = { ...data, __hasReview: reviewedSet.has(id) };
  return normalizeRequestRowForUI(row);
}

export async function getOpenRequests(max = 100) {
  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("status", "open")
    .is("provider_id", null)
    .order("created_at", { ascending: false })
    .limit(max);

  throwIfError(error, "Kunne ikke hente åbne opgaver");

  // Open requests behøver typisk ikke review flags, men vi gør det stabilt alligevel:
  const withFlags = await attachReviewFlagToRows(data);
  return withFlags.map(normalizeRequestRowForUI);
}

export function listenOpenServiceRequests(callback, errorCallback) {
  let active = true;

  const fetchOnce = async () => {
    try {
      const list = await getOpenRequests(300);
      if (active) callback?.(list);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  };

  fetchOnce();

  const channel = supabase
    .channel("sr_open_feed")
    .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () =>
      fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        errorCallback?.(new Error("Realtime channel fejl"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}

/* =========================
   UPDATE – Requests
========================= */
export async function updateRequestStatus(requestId, status) {
  if (!requestId) return;

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status: String(status || "open") })
    .eq("id", requestId);

  throwIfError(error, "Kunne ikke opdatere status");
}

export async function updateServiceRequest(id, patch) {
  if (!id) return;

  const payload = { ...(patch || {}) };

  if (payload.deadlineType !== undefined && payload.deadline_type === undefined) {
    payload.deadline_type = payload.deadlineType;
    delete payload.deadlineType;
  }
  if (payload.specificTime !== undefined && payload.specific_time === undefined) {
    payload.specific_time = payload.specificTime;
    delete payload.specificTime;
  }
  if (payload.imageUrl !== undefined && payload.image_url === undefined) {
    payload.image_url = payload.imageUrl;
    delete payload.imageUrl;
  }

  Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);

  const { error } = await supabase.from(T.serviceRequests).update(payload).eq("id", id);
  throwIfError(error, "Kunne ikke opdatere opgaven");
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

/* =========================
   Providers / profiler
========================= */
export async function getProvider(uid) {
  if (!uid) return null;

  const { data: prov, error: provErr } = await supabase
    .from(T.providers)
    .select("*")
    .eq("profile_id", uid)
    .maybeSingle();

  if (provErr) throw normalizeSupabaseError(provErr, "Kunne ikke hente provider");
  if (prov) return { id: prov.profile_id ?? uid, ...prov };

  const { data: prof, error: profErr } = await supabase
    .from(T.profiles)
    .select("*")
    .eq("id", uid)
    .maybeSingle();

  if (profErr) throw normalizeSupabaseError(profErr, "Kunne ikke hente profil");
  return prof ? { id: prof.id, ...prof } : null;
}

/* =========================
   Bids
========================= */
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
  return data;
}

export async function getBids(jobId) {
  if (!jobId) return [];

  const { data, error } = await supabase
    .from(T.bids)
    .select("*")
    .eq("service_request_id", jobId)
    .order("created_at", { ascending: false });

  throwIfError(error, "Kunne ikke hente bud");
  return safeArray(data).map((b) => ({ ...b, accepted: !!b.accepted }));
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

  const providerId = bid.provider_id || null;
  const price = Number.isFinite(Number(bid.price)) ? Number(bid.price) : 0;

  const { error: reqErr } = await supabase
    .from(T.serviceRequests)
    .update({
      status: "assigned",
      accepted_bid_id: bidId,
      accepted_provider_id: providerId,
      accepted_price: price,
      accepted_at: new Date().toISOString(),
      provider_id: providerId,
    })
    .eq("id", jobId);

  throwIfError(reqErr, "Kunne ikke tildele opgaven");

  const { error: bidErr } = await supabase.from(T.bids).update({ accepted: true }).eq("id", bidId);
  throwIfError(bidErr, "Kunne ikke acceptere bud");

  return true;
}

/* =========================
   Mekaniker-handlinger
========================= */
export async function startAssignedJob(jobId, providerId) {
  if (!jobId || !providerId) throw new Error("jobId/providerId mangler");

  const job = await getServiceRequest(jobId);
  if (!job) throw new Error("Job ikke fundet");

  const assignedProvider =
    job.accepted_provider_id ?? job.acceptedProviderId ?? job.provider_id ?? null;

  if (assignedProvider !== providerId) throw new Error("Du er ikke tildelt dette job.");

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status: "in_progress", started_at: job.started_at ?? new Date().toISOString() })
    .eq("id", jobId);

  throwIfError(error, "Kunne ikke starte opgaven");
}

export async function completeAssignedJob(jobId, providerId) {
  if (!jobId || !providerId) throw new Error("jobId/providerId mangler");

  const job = await getServiceRequest(jobId);
  if (!job) throw new Error("Job ikke fundet");

  const assignedProvider =
    job.accepted_provider_id ?? job.acceptedProviderId ?? job.provider_id ?? null;

  if (assignedProvider !== providerId) throw new Error("Du er ikke tildelt dette job.");

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status: "completed", completed_at: new Date().toISOString() })
    .eq("id", jobId);

  throwIfError(error, "Kunne ikke afslutte opgaven");
}

export async function cancelAssignedJob(jobId, providerId) {
  if (!jobId || !providerId) throw new Error("jobId/providerId mangler");

  const job = await getServiceRequest(jobId);
  if (!job) throw new Error("Job ikke fundet");

  const assignedProvider =
    job.accepted_provider_id ?? job.acceptedProviderId ?? job.provider_id ?? null;

  if (assignedProvider !== providerId) throw new Error("Du er ikke tildelt dette job.");

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({
      status: "open",
      accepted_bid_id: null,
      accepted_provider_id: null,
      accepted_price: null,
      accepted_at: null,
      provider_id: null,
      started_at: null,
    })
    .eq("id", jobId);

  throwIfError(error, "Kunne ikke annullere opgaven");
}

/* =========================
   Provider: hent egne jobs
========================= */
export async function getAssignedJobsForProvider(providerId, max = 100) {
  if (!providerId) return [];

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .or(`provider_id.eq.${providerId},accepted_provider_id.eq.${providerId}`)
    .order("updated_at", { ascending: false })
    .limit(max);

  throwIfError(error, "Kunne ikke hente tildelte jobs");

  const withFlags = await attachReviewFlagToRows(data);
  return safeArray(withFlags).map(normalizeRequestRowForUI);
}

/* =========================
   Owner: listen (Realtime)
========================= */
// /services/requestsService.js

export function listenOwnerRequests(ownerId, callback, errorCallback) {
  if (!ownerId) return () => {};

  let active = true;

  const fetchOnce = async () => {
    try {
      const list = await getRequestsByOwner(ownerId); // <- din funktion der også sætter isReviewed via reviews
      if (active) callback?.(list);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  };

  // initial load
  fetchOnce();

  // 1) Realtime: service_requests ændringer (status, payment osv.)
  const srChannel = supabase
    .channel(`sr_owner_${ownerId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "service_requests",
        filter: `owner_id=eq.${ownerId}`,
      },
      () => fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        errorCallback?.(new Error("Realtime channel fejl (service_requests)"));
      }
    });

  // 2) Realtime: reviews ændringer (så listen opdaterer straks efter anmeldelse)
  const reviewsChannel = supabase
    .channel(`reviews_owner_${ownerId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "reviews",
        filter: `owner_id=eq.${ownerId}`,
      },
      () => fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        errorCallback?.(new Error("Realtime channel fejl (reviews)"));
      }
    });

  // unsubscribe
  return () => {
    active = false;
    supabase.removeChannel(srChannel);
    supabase.removeChannel(reviewsChannel);
  };
}

export function listenOwnerRequestsSafe(ownerId, callback, errorCallback) {
  return listenOwnerRequests(ownerId, callback, errorCallback);
}

export function listenOwnerRequestsByStatus(ownerId, statuses, callback, errorCallback) {
  if (!ownerId) return () => {};
  const set = new Set(safeArray(statuses).map((s) => String(s)));

  return listenOwnerRequests(
    ownerId,
    (list) => callback?.(safeArray(list).filter((r) => set.has(String(r.status)))),
    errorCallback
  );
}

/* =========================
   Provider: open feed men “ikke egne”
========================= */
export function listenOpenServiceRequestsForProvider(providerId, callback, errorCallback) {
  let active = true;

  const fetchOnce = async () => {
    try {
      const all = await getOpenRequests(300);
      const filtered = providerId ? all.filter((r) => r.owner_id !== providerId) : all;
      if (active) callback?.(filtered);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  };

  fetchOnce();

  const channel = supabase
    .channel(`sr_open_for_provider_${providerId || "anon"}`)
    .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () =>
      fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        errorCallback?.(new Error("Realtime channel fejl"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}

/* =========================
   Bids: listen + enrichment
========================= */
export function listenBids(jobId, callback, errorCallback) {
  if (!jobId) return () => {};
  let active = true;

  const fetchOnce = async () => {
    try {
      const list = await getBids(jobId);
      if (active) callback?.(list);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  };

  fetchOnce();

  const channel = supabase
    .channel(`bids_${jobId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: T.bids, filter: `service_request_id=eq.${jobId}` },
      () => fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        errorCallback?.(new Error("Realtime channel fejl"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}

export function listenBidsCount(jobId, callback, errorCallback) {
  if (!jobId) return () => {};
  let active = true;

  const fetchOnce = async () => {
    try {
      const list = await getBids(jobId);
      if (active) callback?.(safeArray(list).length);
    } catch (e) {
      if (active) callback?.(0);
      errorCallback?.(e);
    }
  };

  fetchOnce();

  const channel = supabase
    .channel(`bids_count_${jobId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: T.bids, filter: `service_request_id=eq.${jobId}` },
      () => fetchOnce()
    )
    .subscribe();

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}

export function listenBidsEnriched(jobId, callback, errorCallback) {
  if (!jobId) return () => {};
  const cache = new Map();

  return listenBids(
    jobId,
    async (raw) => {
      try {
        const enriched = await Promise.all(
          safeArray(raw).map(async (b) => {
            const pid = b.provider_id;
            let sum = pid ? cache.get(pid) : null;
            if (!sum && pid) {
              sum = await getProviderPublicSummary(pid).catch(() => null);
              if (sum) cache.set(pid, sum);
            }
            return {
              ...b,
              provider: {
                name: sum?.companyName || sum?.displayName || sum?.email || "Ukendt udbyder",
                avgRating: sum?.avgRating ?? 0,
                reviewCount: sum?.reviewCount ?? 0,
              },
            };
          })
        );
        callback?.(enriched);
      } catch {
        callback?.(raw);
      }
    },
    errorCallback
  );
}

export async function addBidAndUpdateCount(jobId, providerId, price, message) {
  await addBid(jobId, providerId, price, message);

  const { data: row, error: readErr } = await supabase
    .from(T.serviceRequests)
    .select("bids_count")
    .eq("id", jobId)
    .maybeSingle();

  throwIfError(readErr, "Kunne ikke opdatere bidsCount");

  const next = (row?.bids_count ?? 0) + 1;

  const { error: upErr } = await supabase
    .from(T.serviceRequests)
    .update({ bids_count: next })
    .eq("id", jobId);

  throwIfError(upErr, "Kunne ikke opdatere bidsCount");
}

export async function decrementBidsCount(jobId, by = 1) {
  const dec = Math.max(1, Math.abs(Number(by) || 1));

  const { data: row, error: readErr } = await supabase
    .from(T.serviceRequests)
    .select("bids_count")
    .eq("id", jobId)
    .maybeSingle();

  throwIfError(readErr, "Kunne ikke opdatere bidsCount");

  const next = Math.max(0, (row?.bids_count ?? 0) - dec);

  const { error: upErr } = await supabase
    .from(T.serviceRequests)
    .update({ bids_count: next })
    .eq("id", jobId);

  throwIfError(upErr, "Kunne ikke opdatere bidsCount");
}

/* =========================
   Reviews
========================= */
export async function markJobPaid(jobId, amountMinor) {
  return await markRequestPaid(jobId, amountMinor);
}

export async function markJobReviewed(jobId) {
  if (!jobId) return;

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status: "reviewed" })
    .eq("id", jobId);

  // Hvis dette fejler pga RLS, vil UI stadig kunne vise reviewed via reviews-tabellen
  throwIfError(error, "Kunne ikke markere som anmeldt");
}

export async function hasReviewForJob(jobId) {
  if (!jobId) return false;

  const { data, error } = await supabase
    .from(T.reviews)
    .select("id")
    .eq("service_request_id", jobId)
    .limit(1);

  throwIfError(error, "Kunne ikke tjekke anmeldelse");
  return Array.isArray(data) && data.length > 0;
}
