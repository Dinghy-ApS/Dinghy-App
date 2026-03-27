// services/requests/realtime.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray } from "./helpers";
import { getOpenRequests, getRequestsByOwner } from "./crud";
import { getBids } from "./bids";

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

  return listenBids(
    jobId,
    async (raw) => {
      try {
        const bids = safeArray(raw);

        // Batch-løsning: i stedet for 2×N queries (én getProviderPublicSummary per bud),
        // hentes alle providers i 2 queries og merges i hukommelsen.
        const providerIds = [...new Set(bids.map((b) => b.provider_id).filter(Boolean))];

        const [{ data: profiles }, { data: providers }] = await Promise.all([
          supabase.from("profiles").select("id,email,full_name").in("id", providerIds),
          supabase.from("providers").select("profile_id,company_name,rating,rating_sum,rating_count,review_count").in("profile_id", providerIds),
        ]);

        const profileMap = Object.fromEntries((profiles ?? []).map((p) => [p.id, p]));
        const providerMap = Object.fromEntries((providers ?? []).map((p) => [p.profile_id, p]));

        const enriched = bids.map((b) => {
          const pid = b.provider_id;
          const prof = profileMap[pid];
          const prov = providerMap[pid];

          // Rating-beregning matcher logikken i publicSummary.js
          let avgRating = 0;
          let reviewCount = 0;
          if (prov) {
            const direct = prov.rating != null ? Number(prov.rating) : null;
            const cnt = Number(prov.rating_count ?? prov.review_count ?? 0);
            if (direct != null) {
              avgRating = direct;
              reviewCount = cnt;
            } else {
              reviewCount = cnt;
              avgRating = cnt > 0 ? Number(prov.rating_sum ?? 0) / cnt : 0;
            }
          }

          return {
            ...b,
            provider: {
              name: prov?.company_name || prof?.full_name || prof?.email || "Ukendt udbyder",
              avgRating,
              reviewCount,
            },
          };
        });

        callback?.(enriched);
      } catch {
        callback?.(raw);
      }
    },
    errorCallback
  );
}
