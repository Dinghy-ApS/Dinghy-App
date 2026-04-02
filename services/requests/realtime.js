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

// Shared retry-aware subscribe helper.
// Returns a cleanup function. Mirrors the pattern in services/providers/jobs.js.
function subscribeWithRetry({ channelName, buildChannel, onData, onError, onDisconnect, onReconnect }) {
  let active = true;
  let channel = null;
  let retryTimer = null;
  let attempt = 0;
  const backoffMs = (n) => Math.min(30000, 1000 * Math.pow(2, n)); // 1s,2s,4s…30s

  const stop = () => {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    if (channel) supabase.removeChannel(channel);
    channel = null;
  };

  const start = () => {
    if (!active) return;
    stop();
    channel = buildChannel(() => {
      if (active) onData?.();
    }).subscribe((status) => {
      if (!active) return;
      if (status === "SUBSCRIBED") {
        if (attempt > 0) onReconnect?.();
        attempt = 0;
        return;
      }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        onDisconnect?.();
        const delay = backoffMs(attempt);
        attempt = Math.min(attempt + 1, 6);
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(() => {
          if (!active) return;
          onData?.(); // re-fetch on reconnect attempt
          start();
        }, delay);
        onError?.(new Error(`Realtime afbrudt (${channelName}) — forsøger igen om ${Math.round(delay / 1000)}s`));
      }
    });
  };

  start();

  return () => {
    active = false;
    stop();
  };
}

export function listenOpenServiceRequests(callback, errorCallback, { onDisconnect, onReconnect } = {}) {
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

  const stopRetry = subscribeWithRetry({
    channelName: "sr_open_feed",
    buildChannel: (onChange) =>
      supabase
        .channel("sr_open_feed")
        .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, onChange),
    onData: fetchOnce,
    onError: errorCallback,
    onDisconnect,
    onReconnect: () => { fetchOnce(); onReconnect?.(); },
  });

  return () => {
    active = false;
    stopRetry();
  };
}

export function listenOwnerRequests(ownerId, callback, errorCallback, { onDisconnect, onReconnect } = {}) {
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

  const stopSr = subscribeWithRetry({
    channelName: `sr_owner_${ownerId}`,
    buildChannel: (onChange) =>
      supabase
        .channel(`sr_owner_${ownerId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests, filter: `owner_id=eq.${ownerId}` }, onChange),
    onData: fetchOnce,
    onError: errorCallback,
    onDisconnect,
    onReconnect: () => { fetchOnce(); onReconnect?.(); },
  });

  const stopReviews = subscribeWithRetry({
    channelName: `reviews_owner_${ownerId}`,
    buildChannel: (onChange) =>
      supabase
        .channel(`reviews_owner_${ownerId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: T.reviews, filter: `owner_id=eq.${ownerId}` }, onChange),
    onData: fetchOnce,
    onError: errorCallback,
    onDisconnect,
    onReconnect: () => { fetchOnce(); onReconnect?.(); },
  });

  return () => {
    active = false;
    stopSr();
    stopReviews();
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

export function listenOpenServiceRequestsForProvider(providerId, callback, errorCallback, { onDisconnect, onReconnect } = {}) {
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

  const channelName = `sr_open_for_provider_${providerId || "anon"}`;
  const stopRetry = subscribeWithRetry({
    channelName,
    buildChannel: (onChange) =>
      supabase
        .channel(channelName)
        .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, onChange),
    onData: fetchOnce,
    onError: errorCallback,
    onDisconnect,
    onReconnect: () => { fetchOnce(); onReconnect?.(); },
  });

  return () => {
    active = false;
    stopRetry();
  };
}

export function listenBids(jobId, callback, errorCallback, { onDisconnect, onReconnect } = {}) {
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

  const stopRetry = subscribeWithRetry({
    channelName: `bids_${jobId}`,
    buildChannel: (onChange) =>
      supabase
        .channel(`bids_${jobId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: T.bids, filter: `service_request_id=eq.${jobId}` }, onChange),
    onData: fetchOnce,
    onError: errorCallback,
    onDisconnect,
    onReconnect: () => { fetchOnce(); onReconnect?.(); },
  });

  return () => {
    active = false;
    stopRetry();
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

  const stopRetry = subscribeWithRetry({
    channelName: `bids_count_${jobId}`,
    buildChannel: (onChange) =>
      supabase
        .channel(`bids_count_${jobId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: T.bids, filter: `service_request_id=eq.${jobId}` }, onChange),
    onData: fetchOnce,
    onError: errorCallback,
  });

  return () => {
    active = false;
    stopRetry();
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
