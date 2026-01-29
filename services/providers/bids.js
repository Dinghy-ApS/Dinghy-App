// services/providers/bids.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray, normalizeSupabaseError } from "../_shared/utils";

export async function addProviderReview({ providerId, ownerId, jobId, rating, comment }) {
  if (!providerId) throw new Error("providerId mangler");
  if (!ownerId) throw new Error("ownerId mangler");
  if (!jobId) throw new Error("jobId mangler");

  const r = Number(rating);
  if (!Number.isFinite(r) || r < 1 || r > 5) throw new Error("rating skal være mellem 1 og 5");

  const { error } = await supabase.from(T.reviews).insert({
    service_request_id: jobId,
    provider_id: providerId,
    owner_id: ownerId,
    rating: r,
    comment: comment ? String(comment).trim() : null,
  });

  if (error) throw normalizeSupabaseError(error, "Kunne ikke gemme anmeldelse");
  return true;
}

export function listenProviderReviews(profileId, onData, onError) {
  if (!profileId) return () => {};

  let active = true;
  let channel = null;
  let retryTimer = null;
  let attempt = 0;

  const backoffMs = (n) => Math.min(30000, 1000 * Math.pow(2, n)); // 1s,2s,4s... max 30s

  const fetchOnce = async () => {
    try {
      const { data, error } = await supabase
        .from(T.reviews)
        .select("id,service_request_id,owner_id,provider_id,rating,comment,created_at")
        .eq("provider_id", profileId)
        .order("created_at", { ascending: false })
        .limit(500);

      if (error) throw error;
      if (active) onData?.(safeArray(data));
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

        // ✅ Non-fatal: reconnect med backoff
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
