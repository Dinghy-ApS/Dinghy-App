// services/requests/realtime.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray } from "./helpers";
import { getOpenRequests, getRequestsByOwner } from "./crud";
import { getBids } from "./bids";
import { getProviderPublicSummary } from "../providers/publicSummary";

function debounce(fn, ms = 150) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function listenOpenServiceRequests(callback, errorCallback) {
  let active = true;

  const fetchOnce = debounce(async () => {
    try {
      const list = await getOpenRequests(300);
      if (active) callback?.(list);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  });

  fetchOnce();

  const channel = supabase
    .channel("sr_open_feed")
    .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () => fetchOnce())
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

export function listenOwnerRequests(ownerId, callback, errorCallback) {
  if (!ownerId) return () => {};

  let active = true;

  const fetchOnce = debounce(async () => {
    try {
      const list = await getRequestsByOwner(ownerId);
      if (active) callback?.(list);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  });

  fetchOnce();

  const srChannel = supabase
    .channel(`sr_owner_${ownerId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: T.serviceRequests, filter: `owner_id=eq.${ownerId}` },
      () => fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        errorCallback?.(new Error("Realtime channel fejl (service_requests)"));
      }
    });

  const reviewsChannel = supabase
    .channel(`reviews_owner_${ownerId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: T.reviews, filter: `owner_id=eq.${ownerId}` },
      () => fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        errorCallback?.(new Error("Realtime channel fejl (reviews)"));
      }
    });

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

export function listenOpenServiceRequestsForProvider(providerId, callback, errorCallback) {
  let active = true;

  const fetchOnce = debounce(async () => {
    try {
      const all = await getOpenRequests(300);
      const filtered = providerId ? all.filter((r) => r.owner_id !== providerId) : all;
      if (active) callback?.(filtered);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  });

  fetchOnce();

  const channel = supabase
    .channel(`sr_open_for_provider_${providerId || "anon"}`)
    .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () => fetchOnce())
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

export function listenBids(jobId, callback, errorCallback) {
  if (!jobId) return () => {};
  let active = true;

  const fetchOnce = debounce(async () => {
    try {
      const list = await getBids(jobId);
      if (active) callback?.(list);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  });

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

  const fetchOnce = debounce(async () => {
    try {
      const list = await getBids(jobId);
      if (active) callback?.(safeArray(list).length);
    } catch (e) {
      if (active) callback?.(0);
      errorCallback?.(e);
    }
  });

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
